-- Backfill missing usage observations for completed Work Desk tasks.
-- These are reconciliation records, not fabricated provider metrics.

INSERT INTO private.workdesk_usage_events (
  user_id,
  task_id,
  provider,
  upstream_provider,
  provider_request_id,
  model,
  input_tokens,
  output_tokens,
  total_tokens,
  provider_cost_usd,
  billing_scope,
  reported,
  usage_json,
  created_at
)
SELECT
  task.user_id,
  task.id,
  task.provider,
  NULL,
  NULL,
  task.model,
  NULL,
  NULL,
  NULL,
  NULL,
  CASE
    WHEN task.requested_provider IS NOT NULL THEN 'byok'
    ELSE 'platform'
  END,
  FALSE,
  COALESCE(task.usage_json, '{}'::jsonb),
  task.completed_at
FROM private.workdesk_text_tasks AS task
WHERE task.status = 'completed'
  AND task.provider_outcome_status = 'response_received'
  AND NOT EXISTS (
    SELECT 1
    FROM private.workdesk_usage_events AS event
    WHERE event.task_id = task.id
      AND event.user_id = task.user_id
  )
ON CONFLICT (task_id) DO NOTHING;
