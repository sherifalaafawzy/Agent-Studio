// The tools an agent used in one answer, as a list of steps: what was called, by whom, with what (in a few words) and how it
// went. The exact call and its result stay one click away, in a details element that works with the keyboard.
import BrandIcon from "@/components/BrandIcon";
import { IChevron, ITool } from "@/components/Icons";

export type ToolStep = { agent: string; run_id?: string; type: "call" | "result"; tool: string; args?: string; result?: string; ms?: number; ok?: boolean };
export type ToolRow = { agent: string; tool: string; args: string; result: string | null; status: "running" | "done" | "failed" | "unknown"; ms?: number };

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** A few words for a call's arguments: `{'path': '.', 'depth': 2}` → "path: . · depth: 2". Falls back to the start of the text. */
export function argSummary(args: string | undefined): string {
  const text = (args ?? "").trim();
  if (!text || text === "{}") return "";
  const pairs = [...text.matchAll(/['"]([\w-]+)['"]\s*:\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^,}\]\s][^,}\]]*))/g)]
    .map((m) => `${m[1]}: ${short((m[2] ?? m[3] ?? m[4] ?? "").trim(), 48)}`);
  return pairs.length ? short(pairs.slice(0, 3).join(" · "), 120) : short(text.replace(/\s+/g, " "), 80);
}

/** Did the tool say it failed? The engine marks it (`ok`); older saved chats only have the text of the result. */
export function failed(step: ToolStep): boolean {
  if (step.ok === false) return true;
  if (step.ok === true) return false;
  return /['"]ok['"]\s*:\s*(False|false)\b/.test(step.result ?? "") || /^\s*(error|traceback)\b/i.test(step.result ?? "");
}

/** Pair each call with the result that follows it (same agent, run and tool). A call with no result is still running while the answer streams. */
export function pairSteps(steps: ToolStep[], streaming: boolean): ToolRow[] {
  const used = new Set<number>();
  const rows: ToolRow[] = [];
  steps.forEach((s, i) => {
    if (s.type !== "call") return;
    const j = steps.findIndex((r, k) => k > i && !used.has(k) && r.type === "result" && r.tool === s.tool && r.agent === s.agent && (r.run_id ?? "") === (s.run_id ?? ""));
    if (j >= 0) used.add(j);
    const r = j >= 0 ? steps[j] : null;
    rows.push({ agent: s.agent, tool: s.tool, args: s.args ?? "", result: r ? r.result ?? "" : null, status: r ? (failed(r) ? "failed" : "done") : streaming ? "running" : "unknown", ms: r?.ms });
  });
  return rows;
}

const WORD = { running: "running…", done: "done", failed: "failed", unknown: "no result" } as const;
const TONE = { running: "", done: "ok", failed: "bad", unknown: "" } as const;
const took = (ms: number | undefined) => (ms === undefined ? "" : ms < 1000 ? ` · ${Math.max(1, Math.round(ms))} ms` : ` · ${(ms / 1000).toFixed(1)} s`);

export default function ToolSteps({ steps, streaming = false }: { steps: ToolStep[]; streaming?: boolean }) {
  const rows = pairSteps(steps, streaming);
  if (!rows.length) return null;
  const bad = rows.filter((r) => r.status === "failed").length;
  return (
    <details className="tools" data-testid="tool-steps">
      <summary><ITool size={14} />Used {rows.length} tool{rows.length === 1 ? "" : "s"}{bad > 0 && <span className="pill bad">{bad} failed</span>}<IChevron size={13} /></summary>
      <ol className="tool-steps">
        {rows.map((r, i) => {
          const sum = argSummary(r.args);
          return (
            <li key={i} className={`tool-step ${r.status}`} data-status={r.status}>
              <BrandIcon id={r.tool} label={r.tool} kind="tool" size={28} />
              <div className="ts-main">
                <div className="ts-head"><b>{r.tool}</b><span className="ts-agent">by {r.agent}</span><span className="grow" /><span className={`pill ${TONE[r.status]}`}>{WORD[r.status]}{r.status === "done" || r.status === "failed" ? took(r.ms) : ""}</span></div>
                {sum && <div className="ts-args" title={r.args}>{sum}</div>}
                <details className="ts-raw">
                  <summary>Call and result</summary>
                  <pre className="step">{`${r.agent} → ${r.tool}(${r.args})`}</pre>
                  {r.result !== null && <pre className="step res">{`↳ ${r.result}`}</pre>}
                </details>
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
