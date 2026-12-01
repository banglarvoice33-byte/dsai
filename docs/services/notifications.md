# Notifications

## Discovery status
A single admin-only owner-notification procedure is verified. No durable user notification inbox table, read/unread state or verified user email/SMS/push delivery integration was identified.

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

## Verified owner notification API
- `system.notifyOwner` — admin-only mutation; accepts title (1–1,200 chars) and content (1–20,000 chars).
- Sends a POST to the configured Manus Notification Service using the server-held Forge API key.
- Returns `success: true/false`; upstream non-2xx/network failure returns false. Missing service URL/key raises a server error.
- No durable notification record or user-facing inbox is created by this handler.
