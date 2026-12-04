import { describe, expect, it } from "vitest";
import type { McpTool } from "./mcpClient";
import { MCP_SNAPSHOT_MAX_BYTES, fitToolSnapshot, normalizeMcpServerName, toPublicMcpServer, type McpServerRow } from "./mcpServerView";

const tool = (name: string, size = 10): McpTool => ({ name, description: "d".repeat(size), inputSchema: { type: "object" } });
const row: McpServerRow = {
  id: "11111111-1111-4111-8111-111111111111", name: "Docs", server_url: "https://mcp.example.com/mcp", auth_type: "api_key",
  secret_hint: "cdef", enabled: true, status: "connected", tools_snapshot: [{ ...tool("a"), inputSchema: { type: "object", big: "x" } }],
  last_tested_at: null, last_error_code: null, created_at: new Date(0),
};

describe("MCP server view helpers", () => {
  it("normalises names and rejects empty or oversized ones", () => {
    expect(normalizeMcpServerName("  আমার\u0000 সার্ভার  ")).toBe("আমার সার্ভার");
    expect(() => normalizeMcpServerName("   ")).toThrow();
    expect(() => normalizeMcpServerName("x".repeat(81))).toThrow();
  });

  it("drops trailing tools until the snapshot fits", () => {
    const tools = Array.from({ length: 10 }, (_, i) => tool(`t${i}`, 30_000));
    const fitted = fitToolSnapshot(tools);
    expect(fitted.length).toBeGreaterThan(0);
    expect(fitted.length).toBeLessThan(10);
    expect(Buffer.byteLength(JSON.stringify(fitted))).toBeLessThanOrEqual(MCP_SNAPSHOT_MAX_BYTES);
    expect(fitToolSnapshot([tool("small")])).toHaveLength(1);
  });

  it("exposes a masked key hint and tool names, never secrets or schemas", () => {
    const shaped = toPublicMcpServer({ ...row, secret_ciphertext: "CIPHER", secret_nonce: "N", secret_auth_tag: "T", secret_key_id: "k1" } as McpServerRow);
    const text = JSON.stringify(shaped);
    expect(shaped.keyHint).toBe("•••• cdef");
    expect(shaped.tools).toEqual([{ name: "a", title: null, description: "d".repeat(10) }]);
    expect(text).not.toContain("CIPHER");
    expect(text).not.toContain("secret_");
    expect(text).not.toContain("inputSchema");
  });

  it("copes with a missing snapshot", () => {
    expect(toPublicMcpServer({ ...row, tools_snapshot: null, secret_hint: null }).toolCount).toBe(0);
  });
});
