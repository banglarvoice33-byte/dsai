# Agent Operations and Trace Observability

## Purpose
View and record agent trace metadata for operations/evaluation. This is an observability surface, not proof of an autonomous agent runtime.

## Data model
`public.agent_traces`, `benchmark_runs`, `release_gate_checks`, `performance_snapshots`, `oauth_test_runs`.

## Verified tRPC procedures
- `traces.list` — protected query, current-user traces, limit up to 50.
- `traces.create` — protected mutation; accepts traceKey, agent identity, department, status, provider mode, request label, evidence count, approvalRequired, up to 30 steps and timestamps.
- `admin.traces.list` — admin-only summary query, limit up to 100.
- `evaluation.listBenchmarks`, `evaluation.listGates` — protected reads.
- `evaluation.recordBenchmark`, `evaluation.runBengali`, `evaluation.recordGate` — admin-only writes.
- `performance.list` — protected read; `performance.record` — admin-only write.

## Status model
Trace status values include queued, running, paused_for_approval, completed and failed. Step statuses include started, completed, blocked and failed. Provider modes include mock, provider-gated and local.

## Important limitation
The trace create procedure accepts client-supplied steps/status metadata. The inspected contract does not prove that each trace is linked to a real isolated sandbox, tool execution, model request, approval action or durable output. UI must label records as trace/evidence data and never synthesize live progress.

## Acceptance criteria
Trace ownership; admin summary protection; timestamps and status consistency; evidence links verified; no false sandbox, cost or tool-use claims; privacy-safe logs.
