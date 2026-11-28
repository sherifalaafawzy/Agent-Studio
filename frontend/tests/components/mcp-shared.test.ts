import { describe, expect, it } from "vitest";
import { status, usable, type Mcp } from "@/components/mcp/shared";

const base: Mcp = { id: "filesystem", label: "Filesystem", description: "", transport: "stdio", command: "npx", args: [], url: null, requires_env: [], env_set: {},
  enabled: true, default_on: true, status: "active", builtin: true, ready: true, category: "files", used_by: [], last_test: null };

describe("MCP server status", () => {
  it("says which program is missing instead of 'ready' (a PC without Node.js or uv)", () => {
    expect(status({ ...base, needs: "Node.js" })).toEqual(["needs Node.js", "warn"]);
    expect(status({ ...base, command: "uvx", needs: "uv" })).toEqual(["needs uv", "warn"]);
    expect(usable({ ...base, needs: "Node.js" })).toBe(false);          // so the "Ready" count and filter leave it out
    expect(usable(base)).toBe(true);
  });
  it("leaves a server that is off, or has everything, as it was", () => {
    expect(status({ ...base, needs: null })).toEqual(["ready", "ok"]);
    expect(status(base)).toEqual(["ready", "ok"]);
    expect(status({ ...base, enabled: false, ready: false, needs: "Node.js" })).toEqual(["off", ""]);
    expect(status({ ...base, status: "pending_approval", ready: false, needs: "Node.js" })).toEqual(["needs approval", "warn"]);
  });
});
