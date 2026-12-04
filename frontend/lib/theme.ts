// Appearance: the look of the app (Claude, OpenAI or Custom), light/dark/system, and the colour maths for a custom look.
// The Claude and OpenAI looks live in app/globals.css. A custom look is worked out here from five colours per mode
// and written onto <html> as inline CSS variables; the server only validates and keeps what is computed here.
import { API_BASE } from "@/lib/api";

export type Skin = "claude" | "openai" | "custom";
export type Mode = "system" | "light" | "dark";
export type Palette = { bg: string; surface: string; text: string; border: string; accent: string };
export type Status = { ok: string; warn: string; bad: string };
export type Size = "s" | "m" | "l";
export type Radius = "sharp" | "default" | "round";
/** The marks a theme can put in the corner of the sidebar (drawn in components/Logo.tsx; the server accepts the same list). */
export const LOGOS = ["spark", "bolt", "hexagon", "diamond", "orbit", "bubble", "target", "star", "heart", "shield", "leaf", "flame", "cloud", "moon", "crown", "sun"] as const;
export type LogoId = (typeof LOGOS)[number];
export const LOGO_LABELS: Record<LogoId, string> = { spark: "Spark", bolt: "Bolt", hexagon: "Hexagon", diamond: "Diamond", orbit: "Orbit", bubble: "Bubble", target: "Target", star: "Star", heart: "Heart", shield: "Shield", leaf: "Leaf", flame: "Flame", cloud: "Cloud", moon: "Moon", crown: "Crown", sun: "Sun" };
export type Custom = {
  light: Palette; dark: Palette; status: Status | null;
  ui_font: string; heading_font: string; code_font: string; size: Size; radius: Radius; logo: LogoId;
};
export type Vars = Record<string, string>;
export type Compiled = { light: Vars; dark: Vars };
export type ThemeConfig = { skin: Skin; mode: Mode; custom: Custom; compiled: Compiled | null };

export const SKINS: Skin[] = ["claude", "openai", "custom"];
export const MODES: Mode[] = ["system", "light", "dark"];
export const COLOR_FIELDS: (keyof Palette)[] = ["bg", "surface", "text", "border", "accent"];
export const STATUS_FIELDS: (keyof Status)[] = ["ok", "warn", "bad"];
export const GENERIC_FONTS = ["serif", "sans-serif", "monospace", "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace"];
export const SIZE_SCALE: Record<Size, number> = { s: 0.92, m: 1, l: 1.12 };
export const RADIUS_SCALE: Record<Radius, number> = { sharp: 0.25, default: 1, round: 1.6 };

// The variables a custom look may set: the same list the server accepts (backend/app/theme.py VARS).
export const VAR_NAMES = ["bg", "side", "panel", "panel2", "raise", "line", "line2", "fg", "fg2", "mut", "faint", "acc", "acc-h", "acc-soft", "acc-fg",
  "acc-text", "ok", "ok-soft", "warn", "warn-soft", "bad", "bad-soft", "ok-text", "warn-text", "bad-text", "user", "code",
  "viz-1", "viz-2", "viz-3", "viz-4", "viz-5", "viz-6", "viz-7", "viz-8", "viz-other", "viz-grid", "viz-axis",
  "shadow", "shadow-lg", "scrim", "sans", "serif", "mono", "rk", "fk", "scheme"];

export const DEFAULT_CUSTOM: Custom = {
  light: { bg: "#f7f7f5", surface: "#ffffff", text: "#1c1c1a", border: "#deddd8", accent: "#2563eb" },
  dark: { bg: "#1b1b1a", surface: "#242423", text: "#f1f1ee", border: "#3a3a37", accent: "#6ea0ff" },
  status: null,
  ui_font: "Segoe UI, system-ui, sans-serif", heading_font: "Georgia, serif", code_font: "Cascadia Code, Consolas, monospace",
  size: "m", radius: "default", logo: "spark",
};
export const DEFAULT_THEME: ThemeConfig = { skin: "claude", mode: "system", custom: DEFAULT_CUSTOM, compiled: null };

