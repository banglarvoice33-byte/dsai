-- Keep the Render Free YARA service warm with a bounded readiness probe.
-- This is best-effort mitigation for idle spin-down, not an availability SLA.
-- The endpoint is intentionally unauthenticated and returns only minimal readiness state.
-- pg_cron and pg_net are already enabled in the production Supabase project.

SELECT cron.schedule(
  'dsai-yara-keepalive',
  '*/10 * * * *',
  $job$
    SELECT net.http_get(
      url := 'https://dsai-yara-free.onrender.com/readyz',
      timeout_milliseconds := 60000
    ) AS request_id;
  $job$
);
