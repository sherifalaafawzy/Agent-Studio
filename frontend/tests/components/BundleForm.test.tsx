import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import BundleForm, { BundleSettings } from "@/components/mcp/BundleForm";
import { jsonResponse, routeFetch } from "../helpers/http";

const opt = (over: Record<string, unknown>) => ({ key: "k", type: "string", title: "K", description: "", required: false, sensitive: false, multiple: false, default: "", min: null, max: null, set: false, value: "", ...over }) as any;
const staged = (over: Record<string, unknown> = {}) => ({ token: "t1", id: "notes", replaces: null, label: "Notes", name: "notes", version: "1.2.0", description: "Keeps notes", author: "Ann", license: "MIT",
  homepage: "", privacy: [], type: "node", command: "node ${__dirname}/i.js", env_names: ["TOKEN"], runtimes: { node: ">=18" }, tools: [{ name: "add_note", description: "Adds" }], needs: null, signed: false,
  sha256: "x", files: 3, bytes: 2048, links_skipped: 0, options: [opt({ key: "token", title: "API token", required: true, sensitive: true }), opt({ key: "dirs", title: "Folders", multiple: true })], ...over });
const file = () => new File(["zip"], "notes.mcpb");
const choose = () => userEvent.upload(screen.getByLabelText(/MCP bundle/), file());

describe("Installing an .mcpb bundle", () => {
  it("shows what it runs, needs the required settings, then installs", async () => {
    const { calls } = routeFetch({ "POST /api/mcp/bundles": () => jsonResponse(staged()),
      "POST /api/mcp/bundles/t1/install": () => jsonResponse({ id: "notes", label: "Notes" }), "DELETE /api/mcp/bundles/t1": () => jsonResponse({ ok: true }) });
    const onDone = vi.fn();
    const { unmount } = render(<BundleForm onBack={() => {}} onDone={onDone} />);
    await choose();
    expect(await screen.findByText("node ${__dirname}/i.js")).toBeInTheDocument();
    expect((calls[0].body as FormData).get("file")).toBeInstanceOf(File);
    const go = screen.getByRole("button", { name: "Install server" });
    expect(go).toBeDisabled();
    const token = screen.getByLabelText(/API token/);
    expect(token).toHaveAttribute("type", "password");
    await userEvent.type(token, "abc");
    await userEvent.type(screen.getByLabelText("Folders"), "C:/a{Enter}C:/b");
    await userEvent.click(go);
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ id: "notes", label: "Notes" }));
    expect(calls[1].body).toEqual({ id: "notes", values: { token: "abc", dirs: "C:/a\nC:/b" } });
    unmount();
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
  });

  it("throws the unpacked file away when the user leaves, and says it is an update", async () => {
    const { calls } = routeFetch({ "POST /api/mcp/bundles": () => jsonResponse(staged({ replaces: { id: "notes", version: "1.0.0" }, needs: "Node.js" })), "DELETE /api/mcp/bundles/t1": () => jsonResponse({ ok: true }) });
    const { unmount } = render(<BundleForm onBack={() => {}} onDone={() => {}} />);
    await choose();
    expect(await screen.findByText(/Replaces version 1.0.0/)).toBeInTheDocument();
    expect(screen.getByText(/It needs Node.js/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Id")).toBeNull();
    unmount();
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE")).toBe(true));
  });

  it("shows why a file was refused", async () => {
    routeFetch({ "POST /api/mcp/bundles": () => jsonResponse({ detail: "it has no manifest.json" }, { status: 422 }) });
    render(<BundleForm onBack={() => {}} onDone={() => {}} />);
    await choose();
    expect(await screen.findByRole("alert")).toHaveTextContent("it has no manifest.json");
  });

  it("edits the settings of an installed bundle, sending only what changed", async () => {
    const onSave = vi.fn(async () => {});
    const options = [opt({ key: "token", title: "API token", sensitive: true, set: true }), opt({ key: "region", title: "Region", value: "eu", set: true }), opt({ key: "safe", title: "Safe mode", type: "boolean", default: "true" })];
    render(<BundleSettings m={{ id: "notes", label: "Notes", bundle: { name: "notes", version: "1", author: "", homepage: "", type: "node", options } } as any} onSave={onSave} />);
    expect(screen.getByLabelText("Region")).toHaveValue("eu");
    await userEvent.click(screen.getByLabelText("Safe mode"));
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(onSave).toHaveBeenCalledWith({ safe: "false" });
    await userEvent.click(screen.getByRole("button", { name: "Forget API token" }));
    expect(onSave).toHaveBeenLastCalledWith({ token: "" });
  });
});
