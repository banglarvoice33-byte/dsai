# Admin Operations and Control Desk

## Purpose and primary user job
Provide admin-only operational visibility and carefully scoped management actions across account, files, queues, knowledge, CRM, acknowledgments, connectors, billing and release gates. UI: `/admin`, `/admin/operations` and related subroutes.

## Roles
Admin only. `DashboardLayout` checks `user.role === 'admin'`; server procedures must independently enforce admin authorization. Ordinary members use member Work Desk.

## Data model
Aggregates from users, file assets, document tasks/events, knowledge documents/chunks, Work Desk tasks, lead records/activities, acknowledgment records, connectors, billing webhook events, release gates and traces.

## API endpoints
tRPC `admin.operations.snapshot`; `admin.deletion.list/update`; `admin.changelog.list/create/setStatus`; `admin.searchAnalytics.list`; `admin.connectors.list/test/setEnabled`; `admin.imageGeneration.status`; `admin.traces.list`; `admin.scholarship.list/review`. Admin operations snapshot is a read model, not permission to mutate underlying user data.

## UI screens and states
Overview, operations panels, connector control, platform controls, payments, scholarship review, deletion requests, changelog, search analytics and gate evidence. Loading/error/stale/empty states must not display stale values as live.

## Permissions and validation
Server adminProcedure and database policies. Sensitive operations require explicit confirmation, bounded input, operator identity and audit. Admin must not access raw user prompts/files/keys by default.

## Error handling
Show unavailable vs zero vs not configured distinctly. Mutations use confirmation, idempotency and clear outcome; failed operation must not show success toast.

## Audit and analytics
Admin action, target record, previous/new state, operator ID, request ID, timestamp and reason. Do not log secrets or full personal records.

## Connector/agent dependencies
Provider status, scanner status, queue and AI trace sources. Readiness/configuration indicators must not be described as successful end-to-end execution.

## Acceptance criteria
- Non-admin direct API calls are rejected.
- Aggregate panels reconcile with DB queries.
- Sensitive mutations are audited and failure-injection tested.
- Empty, stale, loading and provider-unavailable states are distinct.
- Admin console exposes no credential material or unnecessary PII.
