import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ThemeSettings from "@/components/ThemeSettings";
import { DEFAULT_CUSTOM, DEFAULT_THEME, PRESETS, __resetThemeStore, getTheme, setTheme } from "@/lib/theme";

const root = document.documentElement;
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(), media: q }));
  fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
  vi.stubGlobal("fetch", fetchMock);
  __resetThemeStore();
});
const toCustom = () => act(() => { setTheme({ ...DEFAULT_THEME, skin: "custom" }, false); });

describe("Settings > Appearance: the look", () => {
  it("shows the three looks and marks the current one", () => {
    render(<ThemeSettings />);
    const group = screen.getByRole("radiogroup", { name: "Look" });
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((r) => r.textContent)).toEqual([expect.stringContaining("Claude"), expect.stringContaining("OpenAI"), expect.stringContaining("Custom")]);
    expect(radios[0]).toHaveAttribute("aria-checked", "true"); expect(radios[1]).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText(PRESETS.openai.blurb)).toBeInTheDocument();
    expect(screen.queryByTestId("theme-custom")).toBeNull();
    expect(screen.getByRole("note")).toHaveTextContent("Pick Custom");
  });

  it("applies a look at once, remembers it and saves it", async () => {
    render(<ThemeSettings />);
    await userEvent.click(screen.getByRole("radio", { name: /OpenAI/ }));
    expect(root.getAttribute("data-skin")).toBe("openai");
    expect(screen.getByRole("radio", { name: /OpenAI/ })).toHaveAttribute("aria-checked", "true");
    expect(JSON.parse(localStorage.getItem("as-look")!).skin).toBe("openai");
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId("theme-save")).toHaveTextContent("Saved"));
  });

  it("switches light, dark and follow-my-computer independently of the look", async () => {
    render(<ThemeSettings />);
    const mode = (name: RegExp) => screen.getByRole("radio", { name });
    await userEvent.click(mode(/^Dark$/));
    expect(root.getAttribute("data-theme")).toBe("dark"); expect(root.getAttribute("data-skin")).toBe("claude");
    await userEvent.click(mode(/^Light$/));
    expect(root.getAttribute("data-theme")).toBe("light");
    await userEvent.click(mode(/Follow my computer/));
    expect(root.hasAttribute("data-theme")).toBe(false);
  });

  it("resets the appearance to Claude, following the computer", async () => {
    render(<ThemeSettings />);
    await userEvent.click(screen.getByRole("radio", { name: /OpenAI/ }));
    await userEvent.click(screen.getByRole("radio", { name: /^Dark$/ }));
    await userEvent.click(screen.getByRole("button", { name: "Reset appearance" }));
    expect(getTheme()).toMatchObject({ skin: "claude", mode: "system" });
    expect(root.getAttribute("data-skin")).toBe("claude");
  });

  it("says plainly when the look could not be saved, and keeps it", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ detail: "nope" }) });
    render(<ThemeSettings />);
    await userEvent.click(screen.getByRole("radio", { name: /OpenAI/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be saved on this PC: nope");
    expect(root.getAttribute("data-skin")).toBe("openai");
  });
});

