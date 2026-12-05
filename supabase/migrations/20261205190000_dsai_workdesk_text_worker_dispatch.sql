-- Dispatch the existing durable Work Desk worker immediately after a task is queued.
-- The one-minute pg_cron schedule remains the recovery path if this dispatch cannot enqueue.
BEGIN;

CREATE OR REPLACE FUNCTION private.dispatch_workdesk_text_worker()
RETURNS bigint
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  WITH signing_material AS (
    SELECT
      extract(epoch FROM clock_timestamp())::bigint::text AS request_timestamp,
      decrypted_secret
    FROM vault.decrypted_secrets
    WHERE name = 'workdesk_worker_auth'
      AND length(decrypted_secret) >= 32
    LIMIT 1
  ),
  signed_request AS (
    SELECT
      request_timestamp,
      encode(
        extensions.hmac(
          convert_to(
            request_timestamp || '.GET./api/scheduled/processDocumentTasks',
            'UTF8'
          ),
          convert_to(decrypted_secret, 'UTF8'),
          'sha256'
        ),
        'hex'
      ) AS request_signature
    FROM signing_material
  )
  SELECT net.http_get(
    url := 'https://dsai-hub.vercel.app/api/scheduled/processDocumentTasks',
    headers := jsonb_build_object(
      'x-dsai-timestamp', request_timestamp,
      'x-dsai-signature', request_signature
    ),
    timeout_milliseconds := 55000
  )
  FROM signed_request;
$function$;

REVOKE ALL ON FUNCTION private.dispatch_workdesk_text_worker() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.dispatch_workdesk_text_worker() TO service_role;

COMMENT ON FUNCTION private.dispatch_workdesk_text_worker() IS
  'Enqueues one authenticated request to the existing Work Desk worker. Uses the Vault-only workdesk_worker_auth secret and a timestamp-bound HMAC; returns only the pg_net request ID.';

COMMIT;
