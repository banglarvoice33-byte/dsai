# Lead Composer and CRM

## Purpose and primary user job
Compose localized lead outreach and manage a lead pipeline with follow-up activities. UI route: `/lead-composer`.

## Roles
Authenticated member manages own lead records and activities; admin can inspect aggregate CRM/follow-up status. Row ownership must be enforced at database and service layers.

## Data model
Public `lead_records`, `lead_activities`; lead AI quota/usage and entitlement tables. Fields observed include lead lifecycle status enum: new, qualified, contacted, interested, converted, lost. Full field inventory and constraints must be exported from live catalog.

## API endpoints
tRPC `lead.preview`, `lead.compose`, `lead.list`, `lead.save`, `lead.update`, `lead.activities`. Admin operations snapshot exposes CRM aggregate and follow-up counters.

## UI screens and states
Lead composer form, generated draft preview, lead list, status filters, lead detail, activity timeline, follow-up status and export. States: empty, generating, saved, validation error, quota, provider error and offline.

## Permissions and validation
Protected procedures, owner-scoped CRUD, validated email/phone/market/language/audience fields, safe status transitions and daily AI quota. Validate user-supplied data; do not send outreach automatically unless a separate confirmed send action exists.

## Error handling
Preserve form input on error; distinguish invalid contact data, quota, provider unavailable and save conflict. AI output is a draft, not a sent message.

## Audit and analytics
Create/update/status transition, AI compose request/outcome, follow-up create/complete and export. Avoid recording private lead details in analytics.

## Connector/agent dependencies
Lead agent/action-plan generation and multilingual composition. Email/CRM connector sync is not assumed; verify before presenting sync status.

## Acceptance criteria
- Cross-user CRM records are inaccessible.
- Draft generation does not send messages.
- Duplicate save/retry is idempotent.
- Status and follow-up timeline reconcile with DB.
- Exports include only authorized rows and are tested for PII handling.
