# Admin, Governance and Operations

## Purpose
Privileged operational review for agent traces, release gates, connector pilot, deletion/lifecycle and governance workflows.

## Routes
Admin prefixes: `/admin/*`, `/agents/*`, `/traces/*`, `/integration-pilot/*`. Public governance/quality pages include `/governance` and `/quality-gates`.

## Data model
`agent_traces`, `access_cases`, `release_gate_checks`, `performance_snapshots`, `benchmark_runs`, `data_lifecycle_events`, `deletion_requests`, `billing_webhook_events`, `oauth_test_runs`, `changelog_entries`.

## API
Exact admin tRPC procedures, role middleware and mutation contracts are **Unverified** pending router audit. Frontend route guard is not sufficient authorization.

## UI
Role-gated operational dashboards; filterable trace/release-gate tables; detail drawer; audit timeline; deletion request review; explicit confirmation for destructive actions. No fabricated health scores or synthetic trace steps.

## Permissions
Server verifies admin role for every privileged read/write. Sensitive actions require re-auth/confirmation where appropriate, request ID, actor, reason and immutable audit event. Public quality-gate display must not reveal private operational data.

## Error states
Forbidden, stale data, partial service outage, missing audit evidence, invalid transition and retryable network error.

## Analytics and audit
Existing lifecycle, release and agent trace records are evidence. Record actor, action, target, outcome, request ID and timestamp; exclude secrets and unnecessary personal data.

## Acceptance criteria
Non-admin cannot invoke admin APIs directly; all privileged actions audited; destructive action confirmed; privacy-safe exports; mobile readable tables; accurate stale/partial status.


## Verified admin tRPC contract
- `admin.operations.snapshot`
- `admin.deletion.list`, `admin.deletion.update`
- `admin.changelog.list`, `admin.changelog.create`, `admin.changelog.setStatus`
- `admin.searchAnalytics.list`
- `admin.connectors.list`, `admin.connectors.test`, `admin.connectors.setEnabled`
- `admin.imageGeneration.status`
- `admin.traces.list`
- `admin.scholarship.list`, `admin.scholarship.review`
- `aiProviders.status`, `aiProviders.test`, `aiProviders.benchmark` are admin-only.
- `performance.record`, `evaluation.recordBenchmark`, `evaluation.runBengali`, `evaluation.recordGate` are admin-only.

Other diagnostic procedures `traces.*`, `performance.list`, `evaluation.listBenchmarks`, `evaluation.listGates` and `oauthTests.*` use protected middleware, not admin middleware, in the inspected router. Their data exposure and intended audience need a separate least-privilege review before UI expansion.
