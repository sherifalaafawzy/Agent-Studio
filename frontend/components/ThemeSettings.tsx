"use client";
// Settings > Appearance: pick the look (Claude, OpenAI or Custom), light/dark/system, and for Custom the colours, fonts,
// text size and corner roundness. Every change shows at once and is remembered; nothing is downloaded (fonts are names of
// fonts already installed on this PC).
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import InfoTip from "./InfoTip";
import { LogoMark } from "./Logo";
import { toast } from "./Nav";
import {
  COLOR_FIELDS, LOGOS, LOGO_LABELS, MODES, PRESETS, STATUS_FIELDS, effectiveMode, contrastReport, deriveVars, exportTheme, getSaveState, getTheme, isHex, parseFonts,
  parseThemeFile, patchCustom, resetCustom, resetTheme, setMode, setSkin, setTheme, subscribeTheme, type Custom, type LogoId, type Mode, type Palette, type Radius, type Size, type Skin,
} from "@/lib/theme";

const LABELS: Record<keyof Palette, [string, string]> = {
  bg: ["Page background", "Behind everything"], surface: ["Cards and panels", "Cards, dialogs, the sidebar's selected row"],
  text: ["Text", "Main text colour; the softer greys are worked out from it"], border: ["Borders", "Lines around cards and inputs"],
  accent: ["Accent", "Buttons, links, the selected tab, focus rings"],
};
const RATIO_TAIL = "\u00a0:\u00a01";               // "4.5 : 1" never breaks across lines
const STATUS_LABELS = { ok: "Success", warn: "Warning", bad: "Error" } as const;
const FONT_SUGGESTIONS = ["Segoe UI", "Inter", "Roboto", "Arial", "Helvetica Neue", "Verdana", "Calibri", "Georgia", "Cambria", "Palatino Linotype", "Times New Roman",
  "Iowan Old Style", "Cascadia Code", "Consolas", "JetBrains Mono", "Fira Code", "Courier New", "system-ui", "serif", "sans-serif", "monospace"];
const SKIN_INFO: Record<Skin, { label: string; blurb: string }> = {
  claude: { label: PRESETS.claude.label, blurb: PRESETS.claude.blurb }, openai: { label: PRESETS.openai.label, blurb: PRESETS.openai.blurb },
  custom: { label: "Custom", blurb: "Pick your own colours and fonts, with a readability check." },
};

function useTheme() {
  const t = useSyncExternalStore(subscribeTheme, getTheme, getTheme);
  const s = useSyncExternalStore(subscribeTheme, () => getSaveState().state, () => "idle");
  return { t, save: s, saveError: getSaveState().error };
}

/** A group of radio buttons the way keyboards expect: one tab stop, arrow keys (and Home/End) move and choose. */
function Radios<T extends string>({ label, labelledBy, value, onChange, className, options }: {
  label?: string; labelledBy?: string; value: T; onChange: (v: T) => void; className?: string;
  options: { value: T; node: ReactNode; className?: string; attrs?: Record<string, string> }[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: React.KeyboardEvent) => {
    if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const i = options.findIndex((o) => o.value === value), last = options.length - 1;
    const n = e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % options.length : (i + last) % options.length;
    onChange(options[n].value);
    requestAnimationFrame(() => ref.current?.querySelectorAll<HTMLElement>('[role="radio"]')[n]?.focus());
  };
  return (
    <div ref={ref} role="radiogroup" aria-label={label} aria-labelledby={labelledBy} className={className} onKeyDown={onKey}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1}
          className={o.className ? `${o.className} ${o.value === value ? "on" : ""}` : o.value === value ? "on" : undefined} onClick={() => onChange(o.value)} {...o.attrs}>{o.node}</button>
      ))}
    </div>
  );
}

