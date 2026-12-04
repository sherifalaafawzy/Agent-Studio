// Fourth design pass (November 2026): every tile is an icon, tool steps in a chat are rows, Settings has a section picker
// below 1101px, and a page's last row can scroll clear of the Assistant button.
import fs from "node:fs";
import path from "node:path";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import BrandIcon, { markFor } from "@/components/BrandIcon";
import ToolSteps, { argSummary, failed, pairSteps, type ToolStep } from "@/components/ToolSteps";

const css = fs.readFileSync(path.join(__dirname, "..", "..", "app", "globals.css"), "utf8");

describe("a tile is always an icon", () => {
  it("gives a thing with no bundled mark the glyph of its kind, never two letters", () => {
    expect(markFor("openai", "OpenAI", "model")).toEqual({ kind: "glyph", name: "hexa" });
    expect(markFor("xai", "xAI (Grok)", "model")).toEqual({ kind: "glyph", name: "gem" });
    expect(markFor("bedrock", "Amazon Bedrock", "model")).toEqual({ kind: "glyph", name: "layers" });
    expect(markFor("groq", "Groq", "model")).toEqual({ kind: "glyph", name: "bolt" });
    expect(new Set(["openai", "xai", "groq", "bedrock", "codex", "kiro"].map((i) => (markFor(i, i, "model") as { name: string }).name)).size).toBe(6);
    expect(markFor("codex", "OpenAI Codex", "agent")).toEqual({ kind: "glyph", name: "code" });
    expect(markFor("kiro", "Kiro", "agent")).toEqual({ kind: "glyph", name: "ghost" });
    expect(markFor("aws", "AWS SageMaker", "cloud")).toEqual({ kind: "glyph", name: "cloud" });
    expect(markFor("azure", "Azure Machine Learning")).toEqual({ kind: "glyph", name: "cloud" });      // known by id, whatever the kind
    expect(markFor("agentcore", "Amazon Bedrock AgentCore Runtime", "runtime")).toEqual({ kind: "glyph", name: "cloud" });
    expect(markFor("strands", "Strands Agents", "framework")).toEqual({ kind: "glyph", name: "cube" });
    expect(markFor("ms_agent", "Microsoft Agent Framework", "framework")).toEqual({ kind: "glyph", name: "cube" });
    expect(markFor("slack", "Slack")).toEqual({ kind: "glyph", name: "chat" });
    expect(markFor("playwright", "Playwright")).toEqual({ kind: "glyph", name: "browser" });
    expect(markFor("srv_9", "Zebra tools")).toEqual({ kind: "glyph", name: "plug" });
    expect(markFor(undefined, undefined)).toEqual({ kind: "glyph", name: "plug" });
    expect(markFor("", "!!!", "model")).toEqual({ kind: "glyph", name: "spark" });
  });

  it("still prefers a real mark, and a kind never overrides it", () => {
    expect(markFor("anthropic", "Anthropic", "model")).toEqual({ kind: "brand", slug: "anthropic" });
    expect(markFor("claude", "Claude Code", "agent")).toEqual({ kind: "brand", slug: "claude" });
    expect(markFor("gcp", "Google Vertex AI", "cloud")).toEqual({ kind: "brand", slug: "googlecloud" });
    expect(markFor("docker", "Docker container on this PC", "runtime")).toEqual({ kind: "brand", slug: "docker" });
  });

  it("gives an agent's own tools a glyph for what they do", () => {
    for (const [tool, glyph] of [["read_file", "folder"], ["list_dir", "folder"], ["write_file", "pencil"], ["edit_file", "pencil"], ["search_text", "search"], ["web_search", "search"],
      ["rag_search", "search"], ["web_fetch", "globe"], ["run_shell", "terminal"], ["memory_save", "brain"], ["data_query", "database"], ["canvas_patch", "table"], ["app_write_file", "browser"],
      ["science_report", "flask"], ["science_search", "search"], ["run_workflow", "flow"], ["call_remote_agent", "plug"], ["load_skill", "book"], ["something_new", "wrench"]])
      expect(markFor(tool, tool, "tool"), tool).toEqual({ kind: "glyph", name: glyph });
    expect(markFor(undefined, undefined, "tool")).toEqual({ kind: "glyph", name: "wrench" });
    expect(markFor("github", "github", "tool")).toEqual({ kind: "glyph", name: "wrench" });           // a tool is never drawn as a brand
  });

  it("draws every one of them as an svg", () => {
    const { container } = render(<><BrandIcon id="openai" label="OpenAI" kind="model" /><BrandIcon id="read_file" label="read_file" kind="tool" size={28} /><BrandIcon id="zz" label="Zebra tools" /></>);
    const tiles = [...container.querySelectorAll<HTMLElement>(".brand-tile")];
    expect(tiles.map((t) => t.dataset.mark)).toEqual(["hexa", "folder", "plug"]);
    for (const t of tiles) { expect(t.querySelector("svg path")!.getAttribute("d")!.length).toBeGreaterThan(10); expect(t.textContent).toBe(""); expect(t.getAttribute("aria-hidden")).toBe("true"); }
  });
});

