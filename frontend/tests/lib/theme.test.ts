import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COLOR_FIELDS, DEFAULT_CUSTOM, DEFAULT_THEME, THEME_BOOT, VAR_NAMES, __resetThemeStore, applyTheme, bootForm, compile, contrast, contrastReport, deriveVars,
  effectiveMode, ensureContrast, exportTheme, fontStack, getSaveState, getTheme, isHex, loadLocal, luminance, mix, parseFonts, parseThemeFile, patchCustom, readableOn,
  resetCustom, resetTheme, saveLocal, setMode, setSkin, setTheme, subscribeTheme, syncTheme, toHex, toRgb, validateCustom, type Custom, type ThemeConfig,
} from "@/lib/theme";

const custom = (over: Partial<Custom> = {}): Custom => ({ ...DEFAULT_CUSTOM, ...over });
const asCustom = (c: Custom = DEFAULT_CUSTOM): ThemeConfig => ({ skin: "custom", mode: "light", custom: c, compiled: null });

function mockMatchMedia(dark: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("dark") ? dark : false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}

describe("colour maths", () => {
  it("round-trips hex and rgb and mixes", () => {
    expect(toRgb("#102030")).toEqual([16, 32, 48]);
    expect(toHex([16, 32, 48])).toBe("#102030");
    expect(toHex([-5, 300, 12.4])).toBe("#00ff0c");
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#102030", "#102030", 0.7)).toBe("#102030");
    expect(isHex("#a1b2c3")).toBe(true);
    expect(isHex("#abc")).toBe(false);
    expect(isHex(5)).toBe(false);
  });
  it("computes WCAG luminance and contrast", () => {
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
    expect(luminance("#000000")).toBeCloseTo(0, 5);
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21, 1);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
    expect(contrast("#336699", "#336699")).toBe(1);
  });
  it("picks readable ink for any background", () => {
    expect(readableOn("#ffffff")).toBe("#111111");
    expect(readableOn("#000000")).toBe("#ffffff");
    expect(readableOn("#2563eb")).toBe("#ffffff");
    expect(readableOn("#ffd54a")).toBe("#111111");
    for (const bg of ["#2563eb", "#ffd54a", "#16a34a", "#f97316", "#9333ea", "#e5e5e5", "#0c8363"]) expect(contrast(readableOn(bg), bg)).toBeGreaterThanOrEqual(4.5);
  });
  it("moves a colour until it is readable, and leaves a good one alone", () => {
    expect(ensureContrast("#000000", ["#ffffff"])).toBe("#000000");
    const fixed = ensureContrast("#aaaaaa", ["#ffffff", "#f0f0f0"]);
    expect(contrast(fixed, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(fixed, "#f0f0f0")).toBeGreaterThanOrEqual(4.5);
    const onDark = ensureContrast("#555555", ["#101010"]);
    expect(contrast(onDark, "#101010")).toBeGreaterThanOrEqual(4.5);
    expect(luminance(onDark)).toBeGreaterThan(luminance("#555555"));            // on a dark ground it went lighter
    expect(ensureContrast("#888888", ["#888888"], 4.5)).toBeTruthy();            // impossible target: returns the best it reached, never loops forever
  });
});

describe("fonts", () => {
  it("accepts plain font names and generic families", () => {
    expect(parseFonts("Segoe UI, system-ui, sans-serif")).toEqual({ ok: true, names: ["Segoe UI", "system-ui", "sans-serif"] });
    expect(parseFonts(`'Segoe UI' , "Inter"`)).toEqual({ ok: true, names: ["Segoe UI", "Inter"] });
    expect(parseFonts("Fira Code")).toEqual({ ok: true, names: ["Fira Code"] });
  });
  it("refuses anything that is not a plain name", () => {
    for (const bad of ["", "   ", 5, null, "A,,B", "A,B,C,D,E,F,G", "Evil; } body{x", "url(http://x/a.woff)", "Name<script>", "-lead", "a".repeat(61)]) {
      const r = parseFonts(bad as any);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(5);
    }
  });
  it("builds a CSS stack with quotes and a generic fallback", () => {
    expect(fontStack("Segoe UI, Inter", "sans-serif")).toBe('"Segoe UI", Inter, sans-serif');
    expect(fontStack("Georgia, serif", "serif")).toBe("Georgia, serif");
    expect(fontStack("Cascadia Code", "monospace")).toBe('"Cascadia Code", monospace');
    expect(fontStack("%%%", "monospace")).toBe("monospace");
  });
});

