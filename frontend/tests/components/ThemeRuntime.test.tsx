import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ThemeRuntime from "@/components/ThemeRuntime";
import { DEFAULT_CUSTOM, DEFAULT_THEME, __resetThemeStore, compile, getTheme, setTheme } from "@/lib/theme";

let change: (() => void) | null = null;
const remove = vi.fn();
function media(dark: boolean) {
  vi.stubGlobal("matchMedia", () => ({ matches: dark, addEventListener: (_: string, f: () => void) => { change = f; }, removeEventListener: remove }));
}
beforeEach(() => { change = null; remove.mockClear(); __resetThemeStore(); });

describe("ThemeRuntime", () => {
  it("asks the server for the saved look and shows it", async () => {
    media(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...DEFAULT_THEME, skin: "openai", mode: "dark" }) }));
    render(<ThemeRuntime />);
    await waitFor(() => expect(document.documentElement.getAttribute("data-skin")).toBe("openai"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("re-applies a custom look when the computer changes between light and dark", async () => {
    media(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    render(<ThemeRuntime />);
    act_setCustom();
    expect(document.documentElement.style.getPropertyValue("--bg")).toBe(DEFAULT_CUSTOM.light.bg);
    media(true);                                     // the computer goes dark: the new answer is read when the listener fires
    const heard = vi.fn(); window.addEventListener("as-theme", heard);
    change!();
    expect(document.documentElement.style.getPropertyValue("--bg")).toBe(DEFAULT_CUSTOM.dark.bg);
    expect(heard).toHaveBeenCalled();
    window.removeEventListener("as-theme", heard);
  });

  it("leaves a built-in look alone when the computer changes, but still tells charts to re-read colours", () => {
    media(false);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    render(<ThemeRuntime />);
    const heard = vi.fn(); window.addEventListener("as-theme", heard);
    change!();
    expect(heard).toHaveBeenCalled();
    expect(document.documentElement.getAttribute("data-skin")).toBe("claude");
    window.removeEventListener("as-theme", heard);
  });

  it("stops listening when it goes away, and copes with a browser without matchMedia", () => {
    media(false);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    const { unmount } = render(<ThemeRuntime />);
    unmount();
    expect(remove).toHaveBeenCalled();
    vi.stubGlobal("matchMedia", undefined);
    expect(() => render(<ThemeRuntime />).unmount()).not.toThrow();
  });
});

function act_setCustom() {
  setTheme({ skin: "custom", mode: "system", custom: DEFAULT_CUSTOM, compiled: compile(DEFAULT_CUSTOM) }, false);
  expect(getTheme().skin).toBe("custom");
}
