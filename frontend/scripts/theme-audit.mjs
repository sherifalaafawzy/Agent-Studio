// UI audit across looks: opens every page of a RUNNING copy of the app in headless Chrome for each look (Claude, OpenAI,
// Custom) x light/dark x desktop/phone, and measures what a person would notice: text contrast (WCAG AA), sideways
// overflow, touch targets on a phone, white boxes in dark mode, and console errors.
//   node scripts/theme-audit.mjs --ui http://127.0.0.1:3199 --out <folder> [--only claude-light,custom-dark] [--phone-only] [--desktop-only] [--routes /agents/,/docs/]
// It changes the look by clicking the controls in Settings > Appearance, exactly as a person would. Use it against the
// throw-away copy that `npm run docs:shots -- --serve` starts (it never touches your own data).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const UI = arg("ui", "http://127.0.0.1:3199"), OUT = path.resolve(arg("out", "theme-audit"));
const ONLY = (arg("only", "") || "").split(",").filter(Boolean);
const EXTRA = (arg("routes", "") || "").split(",").filter(Boolean);
const PHONE_ONLY = process.argv.includes("--phone-only"), DESKTOP_ONLY = process.argv.includes("--desktop-only");
const SHOT_ROUTES = new Set((arg("shots", "/,/dashboard/,/agents/,/settings/#appearance,/workflows/,/docs/") || "").split(",").filter(Boolean));
const WIN = process.platform === "win32";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log("[audit]", ...a);

const SETTINGS_TABS = ["providers", "local", "auto", "harness", "external", "voice", "telemetry", "assistant", "discovery", "memory", "security", "artifacts", "access", "runtimes", "data", "appearance", "backup"];
const LOOKS = [["claude", "light"], ["claude", "dark"], ["openai", "light"], ["openai", "dark"], ["custom", "light"], ["custom", "dark"]];

function findChrome() {
  const c = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((p) => fs.existsSync(p));
  if (!c) throw new Error("Chrome or Edge was not found. Set CHROME_PATH.");
  return c;
}

class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.wait = new Map(); this.on = new Map(); ws.addEventListener("message", (m) => this.msg(JSON.parse(m.data))); }
  static async open(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", () => rej(new Error("cannot reach Chrome")), { once: true }); });
    return new Cdp(ws);
  }
  msg(m) {
    if (m.id && this.wait.has(m.id)) { const { res, rej } = this.wait.get(m.id); this.wait.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
    else if (m.method) (this.on.get(m.method) ?? []).forEach((f) => f(m.params));
  }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => this.wait.set(id, { res, rej })); }
  sub(method, f) { this.on.set(method, [...(this.on.get(method) ?? []), f]); }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "script error");
    return r.result.value;
  }
}