/** One colour: a picker and a hex box that agree, with a plain message while the hex is not complete. */
function ColorRow({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => { setText(value); }, [value]);
  const bad = !isHex(text);
  return (
    <div className="th-color">
      <input type="color" value={isHex(value) ? value : "#000000"} aria-label={`${label}: pick a colour`} onChange={(e) => onChange(e.target.value.toLowerCase())} />
      <label className="th-hexlabel">{label}<span className="small mut">{hint}</span>
        <input type="text" className="th-hex" value={text} spellCheck={false} maxLength={7} aria-invalid={bad} aria-label={`${label}: hex colour`}
          onChange={(e) => { const v = e.target.value.trim(); setText(v); if (isHex(v)) onChange(v.toLowerCase()); }}
          onBlur={() => { if (bad) setText(value); }} />
      </label>
      {bad && <span className="small err" role="alert">Type a colour like #1a2b3c</span>}
    </div>
  );
}

function FontField({ id, label, value, generic, onChange }: { id: string; label: string; value: string; generic: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => { setText(value); }, [value]);
  const p = parseFonts(text);
  return (
    <label>{label}
      <input type="text" list="th-fonts" value={text} spellCheck={false} aria-invalid={!p.ok} aria-label={label} data-font={id}
        onChange={(e) => { setText(e.target.value); const q = parseFonts(e.target.value); if (q.ok) onChange(q.names.join(", ")); }}
        onBlur={() => { if (!p.ok) setText(value); }} />
      {!p.ok ? <span className="small err" role="alert">{p.error}</span>
        : <span className="small mut">Fonts installed on this PC, in order. If none is found, the {generic} font is used.</span>}
    </label>
  );
}

/** A small sample of the app drawn with the custom look of the mode being edited (so the dark colours can be tuned while the app is light). */
function Preview({ custom, mode }: { custom: Custom; mode: "light" | "dark" }) {
  const v = deriveVars(custom, mode);
  const style: Record<string, string> = {};
  for (const [k, val] of Object.entries(v)) { if (k === "scheme") style.colorScheme = val; else style["--" + k] = val; }
  return (
    <div className="th-preview" style={style as React.CSSProperties} data-testid="theme-preview" data-allow-light aria-label={`Preview of the ${mode} custom look`} role="group">
      <div className="th-pv-title">Quarterly report</div>
      <div className="th-pv-row">
        <div className="bubble th-pv-bubble">Summarise this quarter in three lines.</div>
      </div>
      <p className="th-pv-text">Revenue grew in every region. <a href="#preview" onClick={(e) => e.preventDefault()}>See the details</a> or <span className="mut">read the notes</span>.</p>
      <div className="row" style={{ gap: 8 }}>
        <button className="pri" type="button" tabIndex={-1}>Run agent</button>
        <button type="button" tabIndex={-1}>Cancel</button>
        <input type="text" readOnly tabIndex={-1} value="Search agents" aria-label="Sample input" style={{ maxWidth: 160 }} />
        <span className="pill ok">Done</span><span className="pill warn">Slow</span><span className="pill bad">Failed</span>
      </div>
      <div className="th-pv-bars" aria-hidden>{[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <i key={i} style={{ height: 14 + ((i * 7) % 5) * 9, background: `var(--viz-${i})` }} />)}</div>
      <table><thead><tr><th>Agent</th><th>Runs</th></tr></thead><tbody><tr><td>Engineer</td><td>42</td></tr><tr><td>Researcher</td><td>17</td></tr></tbody></table>
      <pre className="th-pv-code">{"def total(items):\n    return sum(items)"}</pre>
    </div>
  );
}

export default function ThemeSettings() {
  const { t, save, saveError } = useTheme();
  const [editing, setEditing] = useState<"light" | "dark">("light");
  const [importText, setImportText] = useState("");
  const [importErr, setImportErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const c = t.custom;
  const rows = contrastReport(c, editing);
  const failing = rows.filter((r) => !r.pass);

  const setColor = (k: keyof Palette, v: string) => patchCustom({ [editing]: { ...c[editing], [k]: v } } as Partial<Custom>);
  const startFrom = (k: "claude" | "openai") => { patchCustom({ light: { ...PRESETS[k].light }, dark: { ...PRESETS[k].dark } }); toast(`Colours copied from ${PRESETS[k].label}`); };
  const useStatus = (on: boolean) => { const d = deriveVars(c, editing); patchCustom({ status: on ? { ok: d.ok, warn: d.warn, bad: d.bad } : null }); };

  function download() {
    const blob = new Blob([exportTheme(c)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "agent-studio-theme.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function doImport(text: string) {
    const r = parseThemeFile(text);
    if (!r.ok) { setImportErr(r.error); return; }
    setImportErr(""); setImportText("");
    setTheme({ ...getTheme(), skin: "custom", custom: r.value });
    toast("Theme imported");
  }

  return (
    <div data-testid="theme-settings">
      <div className="card">
        <div className="card-head"><b>Look</b><InfoTip id="appearance" /><span className="grow" /><span className="small mut" role="status" aria-live="polite" data-testid="theme-save">
          {save === "saving" ? "Saving…" : save === "saved" ? "Saved. It will be there next time." : save === "error" ? "" : "Changes show at once and are remembered."}</span></div>
        {save === "error" && <div className="small err" role="alert">The look is applied here, but it could not be saved on this PC: {saveError}</div>}
        <Radios<Skin> label="Look" className="th-skins" value={t.skin} onChange={setSkin}
          options={(["claude", "openai", "custom"] as Skin[]).map((k) => {
            const p = k === "custom" ? { light: c.light, dark: c.dark } : PRESETS[k];
            const pal = p[effectiveMode(t.mode)];          // the swatch shows the look in the light or dark the app is in now
            return { value: k, className: "th-skin", attrs: { "data-skin-option": k }, node: (<>
              <span className="th-swatch" aria-hidden style={{ background: pal.bg, borderColor: pal.border }}>
                <i style={{ background: pal.surface, borderColor: pal.border }} /><b style={{ background: pal.accent }} /><u style={{ background: pal.text }} />
              </span>
              <span className="th-skin-name">{SKIN_INFO[k].label}</span>
              <span className="small mut">{SKIN_INFO[k].blurb}</span></>) };
          })} />
        <div className="row" style={{ marginTop: 14, gap: 12 }}>
          <span className="small mut" id="th-mode-label">Light or dark</span>
          <Radios<Mode> labelledBy="th-mode-label" className="seg" value={t.mode} onChange={setMode}
            options={MODES.map((m) => ({ value: m, node: m === "system" ? "Follow my computer" : m === "light" ? "Light" : "Dark" }))} />
          <span className="grow" />
          <button type="button" onClick={() => { resetTheme(); toast("Appearance reset to the default look"); }}>Reset appearance</button>
        </div>
      </div>

      {t.skin === "custom" && (<>
        <div className="card" data-testid="theme-custom">
          <div className="card-head"><b>Colours</b>
            <Radios<"light" | "dark"> label="Which colours to edit" className="seg" value={editing} onChange={setEditing}
              options={[{ value: "light", node: "Light colours" }, { value: "dark", node: "Dark colours" }]} />
            <span className="grow" />
            <button type="button" className="small" onClick={() => startFrom("claude")}>Start from Claude</button>
            <button type="button" className="small" onClick={() => startFrom("openai")}>Start from OpenAI</button>
          </div>
          <div className="card-desc">Five colours are enough: the hover, soft and muted shades are worked out from them and kept readable. You are editing the {editing} colours; the {editing === "light" ? "dark" : "light"} ones are separate.</div>
          <div className="th-colors">
            {COLOR_FIELDS.map((k) => <ColorRow key={editing + k} label={LABELS[k][0]} hint={LABELS[k][1]} value={c[editing][k]} onChange={(v) => setColor(k, v)} />)}
          </div>
          <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={!!c.status} onChange={(e) => useStatus(e.target.checked)} /> Use my own success, warning and error colours</label>
          {c.status && <div className="th-colors" style={{ marginTop: 6 }}>
            {STATUS_FIELDS.map((k) => <ColorRow key={"s" + k} label={STATUS_LABELS[k]} hint="Used for badges and messages (text is adjusted to stay readable)" value={c.status![k]}
              onChange={(v) => patchCustom({ status: { ...c.status!, [k]: v } })} />)}
          </div>}
        </div>

        <div className="card" data-testid="theme-logo">
          <div className="card-head"><b>Logo</b></div>
          <div className="card-desc">The mark in the corner of the sidebar. It is kept in your theme file as <code>logo</code>.</div>
          <Radios<LogoId> label="Logo" className="th-logos" value={c.logo} onChange={(k) => patchCustom({ logo: k })}
            options={LOGOS.map((k) => ({ value: k, className: "th-logo", attrs: { "data-logo-option": k, title: LOGO_LABELS[k] },
              node: (<><span className="brand-mark" aria-hidden><LogoMark id={k} size={18} /></span><span className="small">{LOGO_LABELS[k]}</span></>) }))} />
        </div>

        <div className="card" data-testid="theme-contrast">
          <div className="card-head"><b>Readability</b><span className={`pill ${failing.length ? "warn" : "ok"}`}>{failing.length ? `${failing.length} below the guideline` : "All checks pass"}</span></div>
          <div className="card-desc">Contrast of the {editing} colours, measured the way the web accessibility guidelines (WCAG AA) do: 4.5 to 1 for text, 3 to 1 for large text and controls. This only warns; it never stops you.</div>
          <table className="th-contrast"><thead><tr><th>Pair</th><th>Sample</th><th>Ratio</th><th>Needs</th><th>Result</th></tr></thead><tbody>
            {rows.map((r) => (
              <tr key={r.id}><td>{r.label}</td>
                <td><span className="th-sample" style={{ background: r.bg, color: r.fg, borderColor: "var(--line)" }} aria-hidden>Aa</span></td>
                <td><b>{r.ratio.toFixed(2)}</b>{RATIO_TAIL}</td><td>{r.need}{RATIO_TAIL}</td>
                <td>{r.pass ? <span className="pill ok">Passes</span> : <span className="pill warn">Below {r.need}{RATIO_TAIL}</span>}</td></tr>
            ))}
          </tbody></table>
          {failing.length > 0 && <div className="small" role="note" style={{ marginTop: 8 }}>Hard-to-read pairs: {failing.map((r) => r.label.toLowerCase()).join("; ")}. Try a darker text or a bolder accent.</div>}
        </div>

        <div className="card" data-testid="theme-fonts">
          <div className="card-head"><b>Fonts and shape</b></div>
          <div className="card-desc">Fonts must already be installed on this PC: nothing is downloaded, so it also works offline. Type one name or several, separated by commas.</div>
          <div className="grid">
            <FontField id="ui_font" label="Interface font" generic="sans-serif" value={c.ui_font} onChange={(v) => patchCustom({ ui_font: v })} />
            <FontField id="heading_font" label="Titles font" generic="serif" value={c.heading_font} onChange={(v) => patchCustom({ heading_font: v })} />
            <FontField id="code_font" label="Code font" generic="monospace" value={c.code_font} onChange={(v) => patchCustom({ code_font: v })} />
          </div>
          <datalist id="th-fonts">{FONT_SUGGESTIONS.map((f) => <option key={f} value={f} />)}</datalist>
          <div className="row" style={{ marginTop: 14, gap: 22 }}>
            <div className="row"><span className="small mut" id="th-size-label">Text size</span>
              <Radios<Size> labelledBy="th-size-label" className="seg" value={c.size} onChange={(k) => patchCustom({ size: k })}
                options={[{ value: "s", node: "Small" }, { value: "m", node: "Medium" }, { value: "l", node: "Large" }]} /></div>
            <div className="row"><span className="small mut" id="th-radius-label">Corners</span>
              <Radios<Radius> labelledBy="th-radius-label" className="seg" value={c.radius} onChange={(k) => patchCustom({ radius: k })}
                options={[{ value: "sharp", node: "Sharp" }, { value: "default", node: "Default" }, { value: "round", node: "Round" }]} /></div>
          </div>
        </div>

        <div className="card">
          <div className="card-head"><b>Preview</b><span className="small mut">The {editing} custom look, whatever the app is showing now.</span></div>
          <Preview custom={c} mode={editing} />
        </div>

        <div className="card" data-testid="theme-share">
          <div className="card-head"><b>Share or back up your theme</b></div>
          <div className="card-desc">A theme file holds only colours, font names, size and corners. Importing one never runs anything and is checked field by field.</div>
          <div className="row">
            <button type="button" onClick={download}>Export theme file</button>
            <button type="button" onClick={() => fileRef.current?.click()}>Import from file…</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Theme file"
              onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) doImport(await f.text()); }} />
            <button type="button" onClick={() => { resetCustom(); toast("Custom colours and fonts reset"); }}>Reset custom to defaults</button>
          </div>
          <label style={{ marginTop: 10 }}>Or paste a theme file
            <textarea rows={4} value={importText} spellCheck={false} aria-label="Paste a theme file" onChange={(e) => { setImportText(e.target.value); setImportErr(""); }} placeholder='{"format": "agent-studio-theme", ...}' />
          </label>
          <div className="row" style={{ marginTop: 6 }}><button type="button" disabled={!importText.trim()} onClick={() => doImport(importText)}>Import pasted theme</button>
            {importErr && <span className="small err" role="alert">{importErr}</span>}</div>
        </div>
      </>)}
      {t.skin !== "custom" && <div className="small mut" role="note" style={{ margin: "0 2px" }}>Pick Custom to choose your own colours and fonts. Your custom choices are kept while you try the other looks.</div>}
    </div>
  );
}

