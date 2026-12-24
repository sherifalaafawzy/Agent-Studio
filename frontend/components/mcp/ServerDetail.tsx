"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { toast } from "@/components/Nav";
import { IKey, IPlay, IShield, ITrash } from "@/components/Icons";
import InfoTip from "@/components/InfoTip";
import { CatalogForm, MODE_LABEL, type CatalogServer } from "@/components/CatalogMcp";
import BrowserPanel from "./BrowserPanel";
import DecisionModelPanel from "./DecisionModelPanel";
import TimeSeriesPanel from "@/components/TimeSeriesPanel";
import TrainerPanel from "@/components/TrainerPanel";
import CloudAccounts from "@/components/CloudAccounts";
import BrandIcon from "@/components/BrandIcon";
import { BundleSettings } from "./BundleForm";
import CopyButton from "./CopyButton";
import ToolList, { type ToolInfo } from "./ToolList";
import { access, ago, leavesPc, type Issue, type Row, type Test } from "./shared";

type Tab = "overview" | "settings" | "tools" | "health";
const TABS: [Tab, string][] = [["overview", "Overview"], ["settings", "Settings"], ["tools", "Tools"], ["health", "Health & logs"]];

type Props = { row: Row; issues: Issue[]; onChange: () => void; onBack: () => void; onAdd: (id: string) => void; headRef: React.Ref<HTMLHeadingElement> };