describe("tool steps", () => {
  const steps: ToolStep[] = [
    { agent: "explorer", type: "call", tool: "list_dir", args: "{'path': '.'}" },
    { agent: "explorer", type: "result", tool: "list_dir", result: "{'ok': True, 'entries': []}", ms: 1.3, ok: true },
    { agent: "explorer", type: "call", tool: "read_file", args: '{"path": "missing.txt", "max_lines": 40}' },
    { agent: "explorer", type: "result", tool: "read_file", result: "{'ok': False, 'error': 'not found'}", ms: 2400, ok: false },
    { agent: "coder", run_id: "r2", type: "call", tool: "run_shell", args: "npm test" },
  ];

  it("says a call's arguments in a few words", () => {
    expect(argSummary("{'path': '.'}")).toBe("path: .");
    expect(argSummary('{"path": "a.ts", "max_lines": 40, "x": true, "y": 1}')).toBe("path: a.ts · max_lines: 40 · x: true");
    expect(argSummary("npm   test")).toBe("npm test");
    expect(argSummary("{}")).toBe("");
    expect(argSummary(undefined)).toBe("");
    expect(argSummary(`{"q": "${"x".repeat(80)}"}`)).toBe(`q: ${"x".repeat(47)}…`);
    expect(argSummary("y".repeat(200))).toHaveLength(80);
  });

  it("knows a failed call from the engine's mark, or from the text of an older saved result", () => {
    expect(failed({ agent: "a", type: "result", tool: "t", ok: false })).toBe(true);
    expect(failed({ agent: "a", type: "result", tool: "t", ok: true, result: "{'ok': False}" })).toBe(false);
    expect(failed({ agent: "a", type: "result", tool: "t", result: "{'ok': False, 'error': 'x'}" })).toBe(true);
    expect(failed({ agent: "a", type: "result", tool: "t", result: '{"ok": false}' })).toBe(true);
    expect(failed({ agent: "a", type: "result", tool: "t", result: "Error: boom" })).toBe(true);
    expect(failed({ agent: "a", type: "result", tool: "t", result: "12 lines" })).toBe(false);
    expect(failed({ agent: "a", type: "result", tool: "t" })).toBe(false);
  });

  it("pairs each call with its result; a call without one is running while the answer streams", () => {
    expect(pairSteps(steps, true).map((r) => [r.tool, r.status])).toEqual([["list_dir", "done"], ["read_file", "failed"], ["run_shell", "running"]]);
    expect(pairSteps(steps, false)[2].status).toBe("unknown");
    const twice: ToolStep[] = [{ agent: "a", type: "call", tool: "t", args: "1" }, { agent: "a", type: "call", tool: "t", args: "2" }, { agent: "a", type: "result", tool: "t", result: "first" }, { agent: "a", type: "result", tool: "t", result: "second" }, { agent: "b", type: "result", tool: "t", result: "stray" }];
    expect(pairSteps(twice, false).map((r) => r.result)).toEqual(["first", "second"]);
    expect(pairSteps([{ agent: "a", type: "result", tool: "t", result: "only a result" }], false)).toEqual([]);
  });

  it("draws one row per call with its glyph, who called it, a summary and the status; the raw call and result are in a details element", async () => {
    const { container } = render(<ToolSteps steps={steps} streaming />);
    const box = screen.getByTestId("tool-steps");
    expect(within(box).getByText(/Used 3 tools/)).toBeInTheDocument();
    expect(within(box).getByText("1 failed")).toHaveClass("bad");
    const rows = [...container.querySelectorAll<HTMLElement>(".tool-step")];
    expect(rows.map((r) => r.dataset.status)).toEqual(["done", "failed", "running"]);
    expect(rows.map((r) => r.querySelector<HTMLElement>(".brand-tile")!.dataset.mark)).toEqual(["folder", "folder", "terminal"]);
    expect(within(rows[0]).getByText("list_dir")).toBeInTheDocument();
    expect(within(rows[0]).getByText("by explorer")).toBeInTheDocument();
    expect(within(rows[0]).getByText("path: .")).toBeInTheDocument();
    expect(within(rows[0]).getByText("done · 1 ms")).toHaveClass("ok");
    expect(within(rows[1]).getByText("failed · 2.4 s")).toHaveClass("bad");
    expect(within(rows[2]).getByText("running…")).toBeInTheDocument();
    expect(within(rows[0]).getByText("explorer → list_dir({'path': '.'})")).toBeInTheDocument();
    expect(within(rows[0]).getByText("↳ {'ok': True, 'entries': []}")).toBeInTheDocument();
    expect(rows[2].querySelectorAll("pre")).toHaveLength(1);                                          // no result yet
    const raw = rows[0].querySelector<HTMLDetailsElement>("details.ts-raw")!;
    expect(raw.open).toBe(false);
    await userEvent.click(within(rows[0]).getByText("Call and result"));
    expect(raw.open).toBe(true);
  });

  it("draws nothing without a call, says 'tool' for one, and leaves the time out when it was not measured", () => {
    expect(render(<ToolSteps steps={[]} />).container.firstChild).toBeNull();
    render(<ToolSteps steps={[{ agent: "a", type: "call", tool: "web_fetch" }, { agent: "a", type: "result", tool: "web_fetch", result: "ok" }]} />);
    expect(screen.getByText(/Used 1 tool$/)).toBeInTheDocument();
    expect(screen.getByText("done")).toBeInTheDocument();
    expect(screen.queryByText(/failed$/)).toBeNull();
    expect(document.querySelector(".ts-args")).toBeNull();
    render(<ToolSteps steps={[{ agent: "a", type: "call", tool: "x" }]} />);
    expect(screen.getByText("no result")).toBeInTheDocument();
  });
});

describe("layout rules of the pass", () => {
  it("Settings shows a section picker instead of the tab row below 1101px", () => {
    expect(css).toContain(".settings-pick{display:none}");
    expect(css).toMatch(/@media\(max-width:1100px\)\{\.settings-page>\.tabs\{display:none\}\.settings-pick\{display:flex/);
  });
  it("a page's last row can scroll clear of the floating Assistant button", () => {
    expect(css).toContain(".page{padding-bottom:104px}");
  });
});