describe("a custom look as variables", () => {
  it("sets exactly the variables the server accepts, in both modes", () => {
    for (const mode of ["light", "dark"] as const) {
      const v = deriveVars(DEFAULT_CUSTOM, mode);
      expect(Object.keys(v).sort()).toEqual([...VAR_NAMES].sort());
      for (const [k, val] of Object.entries(v)) expect(typeof val === "string" && val.length > 0, `${mode} ${k}`).toBe(true);
      expect(v.scheme).toBe(mode);
    }
    const c = compile(DEFAULT_CUSTOM);
    expect(c.light.bg).toBe(DEFAULT_CUSTOM.light.bg);
    expect(c.dark.bg).toBe(DEFAULT_CUSTOM.dark.bg);
  });
  it("keeps the user's own five colours exactly", () => {
    const v = deriveVars(DEFAULT_CUSTOM, "light");
    expect(v.bg).toBe("#f7f7f5"); expect(v.panel).toBe("#ffffff"); expect(v.fg).toBe("#1c1c1a"); expect(v.line).toBe("#deddd8"); expect(v.acc).toBe("#2563eb");
  });
  it("keeps derived text readable even for a poor palette", () => {
    const poor = custom({ light: { bg: "#ffffff", surface: "#fafafa", text: "#bbbbbb", border: "#eeeeee", accent: "#ffe08a" } });
    const v = deriveVars(poor, "light");
    expect(contrast(v.mut, v.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v["acc-text"], v.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v["acc-fg"], v.acc)).toBeGreaterThanOrEqual(4.5);
    for (const k of ["ok", "warn", "bad"]) expect(contrast(v[`${k}-text`], v.bg)).toBeGreaterThanOrEqual(4.5);
  });
  it("keeps text readable on every surface it can land on, badges and selected rows included", () => {
    for (const mode of ["light", "dark"] as const) {
      const v = deriveVars(DEFAULT_CUSTOM, mode);
      const surfaces = [v.bg, v.panel, v.raise, v.panel2, v.side, v.user, v.code];
      for (const k of ["fg", "fg2", "mut", "acc-text", "ok-text", "warn-text", "bad-text"]) for (const g of surfaces) expect(contrast(v[k], g), `${mode} ${k} on ${g}`).toBeGreaterThanOrEqual(4.5);
      for (const k of ["ok", "warn", "bad"]) expect(contrast(v[`${k}-text`], v[`${k}-soft`]), `${mode} ${k} badge`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v["acc-text"], v["acc-soft"]), `${mode} selected`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(v.mut, v["acc-soft"]), `${mode} muted on selected`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("uses the user's status colours and the default ones otherwise", () => {
    const def = deriveVars(DEFAULT_CUSTOM, "dark");
    expect(def.ok).toBe("#6cc28d"); expect(def.bad).toBe("#ef7b6f");
    const own = deriveVars(custom({ status: { ok: "#00aa00", warn: "#ccaa00", bad: "#cc0000" } }), "light");
    expect(own.ok).toBe("#00aa00"); expect(own.warn).toBe("#ccaa00"); expect(own.bad).toBe("#cc0000");
  });
  it("maps size, radius and fonts", () => {
    const v = deriveVars(custom({ size: "l", radius: "round", ui_font: "Inter", heading_font: "Georgia", code_font: "Consolas" }), "light");
    expect(v.fk).toBe("1.12"); expect(v.rk).toBe("1.6"); expect(v.sans).toBe("Inter, sans-serif"); expect(v.serif).toBe("Georgia, serif"); expect(v.mono).toBe("Consolas, monospace");
    expect(deriveVars(custom({ size: "s", radius: "sharp" }), "dark")).toMatchObject({ fk: "0.92", rk: "0.25" });
    expect(deriveVars(DEFAULT_CUSTOM, "light")).toMatchObject({ fk: "1", rk: "1" });
  });
  it("gives the dark mode darker shadows and a stronger scrim", () => {
    expect(deriveVars(DEFAULT_CUSTOM, "dark").scrim).not.toBe(deriveVars(DEFAULT_CUSTOM, "light").scrim);
    expect(deriveVars(DEFAULT_CUSTOM, "dark")["acc-h"]).not.toBe(deriveVars(DEFAULT_CUSTOM, "light")["acc-h"]);
  });
});

describe("the readability report", () => {
  it("flags a pair below AA and passes a good one", () => {
    const good = contrastReport(DEFAULT_CUSTOM, "light");
    expect(good.map((r) => r.id)).toEqual(["text-bg", "text-surface", "btn", "accent-bg", "link", "muted", "border"]);
    expect(good.find((r) => r.id === "text-bg")!.pass).toBe(true);
    const bad = contrastReport(custom({ light: { ...DEFAULT_CUSTOM.light, text: "#aaaaaa" } }), "light");
    const row = bad.find((r) => r.id === "text-bg")!;
    expect(row.pass).toBe(false); expect(row.ratio).toBeLessThan(row.need); expect(row.need).toBe(4.5);
    expect(bad.find((r) => r.id === "accent-bg")!.need).toBe(3);
  });
  it("derived pairs always pass (they are adjusted)", () => {
    for (const mode of ["light", "dark"] as const) {
      const rows = contrastReport(DEFAULT_CUSTOM, mode);
      for (const id of ["btn", "link", "muted"]) expect(rows.find((r) => r.id === id)!.pass, `${mode} ${id}`).toBe(true);
    }
  });
});

describe("theme files", () => {
  it("round-trips an exported theme", () => {
    const text = exportTheme(DEFAULT_CUSTOM);
    expect(JSON.parse(text).format).toBe("agent-studio-theme");
    const back = parseThemeFile(text);
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.value).toEqual(DEFAULT_CUSTOM);
  });
  it("normalises colours and fonts and defaults missing optional fields", () => {
    const r = validateCustom({ light: { ...DEFAULT_CUSTOM.light, accent: "#AABBCC" }, dark: DEFAULT_CUSTOM.dark, ui_font: "'Segoe UI' , Inter" });
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.value.light.accent).toBe("#aabbcc"); expect(r.value.ui_font).toBe("Segoe UI, Inter"); expect(r.value.size).toBe("m"); expect(r.value.status).toBeNull(); expect(r.value.heading_font).toBe("Georgia, serif"); }
    const st = validateCustom({ ...DEFAULT_CUSTOM, status: { ok: "#00AA00", warn: "#cccc00", bad: "#cc0000" } });
    expect(st.ok && st.value.status!.ok).toBe("#00aa00");
  });
  it.each([
    [null, "must be an object"], [[], "must be an object"], ["x", "must be an object"],
    [{ ...DEFAULT_CUSTOM, extra: 1 }, 'Unknown field "extra"'],
    [{ ...DEFAULT_CUSTOM, light: null }, "colours are missing"],
    [{ ...DEFAULT_CUSTOM, light: { ...DEFAULT_CUSTOM.light, bg: "#fff" } }, "light bg must be a colour"],
    [{ ...DEFAULT_CUSTOM, light: { ...DEFAULT_CUSTOM.light, glow: "#ffffff" } }, "unknown colour glow"],
    [{ ...DEFAULT_CUSTOM, dark: { ...DEFAULT_CUSTOM.dark, text: "red" } }, "dark text must be a colour"],
    [{ ...DEFAULT_CUSTOM, status: { ok: "#00aa00" } }, "ok, warn and bad together"],
    [{ ...DEFAULT_CUSTOM, status: { ok: "#00aa00", warn: "#cccc00", bad: "nope" } }, "ok, warn and bad together"],
    [{ ...DEFAULT_CUSTOM, ui_font: "evil; }" }, "ui font"],
    [{ ...DEFAULT_CUSTOM, size: "xl" }, "Size must be"],
    [{ ...DEFAULT_CUSTOM, radius: "blob" }, "Radius must be"],
    [{ ...DEFAULT_CUSTOM, logo: "skull" }, "Logo must be one of"],
    [{ ...DEFAULT_CUSTOM, logo: 3 }, "Logo must be one of"],
  ])("refuses %j", (c, msg) => {
    const r = validateCustom(c);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(msg);
  });
  it("refuses files that are not themes", () => {
    for (const [text, msg] of [["{oops", "not valid JSON"], ["null", "not an Agent Studio theme"], ['{"format":"other"}', "not an Agent Studio theme"], ["x".repeat(20001), "too large"],
      [JSON.stringify({ format: "agent-studio-theme", custom: { ...DEFAULT_CUSTOM, size: "xl" } }), "Size must be"]] as const) {
      const r = parseThemeFile(text);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain(msg);
    }
  });
});

