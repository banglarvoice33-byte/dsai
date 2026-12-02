-- Add Mistral as an owner-funded BYOK connector for WorkDesk.
-- Mistral Free mode does not include API usage; no platform credential or free route is enabled.
-- Existing tasks and connector secrets are not rewritten by this forward-only allowlist change.
BEGIN;

ALTER TABLE private.user_connector_credentials
  DROP CONSTRAINT IF EXISTS user_connector_credentials_provider_check;
ALTER TABLE private.user_connector_credentials
  ADD CONSTRAINT user_connector_credentials_provider_check
  CHECK (provider IN ('openrouter', 'gemini', 'openai', 'anthropic', 'groq', 'mistral', 'xai'));

ALTER TABLE private.workdesk_text_tasks
  DROP CONSTRAINT IF EXISTS workdesk_text_tasks_requested_provider_check;
ALTER TABLE private.workdesk_text_tasks
  ADD CONSTRAINT workdesk_text_tasks_requested_provider_check
  CHECK (requested_provider IS NULL OR requested_provider IN ('openrouter', 'gemini', 'openai', 'anthropic', 'groq', 'mistral'));

ALTER TABLE private.workdesk_text_tasks
  DROP CONSTRAINT IF EXISTS workdesk_text_tasks_provider_consent_check;
ALTER TABLE private.workdesk_text_tasks
  ADD CONSTRAINT workdesk_text_tasks_provider_consent_check
  CHECK (
    CASE
      WHEN requested_provider IN ('gemini', 'openai', 'anthropic', 'groq', 'mistral')
        THEN provider_consent_at IS NOT NULL
      ELSE provider_consent_at IS NULL
    END
  );

COMMENT ON COLUMN private.workdesk_text_tasks.provider_consent_at IS
  'Timestamp of explicit per-task consent for user-funded Gemini, OpenAI, Anthropic, Groq, or Mistral API usage. The user pays the provider directly; DSAI does not fund these requests.';

COMMIT;
