# Access Cases / Workflow Intake

## Purpose
Create and track structured access/workflow cases for document, government, healthcare, jobs, legal and billing categories.

## Data model
`public.access_cases`: title, workflow, language, riskLevel, status, notes, owner and timestamps.

## Verified tRPC procedures
- `access.list` — protected query, returns current user's cases.
- `access.create` — protected mutation; title 2–180 chars, workflow enum, language max 16, risk low/medium/high, notes max 5,000 chars.

## UI
Case list, create form, workflow/risk selectors, status, detail and empty/error states. Update/delete/archive are not exposed by the inspected router; do not add inert controls.

## Permissions
Owner-scoped read/create. Admin cross-user operations require separately verified server procedures.

## Audit and analytics
No dedicated access-case activity table was confirmed. Do not claim an audit trail until one exists; candidate analytics must omit notes and personal data.

## Acceptance criteria
Only real create/list actions shown; server validation errors mapped; mobile form and keyboard navigation; clear risk/status semantics.
