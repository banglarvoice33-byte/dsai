-- Extend owner-scoped WorkDesk BYOK to OpenAI, Anthropic, and Groq.
-- This migration only changes database allowlists and consent invariants.
-- It does not create platform credentials or enable platform-funded provider usage.
BEGIN;

ALTER TABLE private.user_connector_credentials
  DROP CONSTRAINT IF EXISTS user_connector_credentials_provider_check;
ALTER TABLE private.user_connector_credentials
  ADD CONSTRAINT user_connector_credentials_provider_check
  CHECK (provider IN ('openrouter', 'gemini', 'openai', 'anthropic', 'groq', 'xai'));

ALTER TABLE private.workdesk_text_tasks
  DROP CONSTRAINT IF EXISTS workdesk_text_tasks_requested_provider_check;
ALTER TABLE private.workdesk_text_tasks
  ADD CONSTRAINT workdesk_text_tasks_requested_provider_check
  CHECK (requested_provider IS NULL OR requested_provider IN ('openrouter', 'gemini', 'openai', 'anthropic', 'groq'));

ALTER TABLE private.workdesk_text_tasks
  DROP CONSTRAINT IF EXISTS workdesk_text_tasks_provider_consent_check;
ALTER TABLE private.workdesk_text_tasks
  ADD CONSTRAINT workdesk_text_tasks_provider_consent_check
  CHECK (
    CASE
      WHEN requested_provider IN ('gemini', 'openai', 'anthropic', 'groq')
        THEN provider_consent_at IS NOT NULL
      ELSE provider_consent_at IS NULL
    END
  );

COMMENT ON COLUMN private.workdesk_text_tasks.provider_consent_at IS
  'Timestamp of explicit per-task consent for user-funded Gemini, OpenAI, Anthropic, or Groq API usage. The user pays the provider directly; DSAI does not fund these requests.';


ALTER TABLE private.workdesk_text_tasks
  ADD COLUMN IF NOT EXISTS provider_age_confirmed_at timestamptz;

ALTER TABLE private.workdesk_text_tasks
  DROP CONSTRAINT IF EXISTS workdesk_text_tasks_groq_age_confirmation_check;
ALTER TABLE private.workdesk_text_tasks
  ADD CONSTRAINT workdesk_text_tasks_groq_age_confirmation_check
  CHECK (requested_provider IS DISTINCT FROM 'groq' OR provider_age_confirmed_at IS NOT NULL);

COMMENT ON COLUMN private.workdesk_text_tasks.provider_age_confirmed_at IS
  'Timestamp of explicit 18+ eligibility attestation required by Groq Cloud Services before each Groq WorkDesk task.';

COMMIT;
