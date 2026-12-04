# Agents, Traces and Evaluation

## Purpose and primary user job
Expose supported agent operations, trace history and evaluation evidence without claiming unrestricted autonomous execution. UI routes: `/agents`, `/agents/:id`, `/traces`, `/integration-pilot`.

## Roles
Routes are admin-only in current route policy. Trace creation/listing procedures are protected at tRPC level; reconcile route-level and procedure-level policy before release.

## Data model
Public `agent_traces`, `benchmark_runs`, `performance_snapshots`, `release_gate_checks`, `oauth_test_runs`. Trace schema stores agent identity, department, status, provider mode, request label, evidence count, approval flag and bounded step list.

## API endpoints
tRPC `traces.list/create`; `performance.list/record`; `evaluation.listBenchmarks/recordBenchmark/runBengali/listGates/recordGate`; `oauthTests.list/record`; admin `admin.traces.list`.

## UI screens and states
Agent operations, detail, trace list, integration pilot and gate evidence. States include queued, running, paused for approval, completed, failed, blocked, stale and unavailable.

## Permissions and validation
Validate user ownership, bounded trace keys/labels/steps, timestamps, provider mode and approval requirement. Tool execution must separately authorize each operation. Never treat a trace record as proof that a real external tool ran.

## Error handling
Show provider-gated/mock/local modes honestly; failure and blocked are not success. Retry only supported operations with idempotency.

## Audit and analytics
Run ID, user/thread, plan, tool request/result metadata, approval, duration, cost estimate and terminal status. Do not store secrets or unredacted tool output.

## Connector/agent dependencies
Current source includes AI assistant, creative pipeline and lead agent. A general isolated sandbox, arbitrary external tool runner or computer-use runtime is not proven.

## Acceptance criteria
- Every trace is owner-scoped and admin view is explicitly authorized.
- Approval-required actions cannot execute before approval.
- Cancellation, retry, timeout and partial failure are recorded.
- Tool calls have per-tool authorization and safe output handling.
- UI differentiates actual execution from configuration or simulation.