describe("applying a look to the page", () => {
  it("sets the skin, mode and, for custom only, the variables", () => {
    mockMatchMedia(false);
    const root = document.documentElement;
    applyTheme({ ...DEFAULT_THEME, skin: "openai", mode: "dark" });
    expect(root.getAttribute("data-skin")).toBe("openai"); expect(root.getAttribute("data-theme")).toBe("dark"); expect(root.style.getPropertyValue("--acc")).toBe("");
    applyTheme(asCustom());
    expect(root.getAttribute("data-skin")).toBe("custom"); expect(root.getAttribute("data-theme")).toBe("light");
    expect(root.style.getPropertyValue("--acc")).toBe("#2563eb"); expect(root.style.colorScheme).toBe("light");
    applyTheme({ ...asCustom(), mode: "dark" });
    expect(root.style.getPropertyValue("--acc")).toBe("#6ea0ff"); expect(root.style.colorScheme).toBe("dark");
    applyTheme({ ...DEFAULT_THEME });
    expect(root.getAttribute("data-skin")).toBe("claude"); expect(root.hasAttribute("data-theme")).toBe(false);
    expect(root.style.getPropertyValue("--acc")).toBe(""); expect(root.style.colorScheme).toBe("");           // nothing of the custom look is left behind
  });
  it("follows the computer's mode for a custom look", () => {
    mockMatchMedia(true);
    expect(effectiveMode("system")).toBe("dark"); expect(effectiveMode("light")).toBe("light");
    applyTheme({ ...asCustom(), mode: "system" });
    expect(document.documentElement.style.getPropertyValue("--bg")).toBe(DEFAULT_CUSTOM.dark.bg);
    mockMatchMedia(false);
    expect(effectiveMode("system")).toBe("light");
    applyTheme({ ...asCustom(), mode: "system" });
    expect(document.documentElement.style.getPropertyValue("--bg")).toBe(DEFAULT_CUSTOM.light.bg);
  });
  it("uses precompiled variables when it has them", () => {
    mockMatchMedia(false);
    const compiled = { light: { bg: "#010203", scheme: "light" }, dark: { bg: "#040506", scheme: "dark" } };
    applyTheme({ ...asCustom(), compiled });
    expect(document.documentElement.style.getPropertyValue("--bg")).toBe("#010203");
  });
});

