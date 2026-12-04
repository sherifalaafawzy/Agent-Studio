"use client";
// The mark in the corner of the sidebar. A custom theme can choose one (Settings > Appearance, or "logo" in the theme file);
// every other look keeps the spark. The ids are LOGOS in lib/theme.ts, and the server accepts the same list.
import { useSyncExternalStore } from "react";
import { LOGOS, getTheme, subscribeTheme, type LogoId } from "@/lib/theme";

type P = { size?: number; className?: string };

const MARKS: Record<LogoId, React.ReactNode> = {
  spark: <path d="M12 1.8l1.9 6.4 6.3-2.4-4.1 5.4 5.7 3.6-6.7.5.9 6.6L12 16.6l-3.9 5.3.9-6.6-6.7-.5 5.7-3.6-4.1-5.4 6.3 2.4L12 1.8Z" />,
  bolt: <path d="M13.4 2 4.6 13.4h6L9.8 22l9.6-12.2h-6.2L13.4 2Z" />,
  hexagon: <path fillRule="evenodd" d="M12 2.2l8.5 4.9v9.8L12 21.8l-8.5-4.9V7.1L12 2.2Zm0 5.3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z" />,
  diamond: <path d="M12 2l8.5 10L12 22 3.5 12 12 2Z" />,
  orbit: <><circle cx="12" cy="12" r="3.2" /><ellipse cx="12" cy="12" rx="10" ry="4.2" fill="none" stroke="currentColor" strokeWidth="1.8" transform="rotate(-35 12 12)" /></>,
  bubble: <path d="M12 3C6.8 3 3 6.6 3 11.2c0 2.3 1 4.3 2.6 5.8L4.5 21l4.4-1.9c1 .3 2 .4 3.1.4 5.2 0 9-3.6 9-8.3S17.2 3 12 3Z" />,
  target: <><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.2" /><circle cx="12" cy="12" r="4" /></>,
  star: <path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.6l-5.9 3.1 1.2-6.6L2.5 9.5l6.6-.9L12 2.5Z" />,
  heart: <path d="M12 21s-8.5-5.3-8.5-11.2A4.8 4.8 0 0 1 12 7a4.8 4.8 0 0 1 8.5 2.8C20.5 15.7 12 21 12 21Z" />,
  shield: <path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6l8-3Z" />,
  leaf: <path d="M20 3.5C11 3.5 4.5 8 4.5 14.5c0 1.6.5 3 1.3 4.2C7 15.6 9.5 13 13 11.2 10 13.4 8.2 16.2 7.2 19.8c1.1.6 2.4.9 3.8.9 6 0 9-6.4 9-17.2Z" />,
  flame: <path d="M12 2.5c.8 3.6 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2 .8-3.5 2-4.7.2 1.4.9 2.2 1.8 2.5C10 8 10.7 5 12 2.5Z" />,
  cloud: <path d="M7.5 19.5a4.5 4.5 0 0 1-.7-8.95 5.8 5.8 0 0 1 11.1.9 4.1 4.1 0 0 1-.4 8.05h-10Z" />,
  moon: <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />,
  crown: <path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5L3 7Z" />,
  sun: <><circle cx="12" cy="12" r="4.5" /><path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M4.8 19.2l2.1-2.1M17.1 6.9l2.1-2.1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>,
};

/** One named mark, in the current text colour. Decorative: the words next to it say what it is. */
export function LogoMark({ id, size = 18, className }: P & { id: LogoId }) {
  const mark = MARKS[id] ?? MARKS.spark;
  return <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">{mark}</svg>;
}

/** The mark the current look uses: the custom theme's choice, or the spark for the Claude and OpenAI looks. */
export function useLogoId(): LogoId {
  const t = useSyncExternalStore(subscribeTheme, getTheme, getTheme);
  const id = t.custom?.logo;
  return t.skin === "custom" && id && (LOGOS as readonly string[]).includes(id) ? id : "spark";
}

export default function Logo(p: P) {
  return <LogoMark id={useLogoId()} {...p} />;
}
