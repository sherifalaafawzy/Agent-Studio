import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import McpPage from "@/app/mcp/page";
import { jsonResponse, routeFetch } from "../helpers/http";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/mcp/",
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: () => {} }),
}));

const now = () => Date.now() / 1000;
const base = { description: "", env_set: {}, default_on: false, builtin: false, used_by: [] as { id: string; name: string }[], last_test: null as any, url: null as string | null, args: [] as string[], command: "npx" as string | null, requires_env: [] as string[], category: "" };
const servers = [
  { ...base, id: "fs", label: "Filesystem", description: "Read and write files", transport: "stdio", args: ["-y", "fs-server"], enabled: true, status: "ready", builtin: true, ready: true,
    last_test: { ok: true, tools: 2, names: ["read", "write"], ts: now() - 120 } },
  { ...base, id: "brave", label: "Brave Search", description: "Web search", transport: "stdio", requires_env: ["BRAVE_API_KEY"], env_set: { BRAVE_API_KEY: true }, enabled: true, status: "", builtin: true, ready: false },
  { ...base, id: "remote", label: "Remote API", transport: "http", command: null, url: "https://mcp.test/x", enabled: false, status: "", ready: false, last_test: { ok: false, error: "connection refused", ts: now() } },
  { ...base, id: "alpha", label: "Alpha notes", transport: "stdio", enabled: true, status: "", ready: true },
  { ...base, id: "proposed", label: "Proposed", transport: "stdio", command: "uvx", args: ["x"], enabled: false, status: "pending_approval", ready: false },
];
const issue = { id: "i1", kind: "mcp", source: "fs", title: "Filesystem server crashed", detail: "", suggestion: "Restart it", ts: now(), debug_job: null };
const LONG = "Moves a file or folder to a new place. ".repeat(6).trim();
const manyTools = [{ name: "read_file", description: "Read a file" }, { name: "write_file", description: "Write a file" }, { name: "move_item", description: LONG },
  { name: "zeta_tool", description: "Does zeta things" }, { name: "list_dir", description: "" }, { name: "search_text", description: "Search" }, { name: "stat", description: "Stat" }];

function setup(over: { issues?: unknown[]; tools?: { name: string; description: string }[]; d1?: boolean } = {}) {
  return routeFetch({
    "GET /api/mcp": () => jsonResponse(servers),
    "GET /api/catalog/mcp": () => jsonResponse([]),
    "GET /api/issues": () => jsonResponse(over.issues ?? []),
    "POST /api/mcp/fs/test": () => jsonResponse({ ok: true, tools: over.tools ?? manyTools }),
  });
}
const list = () => screen.getByRole("listbox", { name: "MCP servers" });
const names = () => within(list()).getAllByRole("option").map((o) => within(o).getByText(/./, { selector: ".mcp-name" }).textContent);
const detail = () => within(screen.getByRole("region", { name: "Server details" }));
const tile = (name: RegExp) => within(screen.getByRole("group", { name: "Show" })).getByRole("button", { name });
async function open(name: string, tab?: string) {
  await screen.findByRole("option", { name: new RegExp(name) });
  await userEvent.click(within(list()).getByRole("option", { name: new RegExp(name) }));
  if (tab) await userEvent.click(detail().getByRole("tab", { name: new RegExp(tab) }));
}
const toasts = () => { const seen: string[] = []; const on = (e: Event) => seen.push((e as CustomEvent).detail.text); window.addEventListener("as:toast", on); return { seen, stop: () => window.removeEventListener("as:toast", on) }; };

describe("MCP servers: summary strip", () => {
  it("shows the counts and works as the filter", async () => {
    setup({ issues: [issue] });
    render(<McpPage />);
    await screen.findByRole("option", { name: /Filesystem/ });
    await waitFor(() => expect(tile(/^Has issues/)).toHaveTextContent("1"));
    expect(tile(/^All/)).toHaveTextContent("5");
    expect(tile(/^Ready/)).toHaveTextContent("2");                        // Filesystem and Alpha notes
    expect(tile(/^Off/)).toHaveTextContent("1");
    expect(tile(/^Needs setup/)).toHaveTextContent("2");                  // Brave (no credential yet) and Proposed
    expect(tile(/^Needs approval/)).toHaveTextContent("1");
    expect(screen.getByText("2 tools found in tests")).toBeInTheDocument();

    await userEvent.click(tile(/^Needs setup/));
    expect(tile(/^Needs setup/)).toHaveAttribute("aria-pressed", "true");
    expect(names()).toEqual(["Brave Search", "Proposed"]);
    await userEvent.click(tile(/^Needs setup/));                           // pressing it again clears the filter
    expect(tile(/^All/)).toHaveAttribute("aria-pressed", "true");
    expect(names()).toHaveLength(5);

    await userEvent.click(tile(/^Has issues/));
    expect(names()).toEqual(["Filesystem"]);
    expect(within(list()).getByText("issue")).toBeInTheDocument();
  });

  it("leaves out the tool total when no test has found any tools", async () => {
    routeFetch({ "GET /api/mcp": () => jsonResponse([{ ...servers[3] }]), "GET /api/catalog/mcp": () => jsonResponse([]), "GET /api/issues": () => jsonResponse([]) });
    render(<McpPage />);
    await screen.findByRole("option", { name: /Alpha notes/ });
    expect(screen.queryByText(/found in tests/)).toBeNull();
  });
});