describe("remembering the look in the browser", () => {
  it("saves and loads the compact form and the old mode key", () => {
    saveLocal(asCustom());
    expect(JSON.parse(localStorage.getItem("as-look")!)).toMatchObject({ skin: "custom", mode: "light" });
    expect(localStorage.getItem("as-theme")).toBe("light");
    expect(loadLocal()).toMatchObject({ skin: "custom", mode: "light" });
    expect(loadLocal()!.compiled!.dark.bg).toBe(DEFAULT_CUSTOM.dark.bg);
    expect(bootForm(DEFAULT_THEME)).toEqual({ mode: "system", skin: "claude", compiled: null });
    localStorage.clear(); localStorage.setItem("as-theme", "dark");
    expect(loadLocal()).toMatchObject({ skin: "claude", mode: "dark" });
    localStorage.clear(); localStorage.setItem("as-theme", "neon");
    expect(loadLocal()).toBeNull();
    localStorage.setItem("as-look", "{not json");
    expect(loadLocal()).toBeNull();
    localStorage.setItem("as-look", JSON.stringify({ skin: "neon", mode: "light" }));
    expect(loadLocal()).toBeNull();
  });
  it("survives storage that is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(() => saveLocal(DEFAULT_THEME)).not.toThrow();
    expect(loadLocal()).toBeNull();
  });
});

