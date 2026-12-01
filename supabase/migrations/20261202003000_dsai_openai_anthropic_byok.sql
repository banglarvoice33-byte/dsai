-- Extend owner-scoped WorkDesk BYOK to OpenAI and Anthropic.
-- This migration only changes database allowlists and consent invariants.
-- It does not create platform credentials or enable platform-funded provider usage.
BEGIN;

ALTER TABLE private.user_connector_credentials
  DROP CONSTRAINT IF EXISTS user_connector_credentials_provider_check;
ALTER TABLE private.user_connector_credentials
  ADD CONSTRAINT user_connector_credentials_provider_check
  CHECK (provider IN ('openrouter', 'gemini', 'openai', 'anthropic', 'xai'));

ALTER TABLE private.workdesk_text_tasks
  DROP CONSTRAINT IF EXISTS workdesk_text_tasks_requested_provider_check;
ALTER TABLE private.workdesk_text_tasks
  ADD CONSTRAINT workdesk_text_tasks_requested_provider_check
  CHECK (requested_provider IS NULL OR requested_provider IN ('openrouter', 'gemini', 'openai', 'anthropic'));

ALTER TABLE private.workdesk_text_tasks
  DROP CONSTRAINT IF EXISTS workdesk_text_tasks_provider_consent_check;
ALTER TABLE private.workdesk_text_tasks
  ADD CONSTRAINT workdesk_text_tasks_provider_consent_check
  CHECK (
    (
      requested_provider IN ('gemini', 'openai', 'anthropic')
      AND provider_consent_at IS NOT NULL
    )
    OR (
      (requested_provider IS NULL OR requested_provider NOT IN ('gemini', 'openai', 'anthropic'))
      AND provider_consent_at IS NULL
    )
  );

COMMENT ON COLUMN private.workdesk_text_tasks.provider_consent_at IS
  'Timestamp of explicit per-task consent for user-funded Gemini, OpenAI, or Anthropic API usage. The user pays the provider directly; DSAI does not fund these requests.';

COMMIT;