describe("MCP servers: the list", () => {
  it("shows how many tools the last test found, and a tooltip on a long name", async () => {
    setup();
    render(<McpPage />);
    const fs = await screen.findByRole("option", { name: /Filesystem/ });
    expect(within(fs).getByText("2 tools")).toBeInTheDocument();
    expect(within(fs).getByText("Filesystem")).toHaveAttribute("title", "Filesystem");
    expect(within(fs).getByText("Read and write files")).toHaveAttribute("title", "Read and write files");
    expect(within(screen.getByRole("option", { name: /Brave/ })).queryByText(/tools?$/)).toBeNull();
  });

  it("sorts by name inside each group", async () => {
    setup();
    render(<McpPage />);
    await screen.findByRole("option", { name: /Filesystem/ });
    const byStatus = names();
    expect(byStatus.indexOf("Remote API")).toBeLessThan(byStatus.indexOf("Alpha notes"));          // the order the server sent them
    await userEvent.selectOptions(screen.getByLabelText("Sort servers"), "name");
    const byName = names();
    const installed = byName.filter((n) => ["Alpha notes", "Remote API"].includes(n));
    expect(installed).toEqual(["Alpha notes", "Remote API"]);
    expect(byName.slice(0, 2)).toEqual(["Brave Search", "Proposed"]);
  });

  it("jumps to the search box on /, clears it on Escape, and moves into the list with the down arrow", async () => {
    setup();
    render(<McpPage />);
    await screen.findByRole("option", { name: /Filesystem/ });
    const search = screen.getByLabelText("Search servers");
    await userEvent.keyboard("/");
    expect(search).toHaveFocus();
    expect(search).toHaveAttribute("aria-keyshortcuts", "/");
    await userEvent.keyboard("al");                                        // a typed "/" inside the box is just text, not another jump
    expect(names()).toEqual(["Alpha notes"]);
    await userEvent.keyboard("{Escape}");
    expect(search).toHaveValue("");
    expect(names()).toHaveLength(5);
    await userEvent.keyboard("{Escape}");
    expect(search).not.toHaveFocus();
    search.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toHaveAttribute("role", "option");
  });

  it("ignores / while typing in another field, and with a modifier key", async () => {
    setup();
    render(<McpPage />);
    await screen.findByRole("option", { name: /Filesystem/ });
    await userEvent.click(screen.getByText("More filters"));
    screen.getByLabelText("Access").focus();
    await userEvent.keyboard("/");
    expect(screen.getByLabelText("Search servers")).not.toHaveFocus();
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard("{Control>}/{/Control}");
    expect(screen.getByLabelText("Search servers")).not.toHaveFocus();
  });

  it("offers a way back from a search that finds nothing", async () => {
    setup();
    render(<McpPage />);
    await screen.findByRole("option", { name: /Filesystem/ });
    await userEvent.type(screen.getByLabelText("Search servers"), "zzzz");
    expect(screen.getByText("Nothing here.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(screen.getByLabelText("Search servers")).toHaveValue("");
    expect(names()).toHaveLength(5);
  });
});

describe("MCP servers: the detail", () => {
  it("shows the one-line last test and copies the command", async () => {
    setup();
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    const t = toasts();
    render(<McpPage />);
    await open("Filesystem");
    await waitFor(() => expect(detail().getByText(/2 tools · tested 2 min ago/)).toBeInTheDocument());
    await user.click(detail().getByRole("button", { name: "Copy command" }));
    expect(write).toHaveBeenCalledWith("npx -y fs-server");
    await waitFor(() => expect(t.seen).toContain("Copied command"));
    t.stop();
  });

  it("says a remote server has an address, and that it failed its last test", async () => {
    setup();
    render(<McpPage />);
    await open("Remote API");
    expect(detail().getByText("Address")).toBeInTheDocument();
    expect(detail().getByRole("button", { name: "Copy address" })).toBeInTheDocument();
    expect(detail().getByText(/Last test failed ·/)).toBeInTheDocument();
  });

  it("puts removal in its own section, and only for servers you added", async () => {
    setup();
    render(<McpPage />);
    await open("Remote API", "Settings");
    expect(detail().getByRole("heading", { name: "Remove" })).toBeInTheDocument();
    expect(detail().getByTitle("Delete")).toBeInTheDocument();
    await open("Filesystem", "Settings");
    expect(detail().queryByRole("heading", { name: "Remove" })).toBeNull();
  });

  it("shows a credential as stored, with its own accessible name", async () => {
    setup();
    render(<McpPage />);
    await open("Brave Search", "Settings");
    expect(detail().getByText("stored")).toBeInTheDocument();
    expect(detail().getByLabelText("BRAVE_API_KEY value")).toHaveAttribute("placeholder", "replace…");
  });
});

describe("MCP servers: the Tools tab", () => {
  async function listTools() {
    await open("Filesystem", "Tools");
    await userEvent.click(detail().getByRole("button", { name: "List tools" }));
    await detail().findByText("Does zeta things");
  }

  it("filters a long list, folds long descriptions and copies a tool name", async () => {
    setup();
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    render(<McpPage />);
    await open("Filesystem", "Tools");
    await user.click(detail().getByRole("button", { name: "List tools" }));
    await detail().findByText("Does zeta things");
    expect(detail().getByText("7 tools")).toBeInTheDocument();

    const long = detail().getByText(LONG);
    expect(long).toHaveClass("clamp");
    const more = detail().getByRole("button", { name: "Show more" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    await user.click(more);
    expect(long).not.toHaveClass("clamp");
    await user.click(detail().getByRole("button", { name: "Show less" }));
    expect(long).toHaveClass("clamp");

    await user.click(detail().getByRole("button", { name: "Copy tool name zeta_tool" }));
    expect(write).toHaveBeenCalledWith("zeta_tool");

    await user.type(detail().getByLabelText("Search tools"), "zeta");
    expect(detail().getByText("1 of 7 tools match")).toBeInTheDocument();
    expect(detail().queryByText("Read a file")).toBeNull();
    await user.clear(detail().getByLabelText("Search tools"));
    await user.type(detail().getByLabelText("Search tools"), "nothing-like-this");
    expect(detail().getByText(/No tools match/)).toBeInTheDocument();
  });

  it("shows no search box for a short list, and explains names that come from the last test", async () => {
    setup({ tools: manyTools.slice(0, 2) });
    render(<McpPage />);
    await open("Filesystem", "Tools");
    expect(detail().queryByLabelText("Search tools")).toBeNull();
    expect(detail().getByText(/These names come from the last test/)).toBeInTheDocument();
    await userEvent.click(detail().getByRole("button", { name: "List tools" }));
    await detail().findByText("Read a file");
    expect(detail().queryByText(/These names come from the last test/)).toBeNull();
  });

  it("shows a loading state while the server starts, and says what to do first when it is not ready", async () => {
    let release: () => void = () => {};
    routeFetch({
      "GET /api/mcp": () => jsonResponse(servers), "GET /api/catalog/mcp": () => jsonResponse([]), "GET /api/issues": () => jsonResponse([]),
      "POST /api/mcp/fs/test": () => new Promise<Response>((res) => { release = () => res(jsonResponse({ ok: true, tools: manyTools })); }) as any,
    });
    render(<McpPage />);
    await open("Filesystem", "Tools");
    await userEvent.click(detail().getByRole("button", { name: "List tools" }));
    expect(await detail().findByText(/Starting the server… the first run may download it/)).toBeInTheDocument();
    release();
    await detail().findByText("Does zeta things");
    await open("Remote API", "Tools");
    expect(detail().getByText("No tools listed yet.")).toBeInTheDocument();
    expect(detail().getByText(/Turn the server on \(and add its credentials\) first/)).toBeInTheDocument();
  });
});

describe("MCP servers: the Health tab", () => {
  it("shows a failed last test with a copy button for the error", async () => {
    setup();
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, "writeText");
    render(<McpPage />);
    await open("Remote API", "Health");
    expect(detail().getByText(/Failed the last test/)).toBeInTheDocument();
    expect(detail().getByText("Last test: connection refused")).toBeInTheDocument();
    await user.click(detail().getByRole("button", { name: "Copy error text" }));
    expect(write).toHaveBeenCalledWith("connection refused");
  });

  it("explains an untested server in one place", async () => {
    setup();
    render(<McpPage />);
    await open("Alpha notes", "Health");
    expect(detail().getByText("Not tested yet.")).toBeInTheDocument();
    expect(detail().getByText(/Test starts it, lists its tools and stops it again/)).toBeInTheDocument();
  });
});
