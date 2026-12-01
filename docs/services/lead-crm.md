# Lead Composer and CRM

## Purpose
Lead record management, follow-up workflow and activity history.

## Route
`/lead-composer` is a member route under current route access rules.

## Data model
`public.lead_records` and `public.lead_activities`. Lead record includes contact/business fields, source evidence, country/language/industry, status, consent metadata, follow-up time, archive timestamp and quality gate.

## API
Exact tRPC procedure names, request schemas and response types are **Unverified** until router modules are enumerated. No REST endpoint is confirmed by the inspected Express adapter.

## UI
Lead list/search/filter/sort; create/edit/detail; follow-up timeline; consent/evidence display; archive; activity history. Delete, bulk actions, import/export and notifications only if corresponding server capabilities exist.

## Permissions and validation
Owner-scoped CRUD. Validate email/phone/URL, normalize country/language, require evidence for sourced leads and preserve consent source/time. AI-generated draft must remain a draft until user review.

## Error and empty states
No leads, no search matches, invalid input, duplicate lead, quality-gate failure, permission denied, network retry and archived record.

## Audit/analytics
Use lead activities and usage logs. Candidate events: lead created/updated/archived, follow-up scheduled/completed, draft generated/edited. Avoid contact PII in analytics.

## Acceptance criteria
Owner isolation, consent-aware workflows, source evidence, activity trail, accurate follow-up status, keyboard-operable table/cards and mobile detail drawer.


## Verified tRPC contract
- `lead.preview` — public mutation using the lead intake schema.
- `lead.compose` — protected mutation; multilingual lead schema plus UUID requestId.
- `lead.list` — protected query; limit 1–100 (default 50).
- `lead.save` — protected mutation; requires title, contactName and email or phone; optional source/evidence/contact fields; 20 saves/day limit and duplicate detection.
- `lead.update` — protected mutation; owner ID is injected server-side; status, notes and follow-up time can be updated.
- `lead.activities` — protected query; leadId and limit 1–100.

No delete, bulk, import/export or explicit archive procedure appears in the inspected router. The UI must not advertise these actions until implemented server-side.

## External-action safety
`lead.preview` returns a deterministic action plan and always sets `outboundSendAllowed: false`. It does not send email/SMS or query a calendar. Treat the proposed next action as a draft only.
