-- Remote MCP servers that a signed-in user connects to Work Desk.
-- Server-only storage: secrets use the same AES-256-GCM envelope as private.user_connector_credentials
-- and are never readable through client roles.
CREATE TABLE IF NOT EXISTS private.user_mcp_servers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  server_url text NOT NULL CHECK (length(server_url) BETWEEN 12 AND 2048 AND server_url LIKE 'https://%'),
  transport text NOT NULL DEFAULT 'streamable_http' CHECK (transport IN ('streamable_http')),
  auth_type text NOT NULL DEFAULT 'none' CHECK (auth_type IN ('none', 'api_key', 'oauth')),
  secret_ciphertext text,
  secret_nonce text,
  secret_auth_tag text,
  secret_hint varchar(4),
  enabled boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'connected', 'degraded', 'needs_auth')),
  tools_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  tools_hash text,
  last_tested_at timestamptz,
  last_error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_mcp_servers_user_url_unique UNIQUE (user_id, server_url),
  CONSTRAINT user_mcp_servers_tools_snapshot_size CHECK (octet_length(tools_snapshot::text) <= 262144),
  CONSTRAINT user_mcp_servers_secret_shape CHECK (
    (auth_type = 'none'
      AND secret_ciphertext IS NULL AND secret_nonce IS NULL AND secret_auth_tag IS NULL AND secret_hint IS NULL)
    OR
    (auth_type <> 'none'
      AND length(secret_ciphertext) BETWEEN 16 AND 8192
      AND length(secret_nonce) = 16
      AND length(secret_auth_tag) = 24)
  )
);

CREATE INDEX IF NOT EXISTS user_mcp_servers_user_updated_idx
  ON private.user_mcp_servers (user_id, updated_at DESC);

ALTER TABLE private.user_mcp_servers ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.user_mcp_servers FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.user_mcp_servers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.user_mcp_servers TO service_role;

COMMENT ON TABLE private.user_mcp_servers IS
  'Server-only per-user remote MCP server registrations. Secret payload is AES-256-GCM encrypted; never expose ciphertext or plaintext through client APIs.';