describe("the script that runs before the first paint", () => {
  const run = () => new Function(THEME_BOOT)();
  beforeEach(() => { mockMatchMedia(false); (window as any).__AS_THEME__ = undefined; });
  afterEach(() => { delete (window as any).__AS_THEME__; });
  it("prefers the look the server put in the page", () => {
    (window as any).__AS_THEME__ = { mode: "dark", skin: "openai", compiled: null };
    localStorage.setItem("as-look", JSON.stringify({ mode: "light", skin: "claude", compiled: null }));
    run();
    expect(document.documentElement.getAttribute("data-skin")).toBe("openai"); expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });
  it("falls back to what the browser remembers, including a custom look in both modes", () => {
    const compiled = compile(DEFAULT_CUSTOM);
    localStorage.setItem("as-look", JSON.stringify({ mode: "system", skin: "custom", compiled }));
    run();
    const root = document.documentElement;
    expect(root.getAttribute("data-skin")).toBe("custom"); expect(root.hasAttribute("data-theme")).toBe(false);
    expect(root.style.getPropertyValue("--bg")).toBe(DEFAULT_CUSTOM.light.bg); expect(root.style.colorScheme).toBe("light");
    mockMatchMedia(true); run();
    expect(root.style.getPropertyValue("--bg")).toBe(DEFAULT_CUSTOM.dark.bg); expect(root.style.colorScheme).toBe("dark");
    localStorage.setItem("as-look", JSON.stringify({ mode: "light", skin: "custom", compiled })); run();
    expect(root.getAttribute("data-theme")).toBe("light"); expect(root.style.getPropertyValue("--bg")).toBe(DEFAULT_CUSTOM.light.bg);
  });
  it("still understands the old mode-only key and ignores junk", () => {
    localStorage.setItem("as-theme", "dark"); run();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    document.documentElement.removeAttribute("data-theme");
    localStorage.setItem("as-theme", "neon"); run();
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    localStorage.setItem("as-look", "{bad"); expect(run).not.toThrow();
  });
  it("tolerates a look without compiled variables or a missing skin", () => {
    (window as any).__AS_THEME__ = { mode: "light", skin: "custom", compiled: null }; run();
    expect(document.documentElement.getAttribute("data-skin")).toBe("custom");
    (window as any).__AS_THEME__ = { mode: "system" }; run();
    expect(document.documentElement.getAttribute("data-skin")).toBe("claude");
  });
});

