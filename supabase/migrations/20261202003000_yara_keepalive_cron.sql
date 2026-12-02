-- Keep the Render Free YARA service warm with a bounded readiness probe.
-- This is best-effort mitigation for idle spin-down, not an availability SLA.
-- The endpoint is intentionally unauthenticated and returns only minimal readiness state.
-- Reconcile by job name so an already-applied/manual keepalive is updated, never duplicated.
DO $$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid INTO existing_job_id
  FROM cron.job
  WHERE jobname = 'dsai-yara-keepalive'
  LIMIT 1;

  IF existing_job_id IS NULL THEN
    PERFORM cron.schedule(
      'dsai-yara-keepalive',
      '*/10 * * * *',
      $job$
        SELECT net.http_get(
          url := 'https://dsai-yara-free.onrender.com/readyz',
          timeout_milliseconds := 60000
        ) AS request_id;
      $job$
    );
  ELSE
    PERFORM cron.alter_job(
      existing_job_id,
      schedule := '*/10 * * * *',
      command := $job$
        SELECT net.http_get(
          url := 'https://dsai-yara-free.onrender.com/readyz',
          timeout_milliseconds := 60000
        ) AS request_id;
      $job$,
      active := true
    );
  END IF;
END
$$;
