import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { McpClientError, mcpCallTool, mcpListTools, type McpAuth, type McpTool } from "./mcpClient";
import { decryptMcpSecret, encryptMcpSecret, type EncryptedMcpSecret } from "./mcpSecrets";
import { fitToolSnapshot, normalizeMcpServerName, toPublicMcpServer, type McpServerRow } from "./mcpServerView";
import { UnsafeMcpUrlError, parseMcpServerUrl } from "./mcpSsrfGuard";
import { activeEncryptionKeyId, consumeConnectorAttempt, getEncryptionKey, getSql, logConnectorAudit, sanitizeConnectorAuditMetadata } from "./userConnectors";

export const MAX_MCP_SERVERS_PER_USER = 5;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type SecretRow = McpServerRow & {
  secret_ciphertext: string | null;
  secret_nonce: string | null;
  secret_auth_tag: string | null;
  secret_version: number | null;
  secret_key_id: string | null;
};

const notFound = () => Object.assign(new Error("mcp_not_found"), { code: "MCP_NOT_FOUND" });

function errorCodeOf(error: unknown): string {
  if (error instanceof McpClientError) return error.code;
  if (error instanceof UnsafeMcpUrlError) return "mcp-unsafe";
  return "mcp-unknown";
}

async function loadSecretRow(userId: number, serverId: string): Promise<SecretRow> {
  if (!UUID_PATTERN.test(serverId)) throw notFound();
  const rows = await getSql()<SecretRow[]>`
    select id, name, server_url, auth_type, secret_hint, enabled, status, tools_snapshot, last_tested_at, last_error_code, created_at,
           secret_ciphertext, secret_nonce, secret_auth_tag, secret_version, secret_key_id
    from private.user_mcp_servers
    where id = ${serverId}::uuid and user_id = ${userId}
    limit 1
  `;
  if (!rows[0]) throw notFound();
  return rows[0];
}

function authFor(userId: number, row: SecretRow): McpAuth {
  if (row.auth_type === "none") return { type: "none" };
  if (row.auth_type !== "api_key" || !row.secret_ciphertext || !row.secret_nonce || !row.secret_auth_tag || !row.secret_key_id) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "এই সংযোগের ধরন এখনো সমর্থিত নয়।" });
  }
  const key = getEncryptionKey(row.secret_key_id);
  try {
    const apiKey = decryptMcpSecret(
      { ciphertext: row.secret_ciphertext, nonce: row.secret_nonce, authTag: row.secret_auth_tag, version: row.secret_version ?? undefined },
      key,
      { userId, serverId: row.id },
    );
    return { type: "api_key", apiKey };
  } finally {
    key.fill(0);
  }
}

export async function listUserMcpServers(userId: number) {
  const rows = await getSql()<McpServerRow[]>`
    select id, name, server_url, auth_type, secret_hint, enabled, status, tools_snapshot, last_tested_at, last_error_code, created_at
    from private.user_mcp_servers
    where user_id = ${userId}
    order by created_at desc
  `;
  return rows.map(toPublicMcpServer);
}

export async function addUserMcpServer(
  userId: number,
  input: { name: string; url: string; authType: "none" | "api_key"; apiKey?: string },
) {
  const name = normalizeMcpServerName(input.name);
  const serverUrl = parseMcpServerUrl(input.url).href;
  const apiKey = input.authType === "api_key" ? input.apiKey?.trim() : undefined;
  if (input.authType === "api_key" && !apiKey) throw Object.assign(new Error("mcp_api_key_required"), { code: "MCP_API_KEY_REQUIRED" });
  if (apiKey) { const probe = getEncryptionKey(); probe.fill(0); }

  const counted = await getSql()<{ total: number }[]>`select count(*)::int as total from private.user_mcp_servers where user_id = ${userId}`;
  if ((counted[0]?.total ?? 0) >= MAX_MCP_SERVERS_PER_USER) throw Object.assign(new Error("mcp_limit_reached"), { code: "MCP_LIMIT_REACHED" });

  await consumeConnectorAttempt(userId);
  const auth: McpAuth = apiKey ? { type: "api_key", apiKey } : { type: "none" };
  let listed: Awaited<ReturnType<typeof mcpListTools>>;
  try {
    listed = await mcpListTools({ url: serverUrl, auth });
  } catch (error) {
    await logConnectorAudit(userId, null, "validate", { ok: false, reason: "MCP_VERIFICATION_FAILED" });
    throw error;
  }

  const serverId = randomUUID();
  let sealed: EncryptedMcpSecret | null = null;
  if (apiKey) {
    const key = getEncryptionKey();
    try { sealed = encryptMcpSecret(apiKey, key, activeEncryptionKeyId(), { userId, serverId }); }
    finally { key.fill(0); }
  }
  const tools = fitToolSnapshot(listed.tools);
  try {
    const created = await getSql().begin(async tx => {
      const rows = await tx<McpServerRow[]>`
        insert into private.user_mcp_servers
          (id, user_id, name, server_url, auth_type, secret_ciphertext, secret_nonce, secret_auth_tag, secret_hint,
           secret_version, secret_key_id, status, tools_snapshot, tools_hash, last_tested_at)
        values
          (${serverId}::uuid, ${userId}, ${name}, ${serverUrl}, ${apiKey ? "api_key" : "none"},
           ${sealed?.ciphertext ?? null}, ${sealed?.nonce ?? null}, ${sealed?.authTag ?? null}, ${apiKey ? apiKey.slice(-4) : null},
           ${sealed?.version ?? null}, ${sealed?.keyId ?? null}, 'connected', ${JSON.stringify(tools)}::jsonb, ${listed.toolsHash}, now())
        returning id, name, server_url, auth_type, secret_hint, enabled, status, tools_snapshot, last_tested_at, last_error_code, created_at
      `;
      await tx`
        insert into private.user_connector_audit_log (user_id, provider, action, metadata, created_at)
        values (${userId}, ${null}, 'add', ${JSON.stringify(sanitizeConnectorAuditMetadata({ keyVersion: sealed ? 2 : 1, reason: "MCP_SERVER_ADDED" }))}::jsonb, now())
      `;
      return rows[0];
    });
    if (!created) throw new Error("mcp_insert_failed");
    return toPublicMcpServer(created);
  } catch (error) {
    if ((error as { code?: string })?.code === "23505") throw Object.assign(new Error("mcp_already_connected"), { code: "MCP_ALREADY_CONNECTED" });
    throw error;
  }
}

