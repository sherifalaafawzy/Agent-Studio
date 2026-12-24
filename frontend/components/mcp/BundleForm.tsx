"use client";
import { useEffect, useRef, useState } from "react";
import { API_BASE, ApiError, api } from "@/lib/api";
import { toast } from "@/components/Nav";
import FolderPicker from "@/components/FolderPicker";
import { IShield } from "@/components/Icons";
import type { BundleOption, Mcp } from "./shared";

/** What the backend says about an uploaded .mcpb file that is unpacked but not installed. */
export type Staged = {
  token: string; id: string; replaces: { id: string; version: string } | null; label: string; name: string; version: string; description: string;
  author: string; license: string; homepage: string; privacy: string[]; type: string; command: string; env_names: string[]; runtimes: Record<string, string>;
  tools: { name: string; description: string }[]; needs: string | null; signed: boolean; sha256: string; files: number; bytes: number; links_skipped: number; options: BundleOption[];
};

const mb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Multipart upload: api() forces a JSON content type, which would break the boundary. */
async function stage(file: File, signal: AbortSignal): Promise<Staged> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  const res = await fetch(`${API_BASE}/api/mcp/bundles`, { method: "POST", body: fd, signal });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.detail ?? body);
  return body as Staged;
}

/** One input per setting the bundle's manifest asks for. Sensitive values that are stored are never shown, only that they are set. */
export function BundleOptions({ options, values, onChange }: { options: BundleOption[]; values: Record<string, string>; onChange: (key: string, v: string) => void }) {
  return (
    <div className="mcp-choose">
      {options.map((o) => {
        const v = values[o.key] ?? o.value;
        const name = `${o.title}${o.required ? " (required)" : ""}`;
        const hint = o.sensitive && o.set ? "stored; type to replace" : o.sensitive && o.default ? "a default is set" : o.default.split("\n").join(", ");
        const lines = o.multiple ? " One per line." : "";
        if (o.type === "boolean") return (
          <div key={o.key}><label style={{ flexDirection: "row", alignItems: "center", gap: 8, color: "var(--fg2)" }}>
            <input type="checkbox" checked={(v || o.default) === "true"} onChange={(e) => onChange(o.key, String(e.target.checked))} />{o.title}</label>
            {o.description && <div className="small mut">{o.description}</div>}</div>);
        return (
          <div key={o.key}>
            <label>{name}
              {o.multiple ? <textarea rows={3} value={v} placeholder={hint} onChange={(e) => onChange(o.key, e.target.value)} />
                : o.type === "directory" ? <FolderPicker value={v} placeholder={hint} onChange={(p) => onChange(o.key, p)} />
                : <input type={o.sensitive ? "password" : o.type === "number" ? "number" : "text"} step="any" min={o.min ?? undefined} max={o.max ?? undefined} autoComplete="off"
                    value={v} placeholder={hint || (o.type === "file" ? "full path" : "")} onChange={(e) => onChange(o.key, e.target.value)} />}
            </label>
            {(o.description || lines) && <div className="small mut">{o.description}{lines}</div>}
          </div>);
      })}
    </div>
  );
}

