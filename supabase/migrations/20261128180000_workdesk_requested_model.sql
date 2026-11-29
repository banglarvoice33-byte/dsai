-- Persist the explicitly selected OpenRouter Free model on each durable WorkDesk task.
-- This is additive and does not change existing task behavior; existing rows remain NULL.
BEGIN;

ALTER TABLE private.workdesk_text_tasks
  ADD COLUMN IF NOT EXISTS requested_model TEXT;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'workdesk_text_tasks_requested_model_free_check'
      AND conrelid = 'private.workdesk_text_tasks'::regclass
  ) THEN
    ALTER TABLE private.workdesk_text_tasks
      ADD CONSTRAINT workdesk_text_tasks_requested_model_free_check
      CHECK (
        requested_model IS NULL
        OR (
          char_length(requested_model) BETWEEN 1 AND 160
          AND requested_model LIKE '%:free'
        )
      ) NOT VALID;
  END IF;
END;
$migration$;

ALTER TABLE private.workdesk_text_tasks
  VALIDATE CONSTRAINT workdesk_text_tasks_requested_model_free_check;

COMMENT ON COLUMN private.workdesk_text_tasks.requested_model IS
  'Exact OpenRouter model ID selected by the owner; only verified :free text models are accepted by the server.';

COMMIT;
