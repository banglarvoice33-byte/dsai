-- Allow owner-scoped Perplexity BYOK. The user pays Perplexity directly; DSAI funds nothing.
-- Adds a one-time standing billing consent timestamp so WorkDesk can auto-select a connected key
-- without a per-request prompt, while the per-task consent invariant stays enforced.
BEGIN;

ALTER TABLE private.user_connector_credentials
  DROP CONSTRAINT IF EXISTS user_connector_credentials_provider_check;
ALTER TABLE private.user_connector_credentials
  ADD CONSTRAINT user_connector_credentials_provider_check
  CHECK (provider IN ('openrouter', 'gemini', 'openai', 'anthropic', 'groq', 'xai', 'perplexity'));

ALTER TABLE private.user_connector_credentials
  ADD COLUMN IF NOT EXISTS billing_consent_at timestamptz;
COMMENT ON COLUMN private.user_connector_credentials.billing_consent_at IS
  'Timestamp of the key owner one-time standing consent that usage of this key is billed to the owner provider account.';

ALTER TABLE private.workdesk_text_tasks
  DROP CONSTRAINT IF EXISTS workdesk_text_tasks_requested_provider_check;
ALTER TABLE private.workdesk_text_tasks
  ADD CONSTRAINT workdesk_text_tasks_requested_provider_check
  CHECK (requested_provider IS NULL OR requested_provider IN ('openrouter', 'gemini', 'openai', 'anthropic', 'groq', 'perplexity'));

ALTER TABLE private.workdesk_text_tasks
  DROP CONSTRAINT IF EXISTS workdesk_text_tasks_provider_consent_check;
ALTER TABLE private.workdesk_text_tasks
  ADD CONSTRAINT workdesk_text_tasks_provider_consent_check
  CHECK (
    CASE
      WHEN requested_provider IN ('gemini', 'openai', 'anthropic', 'groq', 'perplexity')
        THEN provider_consent_at IS NOT NULL
      ELSE provider_consent_at IS NULL
    END
  );

COMMIT;
