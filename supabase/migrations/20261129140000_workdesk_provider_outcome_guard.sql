-- Persist the provider execution outcome independently of task presentation status.
-- A failed task may still have caused billable upstream work. Only tasks proven
-- not to have started a provider request are eligible for an automatic/manual replay.
BEGIN;

ALTER TABLE private.workdesk_text_tasks
  ADD COLUMN IF NOT EXISTS provider_outcome_status TEXT NOT NULL DEFAULT 'not_started'
    CHECK (provider_outcome_status IN ('not_started', 'in_flight', 'unknown', 'response_received'));

-- Existing failed/running rows cannot safely be assumed replayable. Backfill
-- conservatively; completed rows have a durable successful provider outcome.
UPDATE private.workdesk_text_tasks
SET provider_outcome_status = CASE
  WHEN status = 'completed' THEN 'response_received'
  WHEN status = 'running' THEN 'unknown'
  WHEN status = 'failed' THEN
    CASE
      WHEN provider_charge_status = 'not_submitted' THEN 'not_started'
      ELSE 'unknown'
    END
  ELSE 'not_started'
END;

CREATE INDEX IF NOT EXISTS workdesk_text_tasks_retry_safe_idx
  ON private.workdesk_text_tasks (user_id, status, provider_outcome_status, created_at DESC)
  WHERE status = 'failed';

COMMENT ON COLUMN private.workdesk_text_tasks.provider_outcome_status IS
  'Durable inference outcome guard. Only not_started is replayable; unknown and response_received require reconciliation to prevent duplicate provider spend.';

COMMIT;