describe("the theme store", () => {
  beforeEach(() => { vi.useFakeTimers(); mockMatchMedia(false); __resetThemeStore(); });
  afterEach(() => { vi.useRealTimers(); });
  const fetchOk = () => { const f = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }); vi.stubGlobal("fetch", f); return f; };

  it("applies at once, remembers locally, and saves to the server after a short pause", async () => {
    const f = fetchOk();
    const seen = vi.fn(); const un = subscribeTheme(seen);
    const heard = vi.fn(); window.addEventListener("as-theme", heard);
    setSkin("custom");
    expect(document.documentElement.getAttribute("data-skin")).toBe("custom");
    expect(getTheme().compiled).not.toBeNull(); expect(seen).toHaveBeenCalled(); expect(heard).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("as-look")!).skin).toBe("custom");
    expect(f).not.toHaveBeenCalled();
    patchCustom({ size: "l" });                                       // a second change inside the pause: one save, with both
    await vi.advanceTimersByTimeAsync(450);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(url).toContain("/api/theme"); expect(init.method).toBe("PUT");
    const body = JSON.parse(init.body);
    expect(body.skin).toBe("custom"); expect(body.custom.size).toBe("l"); expect(body.compiled.light.fk).toBe("1.12");
    expect(getSaveState().state).toBe("saved");
    un(); window.removeEventListener("as-theme", heard);
  });
  it("does not send a compiled set for the built-in looks", async () => {
    const f = fetchOk();
    setSkin("openai");
    await vi.advanceTimersByTimeAsync(450);
    expect(JSON.parse(f.mock.calls[0][1].body).compiled).toBeNull();
  });
  it("can show a look without saving it", async () => {
    const f = fetchOk();
    setTheme({ ...DEFAULT_THEME, skin: "openai" }, false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(f).not.toHaveBeenCalled(); expect(localStorage.getItem("as-look")).toBeNull();
    expect(document.documentElement.getAttribute("data-skin")).toBe("openai");
  });
  it("mode, reset and custom reset", async () => {
    fetchOk();
    setMode("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    patchCustom({ ui_font: "Inter" });
    expect(getTheme().custom.ui_font).toBe("Inter");
    resetCustom();
    expect(getTheme().custom).toEqual(DEFAULT_CUSTOM); expect(getTheme().mode).toBe("dark");
    resetTheme();
    expect(getTheme()).toMatchObject({ skin: "claude", mode: "system" });
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });
  it("reports a refused or failed save without losing the look", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ detail: "skin must be one of: claude" }) }));
    setSkin("openai");
    await vi.advanceTimersByTimeAsync(450);
    expect(getSaveState()).toEqual({ state: "error", error: "skin must be one of: claude" });
    expect(document.documentElement.getAttribute("data-skin")).toBe("openai");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => { throw new Error("no body"); } }));
    setSkin("claude");
    await vi.advanceTimersByTimeAsync(450);
    expect(getSaveState()).toEqual({ state: "error", error: "HTTP 500" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    setSkin("openai");
    await vi.advanceTimersByTimeAsync(450);
    expect(getSaveState()).toEqual({ state: "error", error: "offline" });
  });
});

describe("start-up sync", () => {
  beforeEach(() => { mockMatchMedia(false); __resetThemeStore(); });
  const server = (t: any) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => t }));

  it("takes the server's saved look as the truth and remembers it", async () => {
    server({ skin: "custom", mode: "dark", custom: { ...DEFAULT_CUSTOM, ui_font: "Inter" }, compiled: null });
    await syncTheme();
    expect(getTheme()).toMatchObject({ skin: "custom", mode: "dark" });
    expect(getTheme().custom.ui_font).toBe("Inter"); expect(getTheme().compiled).not.toBeNull();
    expect(document.documentElement.getAttribute("data-skin")).toBe("custom"); expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(JSON.parse(localStorage.getItem("as-look")!)).toMatchObject({ skin: "custom", mode: "dark" });
  });
  it("fills in missing custom fields from the defaults", async () => {
    server({ skin: "openai", mode: "light", custom: { ui_font: "Inter" } });
    await syncTheme();
    expect(getTheme().custom).toMatchObject({ ...DEFAULT_CUSTOM, ui_font: "Inter" });
  });
  it("keeps what the browser remembers when the server cannot be reached or answers badly", async () => {
    saveLocal({ ...DEFAULT_THEME, skin: "openai", mode: "dark" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    await syncTheme();
    expect(document.documentElement.getAttribute("data-skin")).toBe("openai");
    expect(getTheme().skin).toBe("openai");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    await syncTheme();
    expect(getTheme().skin).toBe("openai");
    server({ skin: "neon", mode: "light" });
    await syncTheme();
    expect(getTheme().skin).toBe("openai");                         // a nonsense answer is ignored
    server(null);
    await syncTheme();
    expect(getTheme().skin).toBe("openai");
  });
  it("works with nothing remembered and nothing reachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    await syncTheme();
    expect(getTheme()).toMatchObject({ skin: "claude", mode: "system" });
  });
  it("every colour field is covered by the editor list", () => {
    expect(COLOR_FIELDS).toEqual(["bg", "surface", "text", "border", "accent"]);
  });
});
