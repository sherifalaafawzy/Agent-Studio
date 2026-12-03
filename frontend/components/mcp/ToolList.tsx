"use client";
import { useState } from "react";
import { ISearch } from "@/components/Icons";
import CopyButton from "./CopyButton";

export type ToolInfo = { name: string; description: string };
const LONG = 140;            // a description longer than this is clamped to two lines, with a button to read all of it
const SEARCH_FROM = 6;       // a short list needs no search box

/** The tools a server offers: count, a filter box for long lists, a copy button per name, long descriptions folded. */
export default function ToolList({ tools }: { tools: ToolInfo[] }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const needle = q.trim().toLowerCase();
  const shown = needle ? tools.filter((t) => `${t.name} ${t.description}`.toLowerCase().includes(needle)) : tools;
  return (
    <div className="mcp-tools">
      {tools.length >= SEARCH_FROM && (
        <div className="mcp-search mcp-tools-search">
          <ISearch size={14} />
          <input placeholder="Filter tools" aria-label="Search tools" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>)}
      {needle && <div className="small mut" role="status">{shown.length} of {tools.length} tools match</div>}
      {shown.length === 0
        ? <div className="empty small">No tools match “{q}”.</div>
        : <ul className="mcp-toolist" aria-label="Tools">
          {shown.map((t) => {
            const long = t.description.length > LONG, expanded = !!open[t.name];
            return (
              <li key={t.name}>
                <div className="mcp-tool-head"><code>{t.name}</code><CopyButton text={t.name} what={`tool name ${t.name}`} /></div>
                {t.description && <p className={`small mut mcp-tool-desc ${long && !expanded ? "clamp" : ""}`}>{t.description}</p>}
                {long && <button type="button" className="ghost small mcp-more-btn" aria-expanded={expanded} onClick={() => setOpen({ ...open, [t.name]: !expanded })}>{expanded ? "Show less" : "Show more"}</button>}
              </li>);
          })}
        </ul>}
    </div>
  );
}