/** The right column: one server, in four tabs. Rows that are not installed yet only get an overview and an Add button. */
export default function ServerDetail({ row, issues, onChange, onBack, onAdd, headRef }: Props) {
  const { m, c } = row;
  const [tab, setTab] = useState<Tab>("overview");
  const [env, setEnv] = useState<Record<string, string>>({});
  const [test, setTest] = useState<Test | null>(null);
  const [testing, setTesting] = useState(false);

  const put = async (patch: any, msg: string) => {
    try { await api(`/api/mcp/${row.id}`, { method: "PUT", body: JSON.stringify(patch) }); setEnv({}); toast(msg); onChange(); }
    catch (e) { toast((e as Error).message, "err"); }
  };
  const runTest = async () => {
    setTesting(true); setTest(null);
    try { const r = await api<Test>(`/api/mcp/${row.id}/test`, { method: "POST" }); setTest(r); toast(r.ok ? `${row.label}: ${r.tools?.length} tools available` : `${row.label} failed to start`, r.ok ? "ok" : "err"); onChange(); }
    catch (e) { setTest({ ok: false, error: (e as Error).message }); }
    setTesting(false);
  };
  async function writes(s: CatalogServer, allow: boolean) {
    if (allow && !window.confirm(`Allow ${s.label} to change things?\n\n${s.writes}`)) return;
    try { await api(`/api/catalog/mcp/${s.id}/mode`, { method: "PUT", body: JSON.stringify({ allow_writes: allow }) }); toast(allow ? "Writes allowed" : "Back to read-only"); onChange(); }
    catch (e) { toast((e as Error).message, "err"); }
  }
  async function remove() {
    if (!m || !confirm(`Delete MCP server “${m.label}”?`)) return;
    try { await api(`/api/mcp/${m.id}`, { method: "DELETE" }); toast(`${m.label} deleted`); onChange(); }
    catch (e) { toast((e as Error).message, "err"); }
  }

  const where = m ? (m.transport === "http" ? m.url ?? "" : [m.command, ...(m.args ?? [])].filter(Boolean).join(" ")) : "";
  const whereWhat = m?.transport === "http" ? "address" : "command";
  const tools: ToolInfo[] | undefined = test?.ok ? (test.tools ?? []) : m?.last_test?.ok ? (m.last_test.names ?? []).map((n) => ({ name: n, description: "" })) : undefined;
  const lt = m?.last_test ?? null;
  const acc = access(c);

  // one line under the name: what the last test found
  const lastLine = !m ? null
    : test ? (test.ok ? <span className="small mut">{test.tools?.length ?? 0} tools · tested just now</span> : <span className="small mcp-badtext">Test failed just now</span>)
    : lt?.ok ? <span className="small mut">{lt.tools} tools · tested {ago(lt.ts)}</span>
    : lt ? <span className="small mcp-badtext">Last test failed · {ago(lt.ts)}</span>
    : <span className="small mut">Not tested yet</span>;

  const head = (
    <div className="mcp-dhead">
      <div className="mcp-backrow"><button className="ghost small mcp-back" onClick={onBack}>← All servers</button><span className="mcp-back-name" aria-hidden="true">{row.label}</span></div>
      <div className="mcp-dtitle">
        <BrandIcon id={row.id} label={row.label} size={48} />
        <div className="grow" style={{ minWidth: 0 }}>
          <h3 ref={headRef} tabIndex={-1} title={row.label}>{row.label}</h3>
          <div className="mcp-row-badges">
            {m ? <span className={`pill ${row.tone}`}>{row.statusText}</span> : <span className="pill">not added</span>}
            {m?.default_on && <span className="pill" title="Attached to every agent">default</span>}
            {c && acc === "read" && <span className="pill ok">read-only</span>}
            {c && acc === "write" && <span className="pill warn">can write</span>}
            {leavesPc(m, c) && <span className="pill">data leaves PC</span>}
            {m && !m.builtin && !c && <span className="pill">{m.status === "pending_approval" ? "agent-proposed" : "added by you"}</span>}
            {m?.builtin && <span className="pill">built-in</span>}
          </div>
          {lastLine && <div className="mcp-dmeta">{lastLine}</div>}
        </div>
        {m
          ? <label className="switch" title={m.enabled ? "Turn off" : m.status === "pending_approval" ? "Approve & turn on" : "Turn on"}>
            <input type="checkbox" aria-label={`${m.label} on or off`} checked={m.enabled} onChange={(e) => put({ enabled: e.target.checked }, `${m.label} ${e.target.checked ? "on" : "off"}`)} /><i /></label>
          : <button className="acc" onClick={() => onAdd(row.id)}>Add this server</button>}
      </div>
    </div>
  );

  const catalogInfo = c && (
    <div className="kv mcp-kv">
      <span>Publisher</span><span>{c.publisher}{c.official ? " · official" : " · community"}</span>
      <span>Access</span><span><span className={`pill ${MODE_LABEL[c.read_only].tone}`}>{MODE_LABEL[c.read_only].text}</span></span>
      <span>What it can change</span><span>{c.writes}</span>
      <span>Where your data goes</span><span>{c.data_leaves}</span>
      <span>Licence</span><span>{c.license}</span>
      {c.setup && <><span>Before you start</span><span>{c.setup}</span></>}
      <span>Documentation</span><span><a href={c.docs} target="_blank" rel="noreferrer">{c.docs}</a></span>
    </div>
  );

  if (!m) {
    return (
      <div className="mcp-detail-in">
        <div className="mcp-sticky">{head}</div>
        <div className="mcp-dbody">
          <p style={{ marginTop: 0 }}>{row.description}</p>
          {catalogInfo}
          <p className="small mut">Nothing runs until you add it. You will see what it can change and where data goes before anything is saved. <InfoTip id="catalog-readonly" /></p>
        </div>
      </div>
    );
  }

  // Health: one block that says where things stand, then the issues the harness raised
  const healthTone = test ? (test.ok ? "ok" : "bad") : lt ? (lt.ok ? "ok" : "bad") : "";
  const errText = test && !test.ok ? test.error ?? "" : lt && !lt.ok ? lt.error ?? "" : "";

  return (
    <div className="mcp-detail-in">
      <div className="mcp-sticky">
        {head}
        <div className="mcp-tabs" role="tablist" aria-label={`${row.label} sections`}>
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" id={`mcp-tab-${id}`} aria-selected={tab === id} aria-controls="mcp-tabpanel" className={`tab ${tab === id ? "on" : ""}`} onClick={() => setTab(id)}>
              {label}{id === "health" && issues.length > 0 && <span className="pill bad">{issues.length}</span>}</button>))}
        </div>
      </div>
      <div className="mcp-dbody" role="tabpanel" id="mcp-tabpanel" aria-labelledby={`mcp-tab-${tab}`}>
        {tab === "overview" && <>
          <p style={{ marginTop: 0 }}>{m.description || "No description."}</p>
          {m.status === "pending_approval" && <div className="section-note"><IShield size={16} /><span>An agent proposed this server. Check how it runs on the Settings tab before switching it on — it runs on your machine.</span></div>}
          <div className="kv mcp-kv">
            <span>Runs</span><span>{m.transport === "http" ? "On a remote server (HTTP)" : "On this PC, as a local command"}</span>
            {where && <><span>{m.transport === "http" ? "Address" : "Command"}</span><span className="mcp-cmd"><code title={where}>{where}</code><CopyButton text={where} what={whereWhat} /></span></>}
            {m.bundle && <><span>Bundle</span><span>{m.bundle.name} {m.bundle.version}{m.bundle.author && ` · ${m.bundle.author}`}. To update it, press Add server and choose the newer file.</span></>}
            <span>Used by</span><span>{m.used_by.length ? m.used_by.map((a) => <a key={a.id} href="/agents/" className="pill">{a.name}</a>) : "No agent yet — give it to one in Agent Studio."}</span>
          </div>
          {catalogInfo}
        </>}

        {tab === "settings" && <>
          {m.bundle && <BundleSettings m={m} onSave={(env) => put({ env }, `${m.label}: settings saved`)} />}
          {!m.bundle && m.requires_env.length > 0 && <section className="mcp-sec">
            <h4>Credentials</h4>
            <p className="small mut">Stored on this PC. A saved value is never shown again.</p>
            <div className="mcp-creds">
              {m.requires_env.map((k) => (
                <div className="mcp-cred" key={k}>
                  <span className="mcp-cred-name"><IKey size={13} />{k}{m.env_set[k] && !env[k] ? <span className="pill ok">stored</span> : null}</span>
                  <input type="password" autoComplete="off" aria-label={`${k} value`} placeholder={m.env_set[k] ? "replace…" : "paste value"} value={env[k] ?? ""} onChange={(e) => setEnv({ ...env, [k]: e.target.value })} />
                  <button disabled={!env[k]} onClick={() => put({ env: { [k]: env[k] }, enabled: true }, `${m.label}: ${k} saved`)}>Save</button>
                </div>))}
            </div>
          </section>}

          {c && c.installed && <section className="mcp-sec">
            <h4>Catalog settings</h4>
            <div className="row" style={{ flexWrap: "wrap" }}>
              {c.read_only === "enforced" && <button className={c.allow_writes ? "ghost" : ""} onClick={() => writes(c, !c.allow_writes)}>{c.allow_writes ? "Make read-only" : "Allow writes…"}</button>}
            </div>
            <details className="mcp-more"><summary>Change this server&apos;s saved settings</summary><CatalogForm key={c.id} s={c} onDone={onChange} /></details>
          </section>}

          {row.id === "playwright" && <BrowserPanel onChange={onChange} />}
          {row.id === "d1" && <DecisionModelPanel onChange={onChange} />}
          {row.id === "timeseries" && <TimeSeriesPanel onChange={onChange} />}
          {row.id === "trainer" && <TrainerPanel />}
          {row.id === "cloudml" && <CloudAccounts />}

          {!m.requires_env.length && !m.bundle?.options.length && !(c && c.installed) && !["playwright", "d1", "timeseries", "trainer", "cloudml"].includes(row.id) &&
            <p className="small mut" style={{ marginTop: 0 }}>This server needs no credentials or settings. Switch it on at the top right.</p>}

          <details className="mcp-more mcp-adv"><summary>Advanced</summary>
            <div className="small mut" style={{ margin: "6px 0 2px" }}>How it runs</div>
            <div className="mcp-cmd"><code className="small" title={where}>{m.transport === "http" ? "HTTP" : "local"} · {where}</code><CopyButton text={where} what={whereWhat} /></div>
          </details>

          {!m.builtin && <section className="mcp-sec mcp-danger">
            <h4>Remove</h4>
            <p className="small mut">Takes this server out of Agent Studio. You can add it again later.</p>
            <div><button className="ghost small danger" title="Delete" onClick={remove}><ITrash size={14} />Delete server</button></div>
          </section>}
        </>}

        {tab === "tools" && <>
          <div className="mcp-toolbar">
            <button className="ghost small" disabled={!m.ready || testing} onClick={runTest} title={m.ready ? "Start it, list its tools, stop it" : "Turn it on (and add credentials) first"}><IPlay size={13} />{testing ? "Starting…" : "List tools"}</button>
            <span className="small mut">{tools ? `${tools.length} ${tools.length === 1 ? "tool" : "tools"}` : "Starts the server briefly to ask what it offers."}</span>
          </div>
          {testing && <div className="mcp-loading" role="status" aria-live="polite"><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /><span className="small mut">Starting the server… the first run may download it.</span></div>}
          {!testing && tools?.length ? <>
            {tools.every((t) => !t.description) && <p className="small mut" style={{ margin: 0 }}>These names come from the last test. Press List tools to read what each one does.</p>}
            <ToolList tools={tools} />
          </>
            : !testing && <><div className="empty small">No tools listed yet.</div>
              {!m.ready && <p className="small mut" style={{ margin: 0 }}>Turn the server on (and add its credentials) first, then list its tools.</p>}</>}
        </>}

        {tab === "health" && <>
          <div className={`mcp-health ${healthTone}`} role="status" aria-live="polite">
            <span className="mcp-health-ico" aria-hidden>{healthTone === "ok" ? "✓" : healthTone === "bad" ? "!" : "–"}</span>
            <div className="mcp-health-main">
              {testing && <p className="mcp-health-title">Starting the server… the first run may download it.</p>}
              {!testing && test?.ok && <p className="mcp-health-title">Works: {test.tools?.length} tools.</p>}
              {!testing && test && !test.ok && <p className="mcp-health-title">Could not start it.</p>}
              {!testing && !test && lt?.ok && <p className="mcp-health-title">Last test passed: {lt.tools} tools · tested {ago(lt.ts)}</p>}
              {!testing && !test && lt && !lt.ok && <p className="mcp-health-title">Failed the last test · {ago(lt.ts)}</p>}
              {!testing && !test && !lt && <p className="mcp-health-title">Not tested yet.</p>}
              {!testing && !test && !lt && <p className="small mut">Test starts it, lists its tools and stops it again.</p>}
            </div>
            <button className="ghost small" disabled={!m.ready || testing} onClick={runTest} title={m.ready ? "Start it, list its tools, stop it" : "Turn it on (and add credentials) first"}>
              <IPlay size={13} />{testing ? "Starting… (first run downloads it)" : "Test"}</button>
          </div>
          {!testing && test && !test.ok && <div className="small err mcp-errbox">{test.error}</div>}
          {!testing && !test && lt && !lt.ok && <div className="small err mcp-errbox" title={lt.error}>Last test: {lt.error}</div>}
          {!testing && errText && <div><CopyButton text={errText} what="error text" label="Copy error" /></div>}

          <section className="mcp-sec" style={{ borderBottom: 0, paddingBottom: 0 }}>
            <h4>Issues from the harness</h4>
            {issues.length ? <ul className="small mcp-issuelist">{issues.map((i) => <li key={i.id}><b>{i.title}</b> — {i.suggestion}</li>)}</ul>
              : <p className="small mut" style={{ margin: 0 }}>None open. The harness raises an issue here when this server crashes or fails to start.</p>}
            {issues.length > 0 && <p className="small mut" style={{ margin: 0 }}>Use the &ldquo;Needs attention&rdquo; bar at the top to debug or dismiss them.</p>}
          </section>
        </>}
      </div>
    </div>
  );
}
