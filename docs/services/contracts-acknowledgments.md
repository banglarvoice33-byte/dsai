# Contract Acknowledgments

## Purpose
Create a document snapshot and a recipient confirmation link; allow recipient to view and acknowledge it.

## Data model
Private `contract_acknowledgments` and `contract_acknowledgment_events`.

## Verified tRPC procedures
- `contractAcknowledgment.status` — protected query.
- `contractAcknowledgment.create` — protected mutation; title 1–240, body 1–30,000, recipient name 2–160 and valid email.
- `contractAcknowledgment.list` — protected query, owner-scoped.
- `contractAcknowledgment.open` — public mutation with 43–64 character token.
- `contractAcknowledgment.markViewed` — public mutation with token.
- `contractAcknowledgment.confirm` — public mutation with token and acknowledgment name 2–160.

## UI
Owner list/create; public recipient confirmation page; pending/viewed/acknowledged/expired states; document snapshot/hash and event history. Public token must be treated as a bearer capability and never exposed in analytics.

## Permissions and safety
Creation/list are owner-protected. Public actions require high-entropy token and server-side expiry/state checks. Do not represent this as legally qualified e-signature unless legal and technical requirements are separately verified.

## Audit/analytics
Use acknowledgment event records and immutable document SHA-256. Avoid recipient email/name in analytics.

## Acceptance criteria
Token cannot access other records; expiry/state transitions enforced; confirmation is explicit; accessible document review; no false legal assurance.
