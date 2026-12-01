# Billing and Usage

## Purpose
Track usage, provider attribution, plan limits and signed billing event receipts.

## Verified implementation
- `POST /api/billing/webhook` accepts raw JSON up to 256 KiB.
- Signature header: `stripe-signature` or `x-billing-signature`.
- HMAC SHA-256 verification uses `BILLING_WEBHOOK_SECRET`, a 300-second timestamp tolerance and timing-safe comparison.
- Event identity requires `id` and `type`.
- Receipt is stored through `recordBillingWebhookReceipt`; duplicate receipt returns HTTP 200, new receipt HTTP 202.
- Router has `workDesk.usage` (protected) and `admin.operations.snapshot`; usage records include provider/model attribution.
- Plans and entitlements are stored in `user_plans`, `student_pro_entitlements`, `student_pro_usage_counters` and service-specific quota tables.

## Important limitation
The inspected code proves a Stripe-compatible signed webhook receipt endpoint. It does **not** prove checkout, subscription lifecycle, invoice settlement, refund processing, customer portal or a complete paid billing UI. Do not label this as a complete billing integration.

## UI requirements
Show actual plan and usage data; clearly distinguish platform-free allowance from user-owned API key/provider billing. Require explicit provider billing consent for Gemini path. Never silently switch to a paid provider. Display unavailable/unverified instead of estimated costs where evidence is missing.

## Permissions and audit
Webhook requires valid signature; deduplicate event IDs. Usage views are owner-scoped; admin snapshots are admin-only. Do not expose raw billing payloads or secrets.

## Acceptance criteria
Correct duplicate handling; valid signature and timestamp checks; clear no-paid-fallback policy; accurate quota and provider attribution; no invented invoices or payment controls.


## Environment
The webhook secret variable is `BILLING_WEBHOOK_SECRET`; only its name is documented. Secret values must never be copied into docs, UI or logs.


## Provider billing policy
OpenRouter Free route is the intended no-paid-fallback path. Gemini is account-dependent and requires explicit consent before a task is executed. OpenAI and xAI connectors are classified as paid and disabled for Work Desk execution. UI must clearly state that a user's provider API key may incur charges on the provider account.