/** What each built-in skin looks like, for the preview cards in Settings (kept equal to globals.css by a test). */
export const PRESETS: Record<"claude" | "openai", { label: string; blurb: string; font: string; light: Palette; dark: Palette }> = {
  claude: { label: "Claude", blurb: "Warm paper tones, a terracotta accent and serif titles.", font: "Iowan Old Style, Georgia, serif",
    light: { bg: "#f5f4ef", surface: "#fdfcf8", text: "#1f1e1c", border: "#e2ded2", accent: "#b5522d" },
    dark: { bg: "#262624", surface: "#2c2c2a", text: "#f2f0e9", border: "#3c3b37", accent: "#d97757" } },
  openai: { label: "OpenAI", blurb: "Clean and neutral, a green accent, sans-serif titles, tighter corners.", font: "Inter, Segoe UI, system-ui, sans-serif",
    light: { bg: "#ffffff", surface: "#f7f7f8", text: "#0d0d0d", border: "#e5e5e8", accent: "#0c8363" },
    dark: { bg: "#212121", surface: "#2a2a2a", text: "#ececec", border: "#3a3a3a", accent: "#19c37d" } },
};

// ---------------------------------------------------------------------------------------------------- colour maths
export type RGB = [number, number, number];
const HEX = /^#[0-9a-fA-F]{6}$/;
export const isHex = (v: unknown): v is string => typeof v === "string" && HEX.test(v);
export const toRgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
export const toHex = ([r, g, b]: RGB) => "#" + [r, g, b].map((n) => clamp(n).toString(16).padStart(2, "0")).join("");
/** `t` of the way from a to b. */
export function mix(a: string, b: string, t: number): string {
  const x = toRgb(a), y = toRgb(b);
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}
export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** White or near-black, whichever reads better on `bg`. */
export function readableOn(bg: string): string {
  return contrast("#ffffff", bg) >= contrast("#111111", bg) ? "#ffffff" : "#111111";
}
/** Moves `fg` towards black or white (whichever helps) until it reads at `min`:1 on every one of `bgs`. */
export function ensureContrast(fg: string, bgs: string[], min = 4.5): string {
  const worst = (c: string) => Math.min(...bgs.map((b) => contrast(c, b)));
  if (worst(fg) >= min) return fg;
  const avg = bgs.reduce((s, b) => s + luminance(b), 0) / bgs.length;
  const target = avg > 0.4 ? "#000000" : "#ffffff";
  let out = fg;
  for (let i = 1; i <= 25; i++) { out = mix(fg, target, i * 0.04); if (worst(out) >= min) return out; }
  return out;
}

