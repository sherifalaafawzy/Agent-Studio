"use client";
// Keeps the saved look on screen: asks the server for the saved theme once, and re-applies a custom look when the computer
// switches between light and dark while the mode is "follow the computer".
import { useEffect } from "react";
import { applyTheme, getTheme, syncTheme } from "@/lib/theme";

export default function ThemeRuntime() {
  useEffect(() => {
    void syncTheme();
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const on = () => {
      const t = getTheme();
      if (t.mode === "system" && t.skin === "custom") applyTheme(t);
      window.dispatchEvent(new Event("as-theme"));        // charts and maps read the colours again
    };
    mq?.addEventListener?.("change", on);
    return () => mq?.removeEventListener?.("change", on);
  }, []);
  return null;
}