describe("Settings > Appearance: custom", () => {
  it("opens the editors when Custom is picked, and shows the saving state", async () => {
    render(<ThemeSettings />);
    await userEvent.click(screen.getByRole("radio", { name: /Custom/ }));
    expect(screen.getByTestId("theme-custom")).toBeInTheDocument();
    expect(screen.getByTestId("theme-contrast")).toBeInTheDocument();
    expect(screen.getByTestId("theme-fonts")).toBeInTheDocument();
    expect(screen.getByTestId("theme-preview")).toBeInTheDocument();
    expect(screen.getByTestId("theme-share")).toBeInTheDocument();
    expect(root.getAttribute("data-skin")).toBe("custom");
    expect(root.style.getPropertyValue("--acc")).toBe(DEFAULT_CUSTOM.light.accent);
  });

  it("edits a colour by typing a hex value and by the picker, and rejects half a colour", async () => {
    toCustom(); render(<ThemeSettings />);
    const hex = screen.getByLabelText("Accent: hex colour") as HTMLInputElement;
    fireEvent.change(hex, { target: { value: "#AA3300" } });
    expect(getTheme().custom.light.accent).toBe("#aa3300");
    expect(root.style.getPropertyValue("--acc")).toBe("#aa3300");
    fireEvent.change(hex, { target: { value: "#12" } });
    expect(getTheme().custom.light.accent).toBe("#aa3300");                       // not applied until it is a whole colour
    expect(screen.getAllByRole("alert").some((a) => a.textContent === "Type a colour like #1a2b3c")).toBe(true);
    fireEvent.blur(hex);
    expect(hex.value).toBe("#aa3300");                                            // leaving it half-typed puts the real colour back
    fireEvent.change(screen.getByLabelText("Accent: pick a colour"), { target: { value: "#00FF88" } });
    expect(getTheme().custom.light.accent).toBe("#00ff88");
    expect(hex.value).toBe("#00ff88");
  });

  it("edits the dark colours separately from the light ones", async () => {
    toCustom(); render(<ThemeSettings />);
    await userEvent.click(screen.getByRole("radio", { name: "Dark colours" }));
    expect(screen.getByLabelText("Page background: hex colour")).toHaveValue(DEFAULT_CUSTOM.dark.bg);
    fireEvent.change(screen.getByLabelText("Page background: hex colour"), { target: { value: "#000000" } });
    expect(getTheme().custom.dark.bg).toBe("#000000"); expect(getTheme().custom.light.bg).toBe(DEFAULT_CUSTOM.light.bg);
    expect(screen.getByTestId("theme-preview")).toHaveAttribute("aria-label", "Preview of the dark custom look");
    expect(screen.getByTestId("theme-preview").style.getPropertyValue("--bg")).toBe("#000000");
    await userEvent.click(screen.getByRole("radio", { name: "Light colours" }));
    expect(screen.getByLabelText("Page background: hex colour")).toHaveValue(DEFAULT_CUSTOM.light.bg);
  });

  it("warns when a pair is hard to read, and says which, without blocking", async () => {
    toCustom(); render(<ThemeSettings />);
    expect(within(screen.getByTestId("theme-contrast")).getByText("All checks pass")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Text: hex colour"), { target: { value: "#bbbbbb" } });
    const box = screen.getByTestId("theme-contrast");
    expect(within(box).getByText(/below the guideline/)).toBeInTheDocument();
    expect(within(box).getAllByText(/Below 4\.5/).length).toBeGreaterThan(0);
    expect(within(box).getByRole("note")).toHaveTextContent(/text on the page/);
    expect(getTheme().custom.light.text).toBe("#bbbbbb");                          // it warned, and applied it anyway
  });

  it("offers status colours only when asked for", async () => {
    toCustom(); render(<ThemeSettings />);
    expect(screen.queryByLabelText("Success: hex colour")).toBeNull();
    await userEvent.click(screen.getByLabelText(/Use my own success, warning and error colours/));
    expect(getTheme().custom.status).not.toBeNull();
    fireEvent.change(screen.getByLabelText("Error: hex colour"), { target: { value: "#cc0000" } });
    expect(getTheme().custom.status!.bad).toBe("#cc0000");
    expect(root.style.getPropertyValue("--bad")).toBe("#cc0000");
    await userEvent.click(screen.getByLabelText(/Use my own success, warning and error colours/));
    expect(getTheme().custom.status).toBeNull(); expect(screen.queryByLabelText("Error: hex colour")).toBeNull();
  });

  it("copies the built-in palettes as a starting point", async () => {
    toCustom(); render(<ThemeSettings />);
    await userEvent.click(screen.getByRole("button", { name: "Start from OpenAI" }));
    expect(getTheme().custom.light).toEqual(PRESETS.openai.light); expect(getTheme().custom.dark).toEqual(PRESETS.openai.dark);
    await userEvent.click(screen.getByRole("button", { name: "Start from Claude" }));
    expect(getTheme().custom.light.accent).toBe(PRESETS.claude.light.accent);
  });

  it("takes fonts as installed font names and refuses anything else", async () => {
    toCustom(); render(<ThemeSettings />);
    const ui = screen.getByLabelText("Interface font") as HTMLInputElement;
    fireEvent.change(ui, { target: { value: "Inter, Segoe UI" } });
    expect(getTheme().custom.ui_font).toBe("Inter, Segoe UI");
    expect(root.style.getPropertyValue("--sans")).toBe('Inter, "Segoe UI", sans-serif');
    fireEvent.change(ui, { target: { value: "Evil; } body{x" } });
    expect(getTheme().custom.ui_font).toBe("Inter, Segoe UI");                       // refused, previous kept
    expect(ui).toHaveAttribute("aria-invalid", "true");
    expect(screen.getAllByRole("alert").some((a) => /not a plain font name/.test(a.textContent ?? ""))).toBe(true);
    fireEvent.blur(ui);
    expect(ui.value).toBe("Inter, Segoe UI");
    fireEvent.change(screen.getByLabelText("Titles font"), { target: { value: "Georgia" } });
    fireEvent.change(screen.getByLabelText("Code font"), { target: { value: "Consolas" } });
    expect(getTheme().custom).toMatchObject({ heading_font: "Georgia", code_font: "Consolas" });
    expect(screen.getAllByText(/If none is found/).length).toBe(3);
    expect(document.getElementById("th-fonts")!.querySelectorAll("option").length).toBeGreaterThan(10);
  });

  it("sets text size and corners", async () => {
    toCustom(); render(<ThemeSettings />);
    await userEvent.click(screen.getByRole("radio", { name: "Large" }));
    expect(root.style.getPropertyValue("--fk")).toBe("1.12");
    await userEvent.click(screen.getByRole("radio", { name: "Small" }));
    expect(root.style.getPropertyValue("--fk")).toBe("0.92");
    await userEvent.click(screen.getByRole("radio", { name: "Sharp" }));
    expect(root.style.getPropertyValue("--rk")).toBe("0.25");
    await userEvent.click(screen.getByRole("radio", { name: "Round" }));
    expect(root.style.getPropertyValue("--rk")).toBe("1.6");
    expect(screen.getByRole("radio", { name: "Round" })).toHaveAttribute("aria-checked", "true");
  });

  it("draws a preview with the colours being edited", () => {
    toCustom(); render(<ThemeSettings />);
    const pv = screen.getByTestId("theme-preview");
    expect(pv.style.getPropertyValue("--acc")).toBe(DEFAULT_CUSTOM.light.accent);
    expect(pv.style.colorScheme).toBe("light");
    expect(within(pv).getByText("Run agent")).toBeInTheDocument();
    expect(pv.querySelectorAll(".th-pv-bars i").length).toBe(8);
    fireEvent.click(within(pv).getByText("See the details"));                          // the sample link goes nowhere
  });

  it("exports the theme as a file", async () => {
    toCustom(); render(<ThemeSettings />);
    const url = vi.fn(() => "blob:x"); const revoke = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: url, revokeObjectURL: revoke }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    fireEvent.click(screen.getByRole("button", { name: "Export theme file" }));
    expect(url).toHaveBeenCalledTimes(1); expect(click).toHaveBeenCalledTimes(1);
    const blob = (url.mock.calls[0] as unknown as [Blob])[0];
    expect(await blob.text()).toContain('"agent-studio-theme"');
    vi.advanceTimersByTime(1100); expect(revoke).toHaveBeenCalledWith("blob:x");
    vi.useRealTimers();
  });

  it("imports a pasted theme, and refuses a bad one with the reason", async () => {
    toCustom(); render(<ThemeSettings />);
    const paste = screen.getByLabelText("Paste a theme file");
    const importBtn = screen.getByRole("button", { name: "Import pasted theme" });
    expect(importBtn).toBeDisabled();
    fireEvent.change(paste, { target: { value: "{oops" } });
    await userEvent.click(importBtn);
    expect(screen.getByRole("alert")).toHaveTextContent("not valid JSON");
    const theme = JSON.stringify({ format: "agent-studio-theme", version: 1, custom: { ...DEFAULT_CUSTOM, light: { ...DEFAULT_CUSTOM.light, accent: "#123456" } } });
    fireEvent.change(paste, { target: { value: theme } });
    expect(screen.queryByText(/not valid JSON/)).toBeNull();                          // typing again clears the message
    await userEvent.click(importBtn);
    expect(getTheme().custom.light.accent).toBe("#123456"); expect(getTheme().skin).toBe("custom");
    expect((paste as HTMLTextAreaElement).value).toBe("");
  });

  it("imports from a file", async () => {
    toCustom(); render(<ThemeSettings />);
    const file = new File([JSON.stringify({ format: "agent-studio-theme", custom: { ...DEFAULT_CUSTOM, radius: "round" } })], "t.json", { type: "application/json" });
    await userEvent.upload(screen.getByLabelText("Theme file"), file);
    await waitFor(() => expect(getTheme().custom.radius).toBe("round"));
    const bad = new File(["nope"], "bad.json", { type: "application/json" });
    await userEvent.upload(screen.getByLabelText("Theme file"), bad);
    expect(await screen.findByText(/not valid JSON/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Import from file…" }));            // opens the file picker
  });

  it("resets only the custom choices", async () => {
    toCustom(); render(<ThemeSettings />);
    fireEvent.change(screen.getByLabelText("Accent: hex colour"), { target: { value: "#aa3300" } });
    await userEvent.click(screen.getByRole("radio", { name: /^Dark$/ }));
    await userEvent.click(screen.getByRole("button", { name: "Reset custom to defaults" }));
    expect(getTheme().custom).toEqual(DEFAULT_CUSTOM); expect(getTheme().mode).toBe("dark"); expect(getTheme().skin).toBe("custom");
  });

  it("draws the swatches in the light or dark the app is in now", async () => {
    toCustom(); render(<ThemeSettings />);
    const swatch = (k: string) => document.querySelector(`[data-skin-option=${k}] .th-swatch`) as HTMLElement;
    const light = ["claude", "openai", "custom"].map((k) => swatch(k).style.background);
    await userEvent.click(screen.getByRole("radio", { name: /^Dark$/ }));
    const dark = ["claude", "openai", "custom"].map((k) => swatch(k).style.background);
    dark.forEach((d, i) => expect(d).not.toBe(light[i]));
    expect(swatch("openai").style.background).toBe("rgb(33, 33, 33)");                  // OpenAI's dark page colour
    // editing the other mode's colours does not change what the cards show
    await userEvent.click(screen.getByRole("radio", { name: "Light colours" }));
    expect(swatch("openai").style.background).toBe("rgb(33, 33, 33)");
  });

  it("is usable from the keyboard: one tab stop per group, arrows and Home/End choose", async () => {
    render(<ThemeSettings />);
    const looks = () => screen.getAllByRole("radio").slice(0, 3);
    expect(looks().map((r) => r.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);      // only the chosen one is a tab stop
    looks()[0].focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(getTheme().skin).toBe("openai");
    await waitFor(() => expect(looks()[1]).toHaveFocus());
    await userEvent.keyboard("{ArrowDown}");
    expect(getTheme().skin).toBe("custom");
    await userEvent.keyboard("{ArrowRight}");                                               // wraps round
    expect(getTheme().skin).toBe("claude");
    await userEvent.keyboard("{End}");
    expect(getTheme().skin).toBe("custom");
    await userEvent.keyboard("{Home}");
    expect(getTheme().skin).toBe("claude");
    await userEvent.keyboard("{ArrowLeft}");                                                // wraps the other way
    expect(getTheme().skin).toBe("custom");
    await userEvent.keyboard("{ArrowUp}");
    expect(getTheme().skin).toBe("openai");
    await userEvent.keyboard("a");                                                          // other keys are left alone
    expect(getTheme().skin).toBe("openai");
  });
});
