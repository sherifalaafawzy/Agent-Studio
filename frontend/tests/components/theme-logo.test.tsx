import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Logo, { LogoMark } from "@/components/Logo";
import ThemeSettings from "@/components/ThemeSettings";
import { DEFAULT_CUSTOM, DEFAULT_THEME, LOGOS, __resetThemeStore, exportTheme, getTheme, parseThemeFile, setTheme } from "@/lib/theme";

beforeEach(() => {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(), media: q }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
  __resetThemeStore();
});
const custom = (logo: string) => act(() => { setTheme({ ...DEFAULT_THEME, skin: "custom", custom: { ...DEFAULT_CUSTOM, logo: logo as never } }, false); });
const markShape = (c: HTMLElement) => c.querySelector("svg")!.innerHTML;

describe("the logo a theme can choose", () => {
  it("is the spark for the Claude and OpenAI looks, even if a custom logo was picked earlier", () => {
    const { container } = render(<Logo />);
    const spark = markShape(container);
    custom("bolt");
    expect(markShape(container)).not.toBe(spark);
    act(() => { setTheme({ ...getTheme(), skin: "openai" }, false); });
    expect(markShape(container)).toBe(spark);
  });

  it("follows the custom theme's choice, and every listed logo draws something different", () => {
    const { container } = render(<Logo />);
    const seen = new Set<string>();
    for (const id of LOGOS) { custom(id); seen.add(markShape(container)); }
    expect(seen.size).toBe(LOGOS.length);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("falls back to the spark for an id it does not know", () => {
    const { container } = render(<LogoMark id={"nope" as never} />);
    const { container: spark } = render(<LogoMark id="spark" />);
    expect(markShape(container)).toBe(markShape(spark));
    custom("nope");
    const { container: viaHook } = render(<Logo />);
    expect(markShape(viaHook)).toBe(markShape(spark));
  });

  it("is picked in Settings > Appearance, and saved in the theme file", async () => {
    custom("spark");
    render(<ThemeSettings />);
    const group = screen.getByRole("radiogroup", { name: "Logo" });
    expect(within(group).getAllByRole("radio")).toHaveLength(LOGOS.length);
    await userEvent.click(within(group).getByRole("radio", { name: /Hexagon/ }));
    expect(getTheme().custom.logo).toBe("hexagon");
    const r = parseThemeFile(exportTheme(getTheme().custom));
    expect(r.ok && r.value.logo).toBe("hexagon");
  });

  it("is optional in a theme file: an older file gets the spark, a wrong one is refused", () => {
    const { logo: _drop, ...old } = DEFAULT_CUSTOM;
    const ok = parseThemeFile(JSON.stringify({ format: "agent-studio-theme", version: 1, custom: old }));
    expect(ok.ok && ok.value.logo).toBe("spark");
    const bad = parseThemeFile(JSON.stringify({ format: "agent-studio-theme", version: 1, custom: { ...old, logo: "<svg onload=x>" } }));
    expect(bad.ok).toBe(false);
  });
});
