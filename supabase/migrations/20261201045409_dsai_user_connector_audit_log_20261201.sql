-- Append-only audit trail for user-owned connector credential lifecycle events.
-- Secrets and key material must never be written to this table.
CREATE TABLE IF NOT EXISTS private.user_connector_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider text CHECK (provider IS NULL OR provider IN ('openrouter', 'gemini', 'openai', 'xai')),
  action text NOT NULL CHECK (action IN ('add', 'validate', 'rotate', 'disconnect', 'test')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_connector_audit_log_owner_created_idx
  ON private.user_connector_audit_log (user_id, created_at DESC, id DESC);

ALTER TABLE private.user_connector_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.user_connector_audit_log FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.user_connector_audit_log FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO service_role;
GRANT INSERT, SELECT ON TABLE private.user_connector_audit_log TO service_role;
GRANT USAGE, SELECT ON SEQUENCE private.user_connector_audit_log_id_seq TO service_role;

COMMENT ON TABLE private.user_connector_audit_log IS
  'Append-only server-side audit events for user connector lifecycle actions; metadata must exclude plaintext credentials, tokens, and secret material.';