// Runs inside the page. Returns the problems a person would see.
const AUDIT = `(() => {
  const dark = document.documentElement.getAttribute("data-theme") === "dark" || (!document.documentElement.hasAttribute("data-theme") && matchMedia("(prefers-color-scheme: dark)").matches);
  const parse = (c) => { const m = /rgba?\\(([^)]+)\\)/.exec(c); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (top, bot) => { const a = top.a + bot.a * (1 - top.a); return a === 0 ? { r: 0, g: 0, b: 0, a: 0 } : { r: (top.r * top.a + bot.r * bot.a * (1 - top.a)) / a, g: (top.g * top.a + bot.g * bot.a * (1 - top.a)) / a, b: (top.b * top.a + bot.b * bot.a * (1 - top.a)) / a, a }; };
  const bgOf = (el) => {
    const chain = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== "none") return null;
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) { chain.push(c); if (c.a >= 1) break; }
    }
    let base = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    if (base.a < 1) base = over(base, { r: 255, g: 255, b: 255, a: 1 });
    for (let i = chain.length - 1; i >= 0; i--) base = over(chain[i], base);
    return base;
  };
  const visible = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; if (r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 && false) return false; const cs = getComputedStyle(el); if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.05) return false; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.05) return false; } return true; };
  const label = (el) => (el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\\s+/).slice(0, 2).join(".") : ""));
  const out = { contrast: [], whiteInDark: [], small: [], overflow: null, fonts: 0 };
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.nodeValue.replace(/\\s+/g, " ").trim(); if (!t) continue;
    const el = n.parentElement; if (!el || seen.has(el) || el.closest("script,style,noscript,nextjs-portal,[data-nextjs-dev-tools-button],[aria-hidden=true]")) continue; seen.add(el);
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const isSvg = el instanceof SVGElement;
    const fg = parse(isSvg ? cs.fill : cs.color); if (!fg) continue;
    let bg = bgOf(el); if (!bg) continue;
    const text = fg.a < 1 ? over(fg, bg) : fg;
    const size = parseFloat(cs.fontSize), bold = Number(cs.fontWeight) >= 700;
    const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
    const r = ratio(text, bg);
    if (r < need - 0.01 && !el.closest("[disabled],[aria-disabled=true]")) out.contrast.push({ el: label(el), text: t.slice(0, 40), ratio: Math.round(r * 100) / 100, need });
  }
  if (dark) {
    for (const el of document.querySelectorAll("body *")) {
      if (!visible(el) || el.closest("iframe,video,canvas,svg,img,button,a,.maplibregl-ctrl,.apps-frame,.html-frame,.th-swatch,.th-sample,[data-allow-light]")) continue;
      const r = el.getBoundingClientRect(); if (r.width * r.height < 900) continue;
      const c = parse(getComputedStyle(el).backgroundColor); if (c && c.a > 0.9 && lum(c) > 0.8) out.whiteInDark.push({ el: label(el), w: Math.round(r.width), h: Math.round(r.height) });
    }
  }
  const de = document.documentElement;
  out.overflow = de.scrollWidth > innerWidth + 1 ? de.scrollWidth - innerWidth : null;
  const main = document.querySelector(".main"); if (main && main.scrollWidth > main.clientWidth + 1) out.overflow = Math.max(out.overflow || 0, main.scrollWidth - main.clientWidth);
  if (innerWidth < 820) {
    for (const el of document.querySelectorAll("button, a[href], input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea, [role=button], [role=tab]")) {
      if (!visible(el) || el.closest("label") && el.matches("input")) continue;
      const r = el.getBoundingClientRect(); if ((el.matches("a,button.link")) && el.closest("p,li,span,td,div.small,.mut,.small") && getComputedStyle(el).display === "inline") continue;
      if (r.height < 36 && !el.closest(".infotip, .driver-popover")) out.small.push({ el: label(el), text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24), h: Math.round(r.height), w: Math.round(r.width) });
    }
  }
  out.contrast = out.contrast.slice(0, 14); out.whiteInDark = out.whiteInDark.slice(0, 8); out.small = out.small.slice(0, 10);
  return out;
})()`;

