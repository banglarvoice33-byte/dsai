# Billing, Plans and Usage

## Purpose and primary user job
Explain available plans and usage limits; meter AI, image, Work Desk, storage and scholarship-related usage; process supported payment webhooks without unexpected charges.

## Roles
Public users read plan information. Members view their own usage/entitlements. Admins view payment/usage operations. Paid features must never be enabled solely by a client claim.

## Data model
Public `user_plans`, `usage_counters`, `usage_logs`, `ai_usage_logs`, `inference_usage`, `image_generation_usage`, `student_pro_entitlements`, `student_pro_usage_counters`, `billing_webhook_events`; private provider quota tables. `v_daily_cost` is a view and needs separate security review.

## API endpoints
Direct `POST /api/billing/webhook`; usage reads via `workDesk.usage`, scholarship status/consume and admin operations snapshot. Complete checkout/subscription/customer portal APIs are not established by the inspected route inventory.

## UI screens and states
Plans, quota indicator, usage history, payment/admin panel and webhook status. Distinguish free, paid, BYOK, account-dependent provider quota and estimated cost. No fake checkout or payment success state.

## Permissions and validation
Server verifies webhook signature, event idempotency, amount/currency/provider and plan transitions. User reads own usage only; admin operations require admin. No paid activation without explicit owner approval and a verified provider.

## Error handling
Webhook retries are idempotent; invalid signature is rejected; reconciliation failures are visible to operators. Do not show payment success before provider confirmation.

## Audit and analytics
Webhook event ID, provider, status, plan change, quota reservation/refund and request correlation; no payment secrets or full card data.

## Connector/agent dependencies
Provider pricing and BYOK account billing. Never use a paid provider as silent fallback for free mode.

## Acceptance criteria
- Duplicate webhook delivery has one effective outcome.
- Usage, reservations, refunds and provider attribution reconcile.
- Member cannot alter plan/quota client-side.
- UI clearly labels estimates and third-party billing.
- Payment flows remain disabled unless implemented and verified end-to-end.
