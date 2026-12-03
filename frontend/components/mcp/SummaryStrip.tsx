"use client";
import type { Filter } from "./shared";

export const TILES: { id: Filter; label: string; tone: string; hint: string }[] = [
  { id: "all", label: "All", tone: "", hint: "Every server: yours, built-in and the checked catalog entries you can add." },
  { id: "ready", label: "Ready", tone: "ok", hint: "Switched on, set up, and its program is on this PC." },
  { id: "off", label: "Off", tone: "", hint: "Added, but switched off." },
  { id: "setup", label: "Needs setup", tone: "warn", hint: "Switched on but waiting for a credential, an install or a program." },
  { id: "pending", label: "Needs approval", tone: "warn", hint: "An agent proposed these. Nothing runs until you approve." },
  { id: "issues", label: "Has issues", tone: "bad", hint: "The harness raised an issue for these (a crash or a failed start)." },
];

/** One row of numbers that are also the filters: press one to show only those servers; press it again (or All) to clear. */
export default function SummaryStrip({ counts, filter, onFilter, tools, view }: {
  counts: Record<Filter, number>; filter: Filter; onFilter: (f: Filter) => void; tools: number | null; view: "list" | "detail";
}) {
  return (
    <div className="mcp-summary" data-view={view}>
      <div className="mcp-tiles" role="group" aria-label="Show">
      {TILES.map((t) => {
        const on = filter === t.id, n = counts[t.id];
        return (
          <button key={t.id} type="button" className={`mcp-tile ${t.tone} ${on ? "on" : ""} ${n === 0 && t.id !== "all" ? "zero" : ""}`} aria-pressed={on} title={t.hint}
            onClick={() => onFilter(on && t.id !== "all" ? "all" : t.id)}>
            <span className="lbl"><i className="dot" aria-hidden />{t.label}</span><b className="num">{n}</b>
          </button>
        );
      })}
      </div>
      {tools !== null && <span className="mcp-tools-total small mut" title="Added up from each server's last successful test">{tools} {tools === 1 ? "tool" : "tools"} found in tests</span>}
    </div>
  );
}