// -------------------------------------------------------------------------------------------------------- fonts
export const FONT_NAME = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,59}$/;
/** "Segoe UI, system-ui" -> the names, or an error. At most six, plain names only: no quotes, urls or punctuation tricks. */
export function parseFonts(v: unknown): { ok: true; names: string[] } | { ok: false; error: string } {
  if (typeof v !== "string" || !v.trim()) return { ok: false, error: "Type at least one font name" };
  const names = v.split(",").map((p) => p.trim().replace(/^['"]+|['"]+$/g, ""));
  if (names.length > 6 || names.some((n) => !n)) return { ok: false, error: "Give 1 to 6 font names separated by commas" };
  const bad = names.find((n) => !GENERIC_FONTS.includes(n) && !FONT_NAME.test(n));
  if (bad) return { ok: false, error: `"${bad.slice(0, 30)}" is not a plain font name (letters, digits, spaces, dots and dashes)` };
  return { ok: true, names };
}
/** A CSS font stack: names with spaces get quotes, and a generic family is always the last fallback. */
export function fontStack(v: string, generic: "sans-serif" | "serif" | "monospace"): string {
  const p = parseFonts(v);
  const names = p.ok ? p.names : [];
  const q = names.map((n) => (GENERIC_FONTS.includes(n) || !/[ ]/.test(n) ? n : `"${n}"`));
  if (!names.some((n) => GENERIC_FONTS.includes(n))) q.push(generic);
  return q.join(", ");
}

// ----------------------------------------------------------------------------------- the custom look as variables
const STATUS_BASE: Record<"light" | "dark", Status> = {
  light: { ok: "#3f8a5c", warn: "#b7791f", bad: "#c2453b" },
  dark: { ok: "#6cc28d", warn: "#e2a64a", bad: "#ef7b6f" },
};
const VIZ: Record<"light" | "dark", string[]> = {
  light: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#6250d6", "#008300", "#e34948"],
  dark: ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#9085e9", "#0ca30c", "#e66767"],
};

/** Every variable for one mode, derived from five colours so a custom look is always complete and readable. */
export function deriveVars(c: Custom, mode: "light" | "dark"): Vars {
  const p = c[mode], dark = mode === "dark";
  const { bg, surface, text, border, accent } = p;
  const side = mix(bg, text, 0.04), panel2 = mix(bg, text, 0.07);
  const raise = dark ? mix(surface, "#ffffff", 0.04) : mix(surface, "#ffffff", 0.6);
  const user = mix(bg, text, 0.09), code = mix(bg, text, 0.05);
  const soft = (col: string) => mix(col, bg, dark ? 0.78 : 0.86);
  const accSoft = mix(accent, bg, dark ? 0.78 : 0.86);
  const base = [bg, surface, raise, panel2, side, user, code];                    // every surface text can land on
  const st = c.status ?? STATUS_BASE[mode];
  const statusText = (k: keyof Status) => ensureContrast(st[k], [...base, soft(st[k])]);
  const v: Vars = {
    bg, side, panel: surface, panel2, raise,
    line: border, line2: mix(border, text, 0.2),
    fg: text, fg2: ensureContrast(mix(text, bg, 0.2), base), mut: ensureContrast(mix(text, bg, 0.42), [...base, accSoft]), faint: mix(text, bg, 0.62),
    acc: accent, "acc-h": dark ? mix(accent, "#ffffff", 0.12) : mix(accent, "#000000", 0.12),
    "acc-soft": accSoft, "acc-fg": readableOn(accent), "acc-text": ensureContrast(accent, [...base, accSoft]),
    ok: st.ok, "ok-soft": soft(st.ok), "ok-text": statusText("ok"),
    warn: st.warn, "warn-soft": soft(st.warn), "warn-text": statusText("warn"),
    bad: st.bad, "bad-soft": soft(st.bad), "bad-text": statusText("bad"),
    user, code,
    "viz-other": mix(text, bg, 0.55), "viz-grid": mix(bg, text, 0.1), "viz-axis": mix(bg, text, 0.2),
    shadow: dark ? "0 1px 2px rgba(0,0,0,.3),0 4px 16px rgba(0,0,0,.25)" : "0 1px 2px rgba(0,0,0,.06),0 4px 16px rgba(0,0,0,.07)",
    "shadow-lg": dark ? "0 12px 40px rgba(0,0,0,.5)" : "0 2px 6px rgba(0,0,0,.07),0 12px 40px rgba(0,0,0,.12)",
    scrim: dark ? "rgba(0,0,0,.6)" : "rgba(0,0,0,.4)",
    sans: fontStack(c.ui_font, "sans-serif"), serif: fontStack(c.heading_font, "serif"), mono: fontStack(c.code_font, "monospace"),
    rk: String(RADIUS_SCALE[c.radius]), fk: String(SIZE_SCALE[c.size]), scheme: mode,
  };
  VIZ[mode].forEach((col, i) => { v[`viz-${i + 1}`] = col; });
  return v;
}
export const compile = (c: Custom): Compiled => ({ light: deriveVars(c, "light"), dark: deriveVars(c, "dark") });

export type ContrastRow = { id: string; label: string; fg: string; bg: string; ratio: number; need: number; pass: boolean };
/** The checks a custom look is judged by: AA is 4.5:1 for text and 3:1 for large text and controls. */
export function contrastReport(c: Custom, mode: "light" | "dark"): ContrastRow[] {
  const v = deriveVars(c, mode), p = c[mode];
  const row = (id: string, label: string, fg: string, bg: string, need: number): ContrastRow => {
    const ratio = contrast(fg, bg);
    return { id, label, fg, bg, ratio, need, pass: ratio >= need };
  };
  return [
    row("text-bg", "Text on the page", p.text, p.bg, 4.5),
    row("text-surface", "Text on cards", p.text, p.surface, 4.5),
    row("btn", "Button label on the accent", v["acc-fg"], p.accent, 4.5),
    row("accent-bg", "Accent against the page (controls, focus ring)", p.accent, p.bg, 3),
    row("link", "Links and accent text on the page (adjusted if needed)", v["acc-text"], p.bg, 4.5),
    row("muted", "Secondary text on the page (adjusted if needed)", v.mut, p.bg, 4.5),
    row("border", "Borders against the page", p.border, p.bg, 1.25),
  ];
}

// ------------------------------------------------------------------------------------------------ validate a file
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export function validateCustom(c: unknown): Parsed<Custom> {
  if (!c || typeof c !== "object" || Array.isArray(c)) return { ok: false, error: "The custom theme must be an object" };
  const o = c as Record<string, unknown>;
  const extra = Object.keys(o).find((k) => !(k in DEFAULT_CUSTOM));
  if (extra) return { ok: false, error: `Unknown field "${extra}"` };
  const pal = (x: unknown, label: string): Parsed<Palette> => {
    if (!x || typeof x !== "object") return { ok: false, error: `${label} colours are missing` };
    const q = x as Record<string, unknown>, bad = Object.keys(q).find((k) => !COLOR_FIELDS.includes(k as keyof Palette));
    if (bad) return { ok: false, error: `${label}: unknown colour ${bad}` };
    const out: Partial<Palette> = {};
    for (const k of COLOR_FIELDS) {
      if (!isHex(q[k])) return { ok: false, error: `${label} ${k} must be a colour like #1a2b3c` };
      out[k] = (q[k] as string).toLowerCase();
    }
    return { ok: true, value: out as Palette };
  };
  const light = pal(o.light, "light"); if (!light.ok) return light;
  const dark = pal(o.dark, "dark"); if (!dark.ok) return dark;
  let status: Status | null = null;
  if (o.status != null) {
    const s = o.status as Record<string, unknown>;
    if (typeof s !== "object" || Object.keys(s).length !== 3 || !STATUS_FIELDS.every((k) => isHex(s[k]))) return { ok: false, error: "Status colours must be ok, warn and bad together, each like #1a2b3c" };
    status = { ok: (s.ok as string).toLowerCase(), warn: (s.warn as string).toLowerCase(), bad: (s.bad as string).toLowerCase() };
  }
  const fonts: Partial<Custom> = {};
  for (const k of ["ui_font", "heading_font", "code_font"] as const) {
    const p = parseFonts(o[k] ?? DEFAULT_CUSTOM[k]);
    if (!p.ok) return { ok: false, error: `${k.replace("_", " ")}: ${p.error}` };
    fonts[k] = p.names.join(", ");
  }
  const size = (o.size ?? "m") as Size, radius = (o.radius ?? "default") as Radius;
  if (!["s", "m", "l"].includes(size)) return { ok: false, error: "Size must be s, m or l" };
  if (!["sharp", "default", "round"].includes(radius)) return { ok: false, error: "Radius must be sharp, default or round" };
  const logo = (o.logo ?? "spark") as LogoId;
  if (!LOGOS.includes(logo)) return { ok: false, error: `Logo must be one of: ${LOGOS.join(", ")}` };
  return { ok: true, value: { light: light.value, dark: dark.value, status, ui_font: fonts.ui_font!, heading_font: fonts.heading_font!, code_font: fonts.code_font!, size, radius, logo } };
}

export const THEME_FILE = "agent-studio-theme";
export const exportTheme = (c: Custom) => JSON.stringify({ format: THEME_FILE, version: 1, custom: c }, null, 2);
/** Reads a theme file: strictly JSON, only the known fields, no scripts or addresses. */
export function parseThemeFile(text: string): Parsed<Custom> {
  if (text.length > 20000) return { ok: false, error: "That file is too large to be a theme" };
  let j: any;
  try { j = JSON.parse(text); } catch { return { ok: false, error: "That file is not valid JSON" }; }
  if (!j || j.format !== THEME_FILE) return { ok: false, error: "That is not an Agent Studio theme file" };
  return validateCustom(j.custom);
}

// ------------------------------------------------------------------------------------------------ apply to the page
const LOOK_KEY = "as-look", MODE_KEY = "as-theme";
export const effectiveMode = (mode: Mode): "light" | "dark" =>
  mode === "system" ? (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light") : mode;

/** Writes the look onto <html>: the skin, light/dark, and (custom only) the computed variables. */
export function applyTheme(t: ThemeConfig, root: HTMLElement = document.documentElement): void {
  root.setAttribute("data-skin", t.skin);
  if (t.mode === "system") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", t.mode);
  for (const n of VAR_NAMES) { if (n === "scheme") root.style.removeProperty("color-scheme"); else root.style.removeProperty("--" + n); }
  if (t.skin === "custom") {
    const vars = (t.compiled ?? compile(t.custom))[effectiveMode(t.mode)];
    for (const [k, val] of Object.entries(vars)) { if (k === "scheme") root.style.setProperty("color-scheme", val); else root.style.setProperty("--" + k, val); }
  }
}

/** The compact form kept in the browser and injected by the server; the inline script in the page head reads exactly this. */
export const bootForm = (t: ThemeConfig) => ({ mode: t.mode, skin: t.skin, compiled: t.skin === "custom" ? t.compiled ?? compile(t.custom) : null });
export function saveLocal(t: ThemeConfig): void {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(bootForm(t)));
    localStorage.setItem(MODE_KEY, t.mode);       // the old key, kept for older code
  } catch { /* storage may be blocked */ }
}
export function loadLocal(): ThemeConfig | null {
  try {
    const raw = localStorage.getItem(LOOK_KEY);
    if (raw) {
      const j = JSON.parse(raw);
      if (SKINS.includes(j.skin) && MODES.includes(j.mode)) return { ...DEFAULT_THEME, skin: j.skin, mode: j.mode, compiled: j.compiled ?? null };
    }
    const m = localStorage.getItem(MODE_KEY);
    if (m === "light" || m === "dark") return { ...DEFAULT_THEME, mode: m };
  } catch { /* ignore */ }
  return null;
}

// The inline script in <head>: runs before the first paint, so the saved look never flashes. The server injects
// window.__AS_THEME__ (the desktop app's port changes on every launch, so the browser cannot remember it).
export const THEME_BOOT = `try{var T=window.__AS_THEME__;if(!T){var s=localStorage.getItem("${LOOK_KEY}");T=s?JSON.parse(s):null}var d=document.documentElement;if(T){var m=T.mode;d.setAttribute("data-skin",T.skin||"claude");if(m==="light"||m==="dark")d.setAttribute("data-theme",m);else d.removeAttribute("data-theme");if(T.skin==="custom"&&T.compiled){var e=(m==="light"||m==="dark")?m:(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");var v=T.compiled[e]||{};for(var k in v){if(k==="scheme")d.style.colorScheme=v[k];else d.style.setProperty("--"+k,v[k])}}}else{var t=localStorage.getItem("${MODE_KEY}");if(t==="light"||t==="dark")d.setAttribute("data-theme",t)}}catch(x){}`;

// ------------------------------------------------------------------------------------------------------- the store
export type SaveState = "idle" | "saving" | "saved" | "error";
let current: ThemeConfig = DEFAULT_THEME;
let saveState: SaveState = "idle", saveError = "";
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const subscribeTheme = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const getTheme = () => current;
export const getSaveState = () => ({ state: saveState, error: saveError });

function withCompiled(t: ThemeConfig): ThemeConfig {
  return { ...t, compiled: t.skin === "custom" ? compile(t.custom) : null };
}
async function push(t: ThemeConfig): Promise<void> {
  saveState = "saving"; emit();
  try {
    const r = await fetch(API_BASE + "/api/theme", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(t) });
    if (!r.ok) { const b = await r.json().catch(() => null); throw new Error(typeof b?.detail === "string" ? b.detail : `HTTP ${r.status}`); }
    saveState = "saved"; saveError = "";
  } catch (e) { saveState = "error"; saveError = (e as Error).message; }
  emit();
}
/** Show a look now. `persist` also remembers it in the browser and (after a short pause) on the server. */
export function setTheme(next: ThemeConfig, persist = true): void {
  current = withCompiled(next);
  applyTheme(current);
  window.dispatchEvent(new Event("as-theme"));
  if (persist) {
    saveLocal(current);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void push(current); }, 400);
  }
  emit();
}
export const setMode = (mode: Mode) => setTheme({ ...current, mode });
export const setSkin = (skin: Skin) => setTheme({ ...current, skin });
export const patchCustom = (patch: Partial<Custom>) => setTheme({ ...current, custom: { ...current.custom, ...patch } });
export const resetCustom = () => setTheme({ ...current, custom: DEFAULT_CUSTOM });
/** Back to the default look (Claude, follow the computer). */
export const resetTheme = () => setTheme(DEFAULT_THEME);

/** Start-up: show what the browser remembers, then take the server's copy as the truth. */
export async function syncTheme(): Promise<void> {
  const local = loadLocal();
  if (local) { current = { ...current, ...local }; }
  try {
    const r = await fetch(API_BASE + "/api/theme");
    if (!r.ok) return;
    const t = (await r.json()) as ThemeConfig;
    if (!t || !SKINS.includes(t.skin) || !MODES.includes(t.mode)) return;
    current = withCompiled({ ...DEFAULT_THEME, ...t, custom: { ...DEFAULT_CUSTOM, ...t.custom } });
    applyTheme(current); saveLocal(current);
    window.dispatchEvent(new Event("as-theme"));
  } catch { if (local) applyTheme(current); }
  emit();
}
/** For tests. */
export function __resetThemeStore() { current = DEFAULT_THEME; saveState = "idle"; saveError = ""; if (timer) clearTimeout(timer); timer = null; }
