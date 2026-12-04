-- Adds the key-version columns the MCP storage layer needs and tightens the secret shape check.
-- Safe to apply before any row exists: nothing wrote to this table before the storage layer was added.
ALTER TABLE private.user_mcp_servers
  ADD COLUMN IF NOT EXISTS secret_version smallint,
  ADD COLUMN IF NOT EXISTS secret_key_id text;

ALTER TABLE private.user_mcp_servers DROP CONSTRAINT IF EXISTS user_mcp_servers_secret_shape;
ALTER TABLE private.user_mcp_servers ADD CONSTRAINT user_mcp_servers_secret_shape CHECK (
  (auth_type = 'none'
    AND secret_ciphertext IS NULL AND secret_nonce IS NULL AND secret_auth_tag IS NULL AND secret_hint IS NULL
    AND secret_version IS NULL AND secret_key_id IS NULL)
  OR
  (auth_type <> 'none'
    AND length(secret_ciphertext) BETWEEN 16 AND 8192
    AND length(secret_nonce) = 16
    AND length(secret_auth_tag) = 24
    AND secret_version = 2
    AND length(secret_key_id) BETWEEN 1 AND 64)
);
