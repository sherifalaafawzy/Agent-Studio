// Guards the theming rules: every colour, font size and corner goes through a token, the built-in looks match what
// Settings shows and are readable, and the browser and server agree on which variables a custom look may set.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRESETS, VAR_NAMES, contrast, deriveVars, DEFAULT_CUSTOM } from "@/lib/theme";

const ROOT = path.resolve(__dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
const css = read("app/globals.css");

/** `selector{ --a:1; --b:2 }` -> {a: "1", b: "2"} for the first block that starts with this exact selector text. */
function block(selector: string): Record<string, string> {
  const at = css.indexOf(selector + "{");
  if (at < 0) throw new Error(`no block ${selector}`);
  let depth = 0, i = css.indexOf("{", at);
  const start = i + 1;
  for (; i < css.length; i++) { if (css[i] === "{") depth++; else if (css[i] === "}") { depth--; if (!depth) break; } }
  const body = css.slice(start, i).replace(/\/\*[\s\S]*?\*\//g, "");
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
const CLAUDE_LIGHT = block(":root");
const CLAUDE_DARK = { ...CLAUDE_LIGHT, ...block(':root[data-theme="dark"]') };
const OPENAI_LIGHT = { ...CLAUDE_LIGHT, ...block(':root[data-skin="openai"]') };
const OPENAI_DARK = { ...CLAUDE_DARK, ...block(':root[data-skin="openai"][data-theme="dark"]') };
const SKINS = { "claude light": CLAUDE_LIGHT, "claude dark": CLAUDE_DARK, "openai light": OPENAI_LIGHT, "openai dark": OPENAI_DARK };

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) walk(rel, out); else if (/\.(tsx?|css)$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(rel);
  }
  return out;
}

describe("the built-in looks", () => {
  it("Settings shows the colours the stylesheet really uses", () => {
    const map: [keyof typeof PRESETS, "light" | "dark", Record<string, string>][] = [
      ["claude", "light", CLAUDE_LIGHT], ["claude", "dark", CLAUDE_DARK], ["openai", "light", OPENAI_LIGHT], ["openai", "dark", OPENAI_DARK]];
    for (const [skin, mode, vars] of map) {
      const p = PRESETS[skin][mode];
      expect(p, `${skin} ${mode}`).toEqual({ bg: vars.bg, surface: vars.panel, text: vars.fg, border: vars.line, accent: vars.acc });
    }
  });

  it("OpenAI's two dark blocks (follow the computer, and picked by hand) say the same thing", () => {
    const media = block(':root[data-skin="openai"]:not([data-theme="light"])');
    const manual = block(':root[data-skin="openai"][data-theme="dark"]');
    // the first selector sits inside @media; block() finds it by its text
    expect(Object.keys(media).sort()).toEqual(Object.keys(manual).sort());
    for (const k of Object.keys(manual)) expect(media[k], k).toBe(manual[k]);
  });

  it("OpenAI dark overrides every colour OpenAI light sets", () => {
    const light = Object.keys(block(':root[data-skin="openai"]')), dark = block(':root[data-skin="openai"][data-theme="dark"]');
    const modeless = new Set(["serif", "sans", "rk", "shade", "mono"]);
    for (const k of light) if (!modeless.has(k)) expect(dark, `--${k} missing from the dark block`).toHaveProperty(k);
  });

  it.each(Object.entries(SKINS))("%s: text, accents and status text are readable (WCAG AA 4.5:1) on every surface", (_name, v) => {
    const grounds = [v.bg, v.panel, v.panel2, v.side, v.raise];
    const checks: [string, string, string[]][] = [
      ["fg", v.fg, grounds], ["fg2", v["fg2"], grounds], ["mut", v.mut, grounds], ["acc-text", v["acc-text"], grounds],
      ["ok-text", v["ok-text"], grounds], ["warn-text", v["warn-text"], grounds], ["bad-text", v["bad-text"], grounds],
    ];
    for (const [label, fg, bgs] of checks) for (const bg of bgs) expect(contrast(fg, bg), `${_name} ${label} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v["acc-fg"], v.acc), `${_name} button label`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v["acc-fg"], v["acc-h"]), `${_name} button label on hover`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v["ok-text"], v["ok-soft"]), `${_name} ok on its fill`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v["warn-text"], v["warn-soft"]), `${_name} warn on its fill`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v["bad-text"], v["bad-soft"]), `${_name} bad on its fill`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v["acc-text"], v["acc-soft"]), `${_name} accent on its fill`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v.acc, v.bg), `${_name} accent as a control`).toBeGreaterThanOrEqual(3);
  });

  it("the default custom look is readable too", () => {
    for (const mode of ["light", "dark"] as const) {
      const v = deriveVars(DEFAULT_CUSTOM, mode);
      for (const k of ["fg", "fg2", "mut", "acc-text", "ok-text", "warn-text", "bad-text"]) for (const g of [v.bg, v.panel, v.panel2]) expect(contrast(v[k], g), `${mode} ${k} on ${g}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("the variables a custom look sets", () => {
  it("are exactly what the server accepts", () => {
    const py = read("../backend/app/theme.py");
    const body = /^VARS = \(([\s\S]*?)\)\n/m.exec(py)![1];
    const server = [...body.matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]);
    expect([...VAR_NAMES].sort()).toEqual(server.sort());
  });
  it("each exists in the base stylesheet (so a custom look overrides something real)", () => {
    const special = new Set(["scheme", "sans", "serif", "mono"]);
    for (const k of VAR_NAMES) if (!special.has(k)) expect(CLAUDE_LIGHT, `--${k}`).toHaveProperty(k);
    for (const k of ["sans", "serif", "mono"]) expect(CLAUDE_LIGHT).toHaveProperty(k);
  });
});

describe("no colour, text size or corner bypasses the tokens", () => {
  const lines = css.split("\n");

  it("font sizes in the stylesheet all scale with the text-size setting", () => {
    const raw = lines.map((l, i) => [i + 1, l] as const).filter(([, l]) => /font-size:\s*\d*\.?\d+px/.test(l) || /\bfont:[^;}]*\d+px/.test(l.replace(/calc\([^)]*\)/g, "")));
    expect(raw.map(([n, l]) => `${n}: ${l.slice(0, 90)}`)).toEqual([]);
  });

  it("corner sizes in the stylesheet all scale with the corner setting", () => {
    const raw = lines.map((l, i) => [i + 1, l] as const).filter(([, l]) => /border(?:-(?:top|bottom)-(?:left|right))?-radius:[^;}]*(?<![\d.])(?:[1-9]\d?(?:\.\d+)?)px(?!\*)/.test(l.replace(/calc\([^)]*\)/g, "")));
    expect(raw.map(([n, l]) => `${n}: ${l.slice(0, 90)}`)).toEqual([]);
  });

  // Colours that are on purpose not themed: a switch knob and a status dot are white by design, search-hit highlighting is
  // a self-contained yellow with dark text, the brand tiles carry white initials on their own colours, previews of other
  // people's pages and video need a neutral ground, and one map popup is a light card whatever the app looks like.
  const ALLOWED_CSS = [".switch i:before", ".err-dot", "mark{", ".mono{", ".html-frame", ".media-block video", ".chart-lab.b", "svg.uc-qr", ".apps-frame", ".live-video",
    "-webkit-mask-image", "mask-image", "wiz-steps li.done", "button.danger", ".err-dot"];
  it("the stylesheet has no stray hex colours outside the token blocks", () => {
    const stray: string[] = [];
    let inTokens = true;
    lines.forEach((l, i) => {
      if (l.startsWith("*{box-sizing")) inTokens = false;
      if (inTokens || !/#[0-9a-fA-F]{3,8}\b/.test(l)) return;
      if (ALLOWED_CSS.some((a) => l.includes(a))) return;
      stray.push(`${i + 1}: ${l.slice(0, 110)}`);
    });
    expect(stray).toEqual([]);
  });

  // Colours written in code. Each file below has a reason; a new file with a hard-coded colour fails this test.
  const COLOUR_IN_CODE = new Map<string, string>([
    ["lib/theme.ts", "the palettes of the built-in looks and the custom look's defaults"],
    ["components/ThemeSettings.tsx", "an example colour (#1a2b3c) in a message"],
    ["lib/brandIcons.ts", "brand logos keep their own colours"],
    ["lib/uikit/exporters.ts", "SVG export reads colours the page computed"],
    ["lib/uikit/samples.generated.ts", "sample data for the component catalogue"],
    ["components/mcp/shared.ts", "initials tiles for servers: fixed colours, white text at 4.5:1 or better"],
    ["components/Runs.tsx", "one colour per agent in a run, the same in every look so an agent keeps its colour"],
    ["components/uikit/useColors.ts", "last-resort chart colours before the page's styles can be read"],
    ["components/uikit/cards2.tsx", "the colour-palette card shows colours an agent supplies"],
    ["components/uikit/charts1.tsx", "white label on a dark heat-map cell"],
  ]);
  it("code has no hard-coded colours except where listed", () => {
    const files = [...walk("app"), ...walk("components"), ...walk("lib")].filter((f) => !f.endsWith(".css") && !f.includes("lib/docs/generated"));
    const found = files.filter((f) => /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])|rgba?\(/.test(read(f)));
    expect(found.sort()).toEqual([...COLOUR_IN_CODE.keys()].sort());
  });

  it("code has no fallback colours inside var()", () => {
    const files = [...walk("app"), ...walk("components")].filter((f) => !f.endsWith(".css"));
    const bad = files.filter((f) => /var\(--[a-z0-9-]+,\s*#[0-9a-fA-F]{3,8}\)/.test(read(f)));
    expect(bad).toEqual([]);
  });

  it("the pre-paint script and the look store use the same storage key", () => {
    const t = read("lib/theme.ts");
    expect(t).toContain('LOOK_KEY = "as-look"');
    expect(t).toContain("window.__AS_THEME__");
  });
});
