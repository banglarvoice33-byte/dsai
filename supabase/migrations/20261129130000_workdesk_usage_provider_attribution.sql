-- Persist the actual upstream route separately from the DSAI connector.
-- For OpenRouter, this is the provider company returned by OpenRouter's response.
-- Keep request IDs for provider-side usage reconciliation; neither value is a user bill.
BEGIN;

ALTER TABLE private.workdesk_usage_events
  ADD COLUMN IF NOT EXISTS upstream_provider TEXT,
  ADD COLUMN IF NOT EXISTS provider_request_id TEXT;

COMMENT ON COLUMN private.workdesk_usage_events.upstream_provider IS
  'Actual upstream provider reported by the gateway, distinct from the DSAI connector name.';
COMMENT ON COLUMN private.workdesk_usage_events.provider_request_id IS
  'Opaque upstream generation/request identifier for support and usage reconciliation.';

COMMIT;