const slug = (s) => s.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "") || "home";

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "as-audit-"));
  const port = Number(arg("cdp-port", 9444));
  const chrome = spawn(findChrome(), [`--remote-debugging-port=${port}`, `--user-data-dir=${path.join(tmp, "chrome")}`, "--headless=new", "--no-first-run", "--no-default-browser-check",
    "--hide-scrollbars", "--disable-gpu", "--mute-audio", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore", windowsHide: true });
  try {
    for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await sleep(500); } }
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const cdp = await Cdp.open(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
    await cdp.send("Page.enable"); await cdp.send("Runtime.enable"); await cdp.send("Network.enable");
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
    let errors = [];
    cdp.sub("Runtime.exceptionThrown", (p) => errors.push((p.exceptionDetails.exception?.description || p.exceptionDetails.text || "").split("\n")[0].slice(0, 160)));
    cdp.sub("Runtime.consoleAPICalled", (p) => { if (p.type === "error") errors.push((p.args.map((a) => a.value ?? a.description ?? "").join(" ")).slice(0, 160)); });
    cdp.sub("Network.responseReceived", (p) => { if (p.response.status >= 400 && /\/api\//.test(p.response.url) === false && !/favicon/.test(p.response.url)) errors.push(`HTTP ${p.response.status} ${p.response.url.slice(0, 100)}`); });

    const go = async (url) => {
      if (url.includes("#")) await cdp.send("Page.navigate", { url: "about:blank" });        // a change of #tab alone is not a page load: start from a blank page so every address really loads
      const loaded = new Promise((res) => cdp.sub("Page.loadEventFired", () => res()));
      await cdp.send("Page.navigate", { url });
      await Promise.race([loaded, sleep(45000)]);
      await sleep(900);
    };
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("as-tour-done","1");sessionStorage.setItem("as-gate-checked","1")}catch(e){} document.addEventListener("DOMContentLoaded",()=>{const s=document.createElement("style");s.textContent="*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}nextjs-portal,[data-nextjs-dev-tools-button]{display:none!important}";document.head.appendChild(s)})` });

    await go(`${UI}/`);
    const links = await cdp.eval(`[...document.querySelectorAll(".sb-nav a[href]")].map(a => a.getAttribute("href"))`);
    const routes = [...new Set([...links.filter((h) => h.startsWith("/")), "/docs/appearance/", "/components/", ...SETTINGS_TABS.map((t) => `/settings/#${t}`), ...EXTRA])];
    log(`${routes.length} pages x ${LOOKS.length} looks`);

    const viewports = [...(PHONE_ONLY ? [] : [["desktop", 1440, 900]]), ...(DESKTOP_ONLY ? [] : [["phone", 375, 812]])];
    const report = [];
    for (const [skin, mode] of LOOKS) {
      const lookName = `${skin}-${mode}`;
      if (ONLY.length && !ONLY.includes(lookName)) continue;
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await go(`${UI}/settings/#appearance`);
      await cdp.eval(`new Promise(async (res) => { const sel = (q) => document.querySelector(q);
        for (let i = 0; i < 60 && !sel("[data-testid=theme-settings]"); i++) await new Promise(r => setTimeout(r, 250));
        sel("[data-skin-option=${skin}]").click(); await new Promise(r => setTimeout(r, 400));
        const m = [...document.querySelectorAll("[role=radio]")].find(b => b.textContent.trim() === ${JSON.stringify(mode === "light" ? "Light" : "Dark")}); m.click(); await new Promise(r => setTimeout(r, 900)); res(1) })`);
      for (const [vp, w, h] of viewports) {
        await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: vp === "phone" });
        for (const route of routes) {
          errors = [];
          try {
            await go(UI + route);
            const a = await cdp.eval(AUDIT);
            const state = await cdp.eval(`({skin: document.documentElement.getAttribute("data-skin"), theme: document.documentElement.getAttribute("data-theme"), h1: (document.querySelector("h1,h2")||{}).textContent})`);
            const row = { look: lookName, vp, route, ...a, errors: [...new Set(errors)].slice(0, 5), state };
            report.push(row);
            if (SHOT_ROUTES.has(route) && vp === "desktop" || (SHOT_ROUTES.has(route) && vp === "phone" && route === "/")) {
              const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
              fs.writeFileSync(path.join(OUT, `${lookName}_${vp}_${slug(route)}.png`), Buffer.from(shot.data, "base64"));
            }
            const bad = a.contrast.length + a.whiteInDark.length + (a.overflow ? 1 : 0) + a.small.length + row.errors.length;
            if (bad) log(`${lookName} ${vp} ${route}: contrast ${a.contrast.length}, whiteInDark ${a.whiteInDark.length}, overflow ${a.overflow ?? 0}, small ${a.small.length}, errors ${row.errors.length}`);
          } catch (e) { report.push({ look: lookName, vp, route, failed: e.message }); log(`${lookName} ${vp} ${route}: FAILED ${e.message}`); }
        }
      }
      fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
    }
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
    const sum = (f) => report.filter(f).length;
    log(`DONE pages=${report.length} withContrast=${sum((r) => r.contrast?.length)} withWhiteInDark=${sum((r) => r.whiteInDark?.length)} withOverflow=${sum((r) => r.overflow)} withSmall=${sum((r) => r.small?.length)} withErrors=${sum((r) => r.errors?.length)} failed=${sum((r) => r.failed)}`);
  } finally {
    if (WIN) spawnSync("taskkill", ["/PID", String(chrome.pid), "/T", "/F"], { stdio: "ignore" }); else chrome.kill("SIGKILL");
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