export async function removeUserMcpServer(userId: number, serverId: string) {
  if (!UUID_PATTERN.test(serverId)) throw notFound();
  const removed = await getSql().begin(async tx => {
    const rows = await tx<{ id: string }[]>`delete from private.user_mcp_servers where id = ${serverId}::uuid and user_id = ${userId} returning id`;
    if (!rows[0]) return false;
    await tx`
      insert into private.user_connector_audit_log (user_id, provider, action, metadata, created_at)
      values (${userId}, ${null}, 'disconnect', ${JSON.stringify(sanitizeConnectorAuditMetadata({ reason: "MCP_SERVER_REMOVED" }))}::jsonb, now())
    `;
    return true;
  });
  if (!removed) throw notFound();
  return { removed: true as const };
}

export async function setUserMcpServerEnabled(userId: number, serverId: string, enabled: boolean) {
  if (!UUID_PATTERN.test(serverId)) throw notFound();
  const rows = await getSql()<McpServerRow[]>`
    update private.user_mcp_servers set enabled = ${enabled}, updated_at = now()
    where id = ${serverId}::uuid and user_id = ${userId}
    returning id, name, server_url, auth_type, secret_hint, enabled, status, tools_snapshot, last_tested_at, last_error_code, created_at
  `;
  if (!rows[0]) throw notFound();
  return toPublicMcpServer(rows[0]);
}

/** Re-reads the server's tool list. A failure marks the server degraded (or needs_auth) and is rethrown. */
export async function refreshUserMcpServer(userId: number, serverId: string) {
  const row = await loadSecretRow(userId, serverId);
  await consumeConnectorAttempt(userId);
  const auth = authFor(userId, row);
  let listed: Awaited<ReturnType<typeof mcpListTools>>;
  try {
    listed = await mcpListTools({ url: row.server_url, auth });
  } catch (error) {
    const code = errorCodeOf(error);
    await getSql()`
      update private.user_mcp_servers
      set status = ${code === "mcp-auth" ? "needs_auth" : "degraded"}, last_error_code = ${code}, last_tested_at = now(), updated_at = now()
      where id = ${serverId}::uuid and user_id = ${userId}
    `;
    await logConnectorAudit(userId, null, "test", { ok: false, reason: "MCP_TEST_FAILED" });
    throw error;
  }
  const rows = await getSql()<McpServerRow[]>`
    update private.user_mcp_servers
    set status = 'connected', tools_snapshot = ${JSON.stringify(fitToolSnapshot(listed.tools))}::jsonb, tools_hash = ${listed.toolsHash},
        last_tested_at = now(), last_error_code = null, updated_at = now()
    where id = ${serverId}::uuid and user_id = ${userId}
    returning id, name, server_url, auth_type, secret_hint, enabled, status, tools_snapshot, last_tested_at, last_error_code, created_at
  `;
  await logConnectorAudit(userId, null, "test", { ok: true });
  if (!rows[0]) throw notFound();
  return toPublicMcpServer(rows[0]);
}

/** For the future agent loop: tools of the user's connected and enabled servers. Descriptions are untrusted text. */
export async function listEnabledUserMcpTools(userId: number) {
  const rows = await getSql()<{ id: string; name: string; tools_snapshot: unknown }[]>`
    select id, name, tools_snapshot from private.user_mcp_servers
    where user_id = ${userId} and enabled and status = 'connected'
    order by created_at
  `;
  return rows.map(row => ({ serverId: row.id, serverName: row.name, tools: Array.isArray(row.tools_snapshot) ? (row.tools_snapshot as McpTool[]) : [] }));
}

export async function callUserMcpTool(userId: number, serverId: string, toolName: string, args: unknown, signal?: AbortSignal) {
  const row = await loadSecretRow(userId, serverId);
  if (!row.enabled || row.status !== "connected") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "এই MCP সার্ভারটি এখন সক্রিয় নয়।" });
  const tools = Array.isArray(row.tools_snapshot) ? (row.tools_snapshot as McpTool[]) : [];
  const tool = tools.find(candidate => candidate.name === toolName);
  if (!tool) throw new TRPCError({ code: "NOT_FOUND", message: "টুলটি পাওয়া যায়নি।" });
  return mcpCallTool({ url: row.server_url, auth: authFor(userId, row) }, tool, args, { signal });
}
