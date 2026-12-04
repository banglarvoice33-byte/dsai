import type { McpTool } from "./mcpClient";

/** Largest tool snapshot we store. The database check measures jsonb::text, which is wider than JSON.stringify. */
export const MCP_SNAPSHOT_MAX_BYTES = 200_000;

export type McpServerRow = {
  id: string;
  name: string;
  server_url: string;
  auth_type: "none" | "api_key" | "oauth";
  secret_hint: string | null;
  enabled: boolean;
  status: "pending" | "connected" | "degraded" | "needs_auth";
  tools_snapshot: unknown;
  last_tested_at: Date | null;
  last_error_code: string | null;
  created_at: Date;
};

export function normalizeMcpServerName(raw: string): string {
  const name = String(raw ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (name.length < 1 || name.length > 80) throw Object.assign(new Error("mcp_name_invalid"), { code: "MCP_NAME_INVALID" });
  return name;
}

export function fitToolSnapshot(tools: McpTool[], maxBytes = MCP_SNAPSHOT_MAX_BYTES): McpTool[] {
  const kept = [...tools];
  while (kept.length > 0 && Buffer.byteLength(JSON.stringify(kept), "utf8") > maxBytes) kept.pop();
  return kept;
}

/** The only shape ever sent to the browser: no ciphertext, nonce, tag or key id, and no tool schemas. */
export function toPublicMcpServer(row: McpServerRow) {
  const tools = Array.isArray(row.tools_snapshot) ? (row.tools_snapshot as McpTool[]) : [];
  return {
    id: row.id,
    name: row.name,
    url: row.server_url,
    authType: row.auth_type,
    keyHint: row.secret_hint ? `•••• ${row.secret_hint}` : null,
    enabled: row.enabled,
    status: row.status,
    toolCount: tools.length,
    tools: tools.map(tool => ({ name: tool.name, title: tool.title ?? null, description: tool.description ?? null })),
    lastTestedAt: row.last_tested_at,
    lastErrorCode: row.last_error_code,
    createdAt: row.created_at,
  };
}
