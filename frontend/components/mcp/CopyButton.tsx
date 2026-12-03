"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/Nav";
import { ICheck, ICopy } from "@/components/Icons";

/** Copies `text` to the clipboard. `what` names the thing in the button's accessible name ("Copy command") and in the toast. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through to the old way */ }
  try {
    const t = document.createElement("textarea");
    t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;opacity:0;top:0;left:0";
    document.body.appendChild(t); t.select();
    const ok = document.execCommand("copy");
    t.remove();
    return ok;
  } catch { return false; }
}

export default function CopyButton({ text, what, label, className = "" }: { text: string; what: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  async function go() {
    const ok = await copyText(text);
    if (!ok) { toast("Could not copy. Select the text and press Ctrl+C.", "err"); return; }
    setDone(true); toast(`Copied ${what}`);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setDone(false), 1500);
  }
  return (
    <button type="button" className={`ghost small mcp-copy ${className}`} aria-label={`Copy ${what}`} title={`Copy ${what}`} onClick={go}>
      {done ? <ICheck size={13} /> : <ICopy size={13} />}{label && <span>{done ? "Copied" : label}</span>}
    </button>
  );
}