/** Add flow: choose an .mcpb file, read what it is and what it runs, fill in its settings, install. */
export default function BundleForm({ onBack, onDone }: { onBack: () => void; onDone: (a: { id: string; label: string }) => void }) {
  const [b, setB] = useState<Staged | null>(null);
  const [id, setId] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const pending = useRef<string | null>(null);        // unpacked but not installed: thrown away when the user leaves
  const upload = useRef<AbortController | null>(null);
  const drop = () => { if (pending.current) api(`/api/mcp/bundles/${pending.current}`, { method: "DELETE" }).catch(() => {}); pending.current = null; };
  useEffect(() => () => { upload.current?.abort(); drop(); }, []);

  async function pick(file?: File) {
    if (!file || busy) return;
    drop(); setB(null); setErr(""); setValues({}); setBusy("Reading the bundle…");
    const ctl = new AbortController();
    upload.current = ctl;
    try {
      const r = await stage(file, ctl.signal);
      pending.current = r.token;
      if (ctl.signal.aborted) { drop(); return; }
      setB(r); setId(r.id);
    } catch (e) { if (!ctl.signal.aborted) setErr((e as Error).message); }
    setBusy("");
  }
  async function install() {
    if (!b) return;
    setBusy("Installing…"); setErr("");
    try {
      const m = await api<Mcp>(`/api/mcp/bundles/${b.token}/install`, { method: "POST", body: JSON.stringify({ id, values }) });
      pending.current = null;
      toast(b.replaces ? `${m.label} updated to ${b.version}` : `Added ${m.label}`); onDone({ id: m.id, label: m.label });
    } catch (e) { setErr((e as Error).message); setBusy(""); }
  }
  const missing = (b?.options ?? []).filter((o) => o.required && o.type !== "boolean" && !o.set && !o.default && !values[o.key]?.trim());

  return (
    <div>
      <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}>MCP bundle (.mcpb or .dxt): choose it or drop it here
        <input type="file" accept=".mcpb,.dxt" disabled={!!busy} onChange={(e) => { pick(e.target.files?.[0]); }} /></label>
      {b && <>
        <div className="row" style={{ marginTop: 14 }}><b>{b.label}</b><span className="small mut">{b.version}{b.author && ` · ${b.author}`}</span></div>
        <p className="small" style={{ margin: "4px 0 10px" }}>{b.description}</p>
        {b.replaces && <p className="small mut">Replaces version {b.replaces.version} of this server. Its settings and the agents that use it stay.</p>}
        <div className="section-note"><IShield size={16} /><span>This runs on your PC as you, with access to your files and the internet. The author name comes from the file and is not checked{b.signed ? ", and neither is its signature" : ""}. Install it only if you trust where you got it.</span></div>
        <div className="kv mcp-kv">
          <span>Runs</span><span><code style={{ wordBreak: "break-all" }}>{b.command}</code></span>
          {b.env_names.length > 0 && <><span>Sets</span><span>{b.env_names.join(", ")}</span></>}
          {Object.keys(b.runtimes).length > 0 && <><span>Made for</span><span>{Object.entries(b.runtimes).map(([k, v]) => `${k === "node" ? "Node.js" : "Python"} ${v}`).join(", ")}</span></>}
          <span>Size</span><span>{mb(b.bytes)}, {b.files} {b.files === 1 ? "file" : "files"}</span>
          {b.license && <><span>Licence</span><span>{b.license}</span></>}
          {b.homepage && <><span>Website</span><span><a href={b.homepage} target="_blank" rel="noreferrer">{b.homepage}</a></span></>}
          {b.privacy.length > 0 && <><span>Privacy policy</span><span>{b.privacy.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer">{u} </a>)}</span></>}
        </div>
        {b.needs && <p className="small err">It needs {b.needs}, which is not installed on this PC. You can install the bundle now, but it will not start until {b.needs} is there.</p>}
        {b.links_skipped > 0 && <p className="small err">{b.links_skipped} symbolic {b.links_skipped === 1 ? "link was" : "links were"} left out for safety. If the server does not start, this may be why.</p>}
        {b.tools.length > 0 && <details className="mcp-more" style={{ margin: "10px 0" }}><summary>{b.tools.length} {b.tools.length === 1 ? "tool" : "tools"} listed by the author</summary>
          <ul className="small">{b.tools.map((t) => <li key={t.name}><code>{t.name}</code> {t.description}</li>)}</ul></details>}
        {!b.replaces && <label style={{ margin: "12px 0" }}>Id<input value={id} onChange={(e) => setId(e.target.value)} /></label>}
        <BundleOptions options={b.options} values={values} onChange={(k, v) => setValues((s) => ({ ...s, [k]: v }))} />
      </>}
      {busy && <p className="small mut" role="status">{busy}</p>}
      {err && <div className="err small" role="alert" style={{ marginTop: 8 }}>{err}</div>}
      {b && missing.length > 0 && <p className="small mut">Still needed: {missing.map((o) => o.title).join(", ")}</p>}
      <div className="row" style={{ marginTop: 16, justifyContent: "flex-end" }}><button className="ghost" onClick={onBack}>Back</button>
        <button className="acc" disabled={!b || !id || !!busy || missing.length > 0} onClick={install}>{b?.replaces ? "Update server" : "Install server"}</button></div>
    </div>
  );
}

/** Settings tab of a server that came from a bundle. */
export function BundleSettings({ m, onSave }: { m: Mcp; onSave: (env: Record<string, string>) => Promise<void> }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const b = m.bundle!;
  if (!b.options.length) return null;
  const secrets = b.options.filter((o) => o.sensitive && o.set);
  return (
    <section className="mcp-sec">
      <h4>Settings</h4>
      <p className="small mut">Stored on this PC. A saved secret is never shown again. An empty field uses the bundle&apos;s default.</p>
      <BundleOptions options={b.options} values={values} onChange={(k, v) => setValues((s) => ({ ...s, [k]: v }))} />
      <div className="row"><button className="acc" disabled={!Object.keys(values).length} onClick={async () => { await onSave(values); setValues({}); }}>Save settings</button>
        {secrets.map((o) => <button key={o.key} className="ghost small" onClick={() => onSave({ [o.key]: "" })}>Forget {o.title}</button>)}</div>
    </section>
  );
}
