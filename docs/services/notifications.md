# Notifications

## Discovery status
No durable notification inbox table, notification router or verified email/SMS/push delivery integration was identified in the inspected database catalog and tRPC router.

## Safe current behavior
Do not render a notification bell with fabricated counts or pretend that task events are user notifications. Work Desk task/conversation history and operational task status are the verified user-facing activity surfaces.

## Required future contract
If notifications are introduced, define:
- owner/workspace recipient and permission boundary;
- event type, resource reference, read state, created/expiry timestamps;
- deduplication/idempotency key;
- delivery channel, consent, provider status and retry policy;
- retention/deletion semantics and audit record;
- preferences and quiet hours;
- accessible inbox, unread count and empty/error/offline states.

## Acceptance criteria
Every notification corresponds to a persisted event; no secret/PII in payload previews; read/unread changes are owner-scoped and idempotent; delivery failure is distinct from task failure.
