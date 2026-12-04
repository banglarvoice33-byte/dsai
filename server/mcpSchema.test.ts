import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  fileURLToPath(new URL("../supabase/migrations/20261203173000_dsai_user_mcp_servers.sql", import.meta.url)),
  "utf8",
);

describe("user MCP server storage migration", () => {
  it("keeps the table server-only with forced row level security", () => {
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS private.user_mcp_servers");
    expect(migration).toContain("ALTER TABLE private.user_mcp_servers ENABLE ROW LEVEL SECURITY;");
    expect(migration).toContain("ALTER TABLE private.user_mcp_servers FORCE ROW LEVEL SECURITY;");
    expect(migration).toContain("REVOKE ALL ON TABLE private.user_mcp_servers FROM PUBLIC, anon, authenticated;");
    expect(migration).toContain("TO service_role;");
    expect(migration).not.toMatch(/GRANT[^;]*\bTO\b[^;]*\b(anon|authenticated|PUBLIC)\b/i);
  });

  it("only accepts https addresses, one transport and bounded secrets", () => {
    expect(migration).toContain("server_url LIKE 'https://%'");
    expect(migration).toContain("transport IN ('streamable_http')");
    expect(migration).toContain("auth_type IN ('none', 'api_key', 'oauth')");
    expect(migration).toContain("length(secret_nonce) = 16");
    expect(migration).toContain("length(secret_auth_tag) = 24");
    expect(migration).toContain("octet_length(tools_snapshot::text) <= 262144");
  });

  it("removes a user's servers when the account is deleted", () => {
    expect(migration).toContain("REFERENCES public.users(id) ON DELETE CASCADE");
  });
});
