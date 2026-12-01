# DSAI System Inventory

> **Audit snapshot:** 2026-12-01 (Asia/Dhaka)  
> **Repository:** `banglarvoice33-byte/dsai`  
> **Audit branch:** `fix/launch-readiness-20261125`  
> **Production URL:** https://dsai-hub.vercel.app  
> **Vercel project:** `dsai` (Hobby; linked to this repository)  
> **Supabase project:** `Banglar-voice` / `wleytsrflhboyevhigiu` (ap-south-1, PostgreSQL 17.6)

## 1. Executive architecture

DSAI is an **AI-enabled, service-oriented, component-driven web workspace**. The verified architecture is:

`User → Vite/React frontend → Vercel API catch-all / Express BFF → tRPC + REST services → PostgreSQL/Supabase + private object storage + AI providers/connectors`.

The requested Next.js App Router stack is **not** the current stack. The safe implementation decision is to preserve Vite 7 + React 19 + Wouter and incrementally evolve the existing component system. A Next.js migration is not justified by the evidence currently collected and would add routing, auth, deployment and gateway risk.

## 2. Assumption register

| ID | Uncertain area | Safe default | Validation rule | Fallback | Reversibility |
|---|---|---|---|---|---|
| A-01 | Next.js migration | Do not migrate | Require documented blocker and parity plan | Keep Vite/React | No framework change |
| A-02 | Unlisted APIs | Treat as unknown, not absent | Inspect router definitions and schemas | Mark `Unverified` | Documentation-only |
| A-03 | Connector capability | Show only provider actions backed by code and a live connection | Test connection and inspect scopes | Read-only/disconnected state | UI flag/state |
| A-04 | Agent sandbox | Do not claim isolated sandbox unless runtime proves it | Verify process/container boundary and network policy | Describe current worker execution only | No infrastructure change |
| A-05 | Billing | No new paid provider, billing feature or silent fallback | Verify entitlement and provider charge state | Stop and ask user | No billing changes |
| A-06 | Storage | Private quarantine; no download/AI access before clean scan | Verify object ACL, checksum, scan verdict and owner | Keep quarantined | State transition only |
| A-07 | Permissions | Deny by default; owner-scoped records | Verify server procedure and RLS policy | Return 401/403 | Policy/code reversible |
| A-08 | Admin actions | Admin-only, auditable, confirm destructive actions | Verify server role check (not just UI) | Hide and deny | UI/server guards |
| A-09 | Analytics | Emit minimal operational events; no prompt/secret payloads | Review event schema and retention | Disable event | Config/code reversible |
| A-10 | Offline mode | Read-only cached shell only if already supported | Verify service worker/cache policy | Explicit offline error | No write queue |
| A-11 | API idempotency | Require keys for retryable writes/queue creation where implemented | Inspect unique constraints and handlers | Disable automatic retry | Request-scoped |
| A-12 | Environment inventory | Never publish secret values | Inspect variable names/config only | Mark provider config unknown | Documentation-only |

## 3. Frontend and routes

**Verified package/runtime:** Vite 7.3.8, React 19.2.1, TypeScript 5.9.3, Wouter 3.7.1, Tailwind 4, Radix UI, TanStack Query 5, React Hook Form, Zod, Recharts, Framer Motion, Vitest 4, Playwright-related CI evidence from prior owner audit. Package scripts include `check`, `check:a11y`, `test`, `verify`, `check:stubs`, `build`.

**Explicit public routes:** `/`, `/learn`, `/developer`, `/method`, `/platform`, `/capabilities`, `/plans`, `/advertising`, `/evidence`, `/governance`, `/changelog`, `/privacy`, `/terms`, `/about`, `/contact`, `/scholarship`, `/try-first`, `/quality-gates`, `/auth/login`, `/auth/signup`, `/404`, `/ai-hub`, and `/confirm/*`.

**Member routes:** `/workspace`, `/documents`, `/creative-studio`, `/lead-composer`.

**Admin route prefixes:** `/admin/*`, `/agents/*`, `/traces/*`, `/integration-pilot/*`.

The route gate explicitly denies anonymous guest access to Creative Studio; admin access requires role `admin`. An auth/network error is not treated as logged-out state. Unlisted routes render the 404 page.

**UI requirements for every service:** bilingual labels where supported; responsive mobile layout; visible loading/empty/error/retry states; server-authoritative permissions; no fabricated metrics, ratings, connector health or agent progress. UI acceptance requires keyboard operation, focus visibility, semantic labels and narrow-screen verification.

## 4. API gateway and endpoint inventory

### Gateway

- Vercel catch-all: `api/index.ts`; validates internal `__path` routing metadata through `api/gatewayPath.js`.
- Express production app: `server/_core/vercelApp.ts`.
- tRPC mount: `/api/trpc`; router imported from `server/routers`; context authenticates the request and provides nullable user context for public procedures.
- Rate limiting: `/api/trpc` 120 requests/minute per configured key (application baseline).
- API errors include request IDs; security headers and HTTP telemetry are applied.

### Explicit REST endpoints verified in production adapter source

| Method | Path | Request | Response / errors | Auth / permission |
|---|---|---|---|---|
| GET | `/health`, `/healthz`, `/api/health`, `/api/healthz` | none | `{status,service,runtime}` | Public liveness |
| GET | `/readyz`, `/api/readyz` | none | readiness checks; 503 if DB unavailable | Public operational check |
| POST | `/api/billing/webhook` | raw JSON, max 256 KiB; provider signature | webhook result; 500 `billing_webhook_failed` | Provider signature verification |
| POST | `/api/files/upload/init` | originalName, mimeType, byteSize, sha256 | 201 fileId, signed upload URL, provider, expiry; 400/401/403/415/503 | Authenticated owner; same-origin |
| POST | `/api/files/:id/finalize` | file id | clean status; mismatch/malware/scanner errors | Authenticated owner; quarantine state |
| GET | `/api/files/:id/download` | file id | short-lived signed private download | Authenticated owner; clean files only |
| GET | `/api/scheduled/cleanupFileAssets` | cron authorization | cleanup counts; 401/500 | CRON_SECRET or configured HMAC |
| GET | `/api/scheduled/processDocumentTasks` | cron authorization | text/document batch result; 401/500 | CRON_SECRET or configured HMAC |
| GET | `/api/scheduled/syncMalwareBazaar` | bearer cron secret | feed sync result; 401/502/503 | CRON_SECRET |
| ALL | `/api/trpc/<procedure>` | procedure-specific Zod input | procedure-specific typed output/error | Per-procedure middleware |

OAuth and storage proxy routes are registered by `registerOAuthRoutes` and `registerStorageProxy`; their exact method/path/scope contracts require the corresponding route files. **Not yet enumerated**. tRPC procedure names and per-procedure schemas/auth middleware must be extracted from `server/routers`; no procedure paths are guessed here.

For every mutation, UI/API contract must document input/output, auth, role/ownership, validation, idempotency, audit event, retryability and error mapping. This is a required completion gate, not a claim that every existing mutation already satisfies it.

## 5. Database inventory

**Live source:** Supabase PostgreSQL 17.6. Migrations are applied through `20261201045409`; the newest applied entries on 2026-12-01 include BYOK workspace schema/functions/grants/rate-limit hardening, API-key material write restrictions, private rate-limit writer and connector audit log. No migration was applied as part of this inventory.

### Public schema — application domains

- Identity/entitlements: `users`, `user_plans`, `student_pro_entitlements`, `student_pro_usage_counters`, `student_scholarship_applications`, `student_scholarship_programs`.
- Workspace/keys: `workspaces`, `workspace_members`, `api_keys`, `key_delegations`, `key_audit_logs`.
- AI conversations/usage: `conversations`, `messages`, `inference_usage`, `ai_usage_logs`, `ai_provider_rate_limits`, `image_generation_usage`, `generated_images`, `image_generation_daily_users`.
- Files and operations: `file_assets`, `usage_logs`, `usage_counters`, `dsai_r2_usage_counters`, `saved_items`.
- CRM: `lead_records`, `lead_activities`.
- Admin/operations/governance: `agent_traces`, `access_cases`, `release_gate_checks`, `performance_snapshots`, `benchmark_runs`, `billing_webhook_events`, `data_lifecycle_events`, `deletion_requests`, `integration_connectors`, `oauth_test_runs`, `changelog_entries`, `search_analytics`, `waitlist_signups`.

### Private schema — worker, file and connector domains

- Documents/RAG: `document_tasks`, `document_task_events`, `document_knowledge_documents`, `document_knowledge_chunks`.
- File security/threat intelligence: `file_scan_history`, `malware_signatures`, `threat_intel_sync_runs`.
- Work Desk: `workdesk_text_tasks`, `workdesk_text_task_events`, `workdesk_text_conversations`, `workdesk_conversation_messages`, `workdesk_usage_events`.
- Connectors: `user_connector_credentials`, `user_connector_rate_limits`, `user_connector_audit_log`.
- Contract acknowledgment: `contract_acknowledgments`, `contract_acknowledgment_events`.
- Provider quota: `ai_provider_quota_events`, `image_generation_provider_daily_usage`, `image_generation_provider_minute_usage`.

The live database also contains Supabase-managed `auth` and `vault` schemas and the `v_daily_cost` view. Their internal platform tables are not application-owned models.

**Schema evidence:** the complete live PostgreSQL catalog snapshot is committed as `docs/database-schema-inventory.json` (61 public/private relations in this snapshot). It includes each relation's columns, data types, nullability, defaults, primary/foreign/unique/check constraints, index definitions, RLS enabled/forced flags and RLS policies. Do not infer absent foreign keys from ORM conventions. Refresh this artifact after approved schema changes.

### Relationships and constraints

- Auth users are referenced by user-owned application rows; `users` is the app identity mapping.
- Workspaces have member rows; workspace API keys and key delegations are linked to workspace/key ownership.
- File assets link to document tasks, scan history and document knowledge records.
- Document tasks have event rows; text tasks have event rows, conversations and message/usage records.
- Lead records have activity rows.
- Connector credentials and connector audit logs are owner-scoped.
- Exact FK/unique/index details remain discoverable from live catalog; use migrations and current catalog together before changing a constraint.

## 6. Background jobs, queues, cron and event flows

**Vercel cron config on main:** `cleanupFileAssets` at 03:00 daily and `processDocumentTasks` at 04:30 daily (UTC schedule as declared). The Hobby account and existing owner rule limit cron schedules to no more than once per day. Do not add or change schedules without checking plan limits and the deployed project configuration.

**Production adapter source additionally exposes:** `processDocumentTasks` processes one text task batch and one document batch; `syncMalwareBazaar` is bearer-secret protected and metadata-only. The current checked-in `vercel.json` snapshot does not list a cron entry for MalwareBazaar sync; trigger source and active schedule are therefore **Unverified**.

**Durable queue evidence:** private document and Work Desk text task tables have attempts, max attempts, retry timestamps, lease tokens/expiry, cancellation request and event records. This supports a database-backed worker pattern. Do not describe it as a general-purpose queue or isolated sandbox.

**File flow:** authenticated same-origin upload-init → owner-scoped quarantine record + signed private upload → client uploads bytes to private object storage → finalize validates size/hash/MIME signature → scanner/hash intelligence → clean or rejected state → short-lived owner-scoped download. If scanner is unavailable, file remains quarantined and is not downloadable or AI-processable.

**Billing flow:** signed webhook endpoint → provider signature check/idempotent event processing → billing webhook event table. Exact providers and entitlements need procedure/service audit.

## 7. External integrations and connectors

Verified code/database signals:
- Supabase Auth, PostgreSQL, Storage and Edge Functions.
- Cloudflare R2 private object storage support in server code.
- YARA scan integration and MalwareBazaar hash/feed intelligence.
- PaddleOCR Edge Function `paddle-ocr` (ACTIVE, JWT verification enabled).
- `dsai-image-generate`, `smart-handler`, `dsai-health` Edge Functions (ACTIVE; `dsai-health` has JWT verification disabled and is a health endpoint).
- User-installable connector credentials are stored in `private.user_connector_credentials` with ciphertext, nonce, auth tag, hint, status and key version; audit events in `private.user_connector_audit_log`.
- BYOK workspace/key management has applied migrations.

Provider names, OAuth scopes, refresh behavior, rate limits, webhook subscriptions, data access scope and live health are **not fully verified** from this inventory. UI must show only verified status and granted scope; never expose key material. Disconnect must revoke/delete server-side credentials and record an audit event where supported.

## 8. Files, media and exports

- `public.file_assets` records owner, storage key, original name, MIME type, byte size, SHA-256, scan status/provider/message, retention expiry and deletion timestamps.
- Upload validation includes MIME/extension agreement, checksum and signature checks.
- File types visible in upload-init source: PDF, TXT, CSV, JSON, JPEG, PNG, WEBP, ZIP, DOCX, XLSX.
- Private storage signed upload/download capabilities are used; file bytes do not pass through the Vercel function upload path.
- File size policy and bucket/prefix configuration must be confirmed from current environment and UI; do not infer from the schema.
- Document extraction/RAG is represented by document task, document knowledge and chunk tables. OCR provider availability does not by itself prove end-to-end OCR success.

## 9. Roles, permissions, plans and quotas

- Frontend access classes: `public`, `member`, `admin`.
- Admin prefixes: `/admin`, `/agents`, `/traces`, `/integration-pilot`; server enforcement must be checked per procedure.
- App user role defaults to `user`; admin is explicitly required by route gate.
- User plans include `free` default and separate student entitlement rows with daily/monthly limits.
- Work Desk daily task limit is configured in code via `WORKDESK_DAILY_TASK_LIMIT`, default 20 per owner instruction.
- Provider-specific quota/rate-limit tables exist. Exact plan-to-feature entitlement matrix and all quota values are **Unverified** until the service-level checks are inspected.

## 10. AI, agents, tools, sandbox and audit

- AI inference conversations/messages and usage outcomes are persisted in public tables.
- Work Desk text tasks, document tasks, task events, usage events and conversation context are persisted in private tables.
- `agent_traces` stores agent ID/name, department, status, provider mode, request label, evidence count, approval-required flag, steps and timing.
- Image generation has provider quota/usage tables and generated image metadata.
- RAG document/chunk storage uses pgvector-backed embeddings.
- No verified evidence in the inspected production adapter establishes an isolated per-run OS/container sandbox, full tool-call ledger, live token-cost estimate or complete approval workflow. These must be marked unavailable until proven.

Required UI run record fields (where backend supports them): run/task ID, thread/conversation ID, owner, submitted input (privacy-filtered), steps, tool calls, files, errors, timestamps/duration, usage/cost evidence and approval status. Never fabricate progress or costs.

## 11. Security, privacy, logging and retention

- Express sets security headers, request IDs and completion telemetry.
- API uses auth context and rate limiting.
- Upload endpoints require authenticated owner and same-origin request; download requires a clean owner-owned asset.
- RLS is enabled on application tables; server-only tables have explicit restrictive policies in migrations.
- Connector/API key material is encrypted and separated from UI display; never log secrets.
- Retention cleanup is cron-protected; data lifecycle and deletion request tables exist.
- Exact retention periods, log retention windows, privacy export/deletion completion semantics and provider data retention require code/config verification.

## 12. Supabase advisory snapshot (2026-12-01)

Security advisor returned informational findings for RLS-enabled tables without policies; inspect each table and access path before changing. Performance advisor reported:
- 22 `auth_rls_initplan` findings: auth/current_setting calls may be re-evaluated per row; remediation is to wrap stable auth calls in SELECT where semantically safe.
- 28 unused-index findings: not a deletion instruction; measure workload and retain indexes needed by future/rare paths.
- Foreign-key covering-index warnings were also present.
No live policy/index modifications were made.

## 13. Acceptance criteria for the unified workspace

1. Every visible service links to a real route and a real backend capability.
2. Every mutation has a typed request/response contract, server-side validation, auth/ownership enforcement, retry/idempotency semantics and audit coverage.
3. Loading, empty, error, retry, offline, permission-denied and success states are explicit.
4. File download/AI processing is impossible before a clean scan verdict.
5. Connector scope and status are based on actual server state, not UI assumptions.
6. AI task progress, tools, cost and sandbox claims are evidence-backed.
7. Mobile, keyboard and screen-reader journeys pass accessibility checks.
8. No secrets, paid upgrades, new billing, production migrations or production deployment occur as part of documentation discovery.
9. CI, build, typecheck, unit, accessibility, security and production smoke tests pass before release.
10. Production deploy occurs only through the owner's separately approved release process.

## 14. Remaining discovery blockers

- Complete tRPC procedure list: inspect `server/routers` modules and procedure middleware.
- OAuth/storage proxy exact routes, provider scopes and refresh behavior.
- All env-var **names** and provider mapping (never values).
- Complete frontend page-to-service inventory and actual navigation/controls.
- All service-layer files, external HTTP clients, provider fallback policy and webhook registrations.
- Complete schema artifact with every field, FK, check, unique constraint, index and RLS policy.
- Admin procedure authorization and audit-event coverage.
- Billing provider, pricing and plan entitlements.
- Agent sandbox/isolation, approval, tool-call and output contracts.
- Actual bucket names, retention periods, export/import and offline support.
- Browser E2E coverage per user-facing service.

**Status:** partial evidence-based inventory created; not a claim that every endpoint/integration has been exhaustively discovered. Unknowns remain explicitly marked instead of fabricated.


## 15. Verified tRPC procedure catalog

Source: `server/routers.ts` on the audit branch. The transport path is `/api/trpc/<router>.<procedure>`. Queries use tRPC query semantics; mutations use mutation semantics. Exact input/output schemas are defined in the router source and are not duplicated here in full.

| Router | Procedures | Middleware |
|---|---|---|
| `capabilities` | `snapshot` | protected |
| `aiProviders` | `status`, `test`, `benchmark` | admin |
| `userConnectors` | `list`, `connect`, `test`, `disconnect` | protected |
| `aiAssistant` | `providerStatus`, `complete` | protected |
| `auth` | `me`, `captchaConfig`, `verifyCaptcha`, `logout` | public procedures; session context may be present |
| `waitlist` | `join` | public |
| `lead` | `preview`, `compose`, `list`, `save`, `update`, `activities` | preview public; remaining protected |
| `contractAcknowledgment` | `status`, `create`, `list`, `open`, `markViewed`, `confirm` | status/create/list protected; token actions public |
| `guestDemo` | `preview` | public |
| `traces` | `list`, `create` | protected |
| `performance` | `list`, `record` | list protected; record admin |
| `evaluation` | `listBenchmarks`, `recordBenchmark`, `runBengali`, `listGates`, `recordGate` | list protected; record/run admin |
| `oauthTests` | `list`, `record` | protected |
| `admin.operations` | `snapshot` | admin |
| `admin.deletion` | `list`, `update` | admin |
| `admin.changelog` | `list`, `create`, `setStatus` | admin |
| `admin.searchAnalytics` | `list` | admin |
| `admin.connectors` | `list`, `test`, `setEnabled` | admin |
| `admin.imageGeneration` | `status` | admin |
| `admin.traces` | `list` | admin |
| `admin.scholarship` | `list`, `review` | admin |
| `search` | `record` | public |
| `changelog` | `published` | public |
| `workDesk` | `openRouterFreeModels`, `textTasks`, `conversations`, `usage`, `searchConversations`, `conversationMessages`, `renameConversation`, `setConversationPinned`, `setConversationArchived`, `deleteConversation`, `createTextTask`, `startTextTask`, `saveTextTaskResult`, `retryTextTask`, `textTask`, `cancelTextTask`, `tasks`, `processPending`, `task`, `createTask`, `cancelTask`, `retryTask` | protected |
| `files` | `policy`, `list` | protected |
| `scholarship` | `status`, `application`, `submit`, `consume` | protected |
| `privacy` | `requestDeletion` | public; authenticated user ID is attached when present |
| `access` | `list`, `create` | protected |
| `creative` | `list`, `preview`, `jobPlan`, `request` | list/jobPlan/request protected; preview public |
| `system` | system router procedures | delegated to `systemRouter`; inspect that module for full contract |

**Important contract observations**
- `workDesk.createTextTask` requires prompt (3–12,000 chars) and idempotency key (16–128 chars); Gemini requires explicit provider billing consent; requested model is restricted to OpenRouter Free model selection.
- `workDesk.createTask` requires a clean/ready file and idempotency key; scanner-unavailable or unsafe file is rejected.
- `lead.save` requires a contact name and at least one email or phone; daily save limit is 20 per owner in the current handler.
- `creative.jobPlan` passes `providerConfigured: false`; it is planning, not provider execution.
- `userConnectors.connect` accepts an API key but stores it through the connector service; paid provider attempts are blocked by current free-only policy.
- Public token procedures in contract acknowledgment are bearer-token capabilities; treat tokens as secrets.

## 16. Service completeness map

Service docs now exist under `docs/services/` for Work Desk, files/documents, AI Hub/image generation, connectors/BYOK/workspaces, lead CRM, admin/governance, identity/entitlements, Creative Studio, access cases, scholarship/entitlements and contract acknowledgments. Public marketing/legal routes are documented in the route inventory above. These service documents describe known contracts and explicitly flag unsupported CRUD, export, notification, connector OAuth or agent capabilities rather than inventing them.


## 17. Additional REST routes and environment configuration

### Additional verified REST routes

| Method | Path | Behavior | Permission / error handling |
|---|---|---|---|
| DELETE | `/api/files/:id` | Delete the authenticated user's file asset; returns `{ok:true,deleted:true}` | Same-origin + authenticated owner; 400/401/403/404/500 |
| GET | `/api/oauth/callback` | Legacy OAuth callback only | Returns 404 when legacy OAuth config is absent; validates code/state and one-time nonce cookie; 400/403/500 otherwise |
| GET | `/manus-storage/*` | Legacy storage proxy requests a presigned GET URL from configured storage backend and redirects 307 | Uses server-held forge credential; no separate user auth check appears in this handler; review whether upstream authorization is sufficient before exposing new UI actions |

### Environment variable names observed in source (values intentionally omitted)

- Runtime/auth/database: `VITE_APP_ID`, `JWT_SECRET`, `DATABASE_URL`, `POSTGRES_URL`, `OAUTH_SERVER_URL`, `OWNER_OPEN_ID`, `NODE_ENV`, `DSAI_RUNTIME_MODE`, `DSAI_PRIVATE_ALPHA`, `DSAI_PRIVATE_ALPHA_BIND`.
- Forge/storage compatibility: `BUILT_IN_FORGE_API_URL`, `BUILT_IN_FORGE_API_KEY`.
- CAPTCHA: `CAPTCHA_SECRET_KEY`, `VITE_CAPTCHA_SITE_KEY`, `CAPTCHA_VERIFY_URL`, `CAPTCHA_ALLOWED_HOSTNAME`, `CAPTCHA_ENABLED`.
- File/object storage/scanning: `FILE_STORAGE_PROVIDER`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_OBJECT_PREFIX`, `MALWARE_SCANNER_URL`, `MALWARE_SCANNER_API_KEY`.
- Cron/threat intelligence: `CRON_SECRET`, `SUPABASE_CRON_SECRET`, `MALWAREBAZAAR_AUTH_KEY`.
- AI/BYOK: `AI_FREE_ONLY_MODE`, `AI_CLOUDFLARE_FREE_QUOTA_CONFIRMED`, `AI_GEMINI_FREE_QUOTA_CONFIRMED`, `AI_PROVIDERS_ENABLED`, `BYOK_REQUEST_MAX`, `BYOK_GEMINI_MODELS`, `BYOK_GEMINI_MODEL`, `DSAI_CONNECTOR_ACTIVE_KEY_ID`, `APP_PUBLIC_URL`.
- Billing: `BILLING_WEBHOOK_SECRET`.

This is a source-observed name list, not a claim that every variable is set in Vercel or Supabase. Do not read, copy, commit or display secret values. The Vercel project is Hobby and its function duration is capped at 60 seconds in the current config.

### Integration and billing boundaries
- User connector procedures are API-key based; provider names are validated by a server enum. OAuth callback is a legacy flow and is disabled unless legacy app/OAuth configuration exists.
- Supabase Edge Functions are deployed separately from the Vercel API.
- Stripe-compatible billing webhook verifies and records event receipts; complete checkout/subscription lifecycle was not verified.
- No durable notification inbox/delivery provider was verified; see `docs/services/notifications.md`.


## 18. Verified user connector provider matrix

The source constant `USER_CONNECTOR_PROVIDERS` currently contains:
- `openrouter`: `openrouter/free` route; model availability/provider rate limits may change; Work Desk enabled.
- `gemini`: account-dependent Google AI Studio quota/billing; Work Desk enabled; explicit user billing consent is required for execution.
- `openai`: paid API; Work Desk execution disabled under the Free-only policy.
- `xai`: paid API; Work Desk execution disabled under the Free-only policy.

This connector flow accepts provider API keys, not Google Drive/Calendar OAuth scopes. The catalog must not imply a Drive or Calendar data connector. Connector encryption uses AES-256-GCM and an active key ID; source reads `DSAI_CONNECTOR_ACTIVE_KEY_ID`, `DSAI_CONNECTOR_ENCRYPTION_KEY` or `DSAI_CONNECTOR_ENCRYPTION_KEY_<ID>`. Document only variable names; never key values.

## 19. Updated production and database observations (2026-12-01)

- Vercel production deployment: READY, target `production`, branch `main`, commit `6147357a1f3633388897cb968c5f2852f2c41a80`. Project framework is Vite; function region reported as `iad1`.
- Last 24-hour Vercel runtime error summary: one timeout group, 8 occurrences, 2 users, route `/api`, last occurrence 2026-11-30 22:07 UTC. The grouped error is `Task timed out after 60 seconds`. Root request/procedure is not identified by the aggregate.
- A recent 30-minute production error-log query returned no matching logs. The one-hour query failed because the Hobby runtime log retention window had elapsed. This does not disprove the 24-hour error group.
- Supabase security advisor: 4 RLS-enabled private tables have no policies (`user_connector_audit_log`, `workdesk_conversation_messages`, `workdesk_text_conversations`, `workdesk_usage_events`). These are private/service-owned tables; absence of client policies can be intentional deny-by-default. Verify service-role-only access before any policy change.
- Supabase Auth advisor: leaked-password protection is disabled (WARN). Enablement is an account-level security setting and was not changed during this work.
- Performance advisor: 12 unindexed foreign keys, 22 auth RLS init-plan warnings and 28 unused-index findings. Treat as workload review items, not automatic index deletion or policy rewrite instructions.

### Additional tRPC and notification procedures
- `system.health` — public query; timestamp input, returns `{ok:true}`.
- `system.notifyOwner` — admin-only mutation; title 1–1,200 chars and content 1–20,000 chars; sends through the configured Manus Notification Service. This is an owner notification, not a user inbox.
- `lead.preview` is deterministic dry-run planning only; `outboundSendAllowed: false`, and no external email/SMS/calendar action is executed.


## 20. Live scheduler and queue snapshot (2026-12-01)

Live Supabase `cron.job` contains:
- Job 1: active every minute; HMAC-signed HTTP GET to `/api/scheduled/processDocumentTasks`, with 55-second pg_net timeout.
- Job 4: active daily at 03:15; HMAC-signed HTTP GET to `/api/scheduled/syncMalwareBazaar`, with 25-second pg_net timeout.

Within the last 24 hours, `cron.job_run_details` showed 1,440 succeeded invocations for job 1 and 1 succeeded invocation for job 4. The latest job 1 invocation was 2026-12-01 17:40 UTC. The `net._http_response` retention query returned 360 responses over the available recent window, all HTTP 200, not timed out; `net.http_request_queue` had 0 queued requests. A successful scheduler HTTP response proves endpoint acceptance, not that a user task completed.

Current persisted Work Desk task snapshot:
- `private.workdesk_text_tasks`: 9 total; 8 completed and 1 failed; newest task created 2026-11-29 19:49 UTC; no queued/running task found.
- `private.document_tasks`: 0 total.
- No task events were recorded in the preceding 24-hour query window.

The Vercel `processDocumentTasks` cron remains configured daily at 04:30 UTC in addition to the Supabase every-minute worker. Database leases/idempotency are intended to prevent duplicate claims; keep both schedules documented and verify lease contention under simultaneous invocation before removing either trigger.


## 21. Security review queue (no production changes made)

1. **Legacy storage proxy authorization:** `GET /manus-storage/*` has no explicit end-user authentication/ownership check in the inspected handler. It uses a server-held Forge credential to obtain a presigned GET URL. Repository code search did not identify a current frontend caller. Before exposing or retaining this route, verify upstream object-path authorization and legacy usage; otherwise restrict/remove it through a separately tested change.
2. **Auth leaked-password protection:** Supabase advisor reports this control disabled. Owner-level Auth setting change is pending review.
3. **Private RLS no-policy tables:** four private service-owned tables have no client policies. Keep deny-by-default; verify service-role grants and function access before adding policies.
4. **API timeout group:** Vercel reports eight 60-second timeouts on `/api` affecting two users; exact request/procedure is unknown. Recent 30-minute error-log query was empty; Hobby retention prevented retrieval of the older individual runtime records. Add request-level duration and procedure correlation without logging prompts, credentials or PII.
5. **Function/database region mismatch:** Vercel deployment reports `iad1`, Supabase database is `ap-south-1`. Treat as a latency investigation item, not proof of timeout causation.


## 22. Deployed Supabase AI Edge Function contracts

| Function | Version | JWT verification | Verified purpose |
|---|---:|---|---|
| `smart-handler` | 5 | enabled | Groq-backed Bengali AI super API: OCR, document scan, explain, draft, chat, transcription; owner-scoped history/delete/expense report |
| `paddle-ocr` | 8 | enabled | SiliconFlow PaddleOCR-VL proxy; imageBase64 input; extracted text response |
| `dsai-image-generate` | 24 | enabled | Authenticated OpenRouter Recraft Free image generation, private image storage/history |
| `dsai-health` | 14 | disabled | Health endpoint; public access is intentional only if response is non-sensitive |

The `smart-handler` is a separate deployed API and was not listed in the Vercel Express REST table. Its action catalog and default quota limits are documented in `docs/services/supabase-ai-edge-services.md`. The `paddle-ocr` function returns `confidence: 0`; do not present this as calibrated confidence. Both Groq and SiliconFlow require server-side credentials; ACTIVE deployment does not prove credentials/quota/provider availability.

## 23. Database extensions and triggers

Installed extensions relevant to the application include `pg_cron` 1.6.4, `pg_net` 0.20.4, `vector` 0.8.2, `pgcrypto` 1.3, `pg_stat_statements` 1.11 and `supabase_vault` 0.3.1.

Live public/private trigger inspection found:
- `private.contract_acknowledgment_events`: append-only event guard.
- `private.contract_acknowledgments`: immutable document snapshot guard.
- `private.document_task_events`: append-only task event guard.

Full columns, constraints, indexes and policies are captured in `docs/database-schema-inventory.json`.

### Edge Function environment names and access notes
- Groq Super API: `GROQ_API_KEY`, `GROQ_MODEL_VISION`, `GROQ_MODEL_TEXT`, `GROQ_MODEL_STT`, `GROQ_REASONING_EFFORT`, `GROQ_TIMEOUT_MS`, `GLOBAL_DAILY_TOKENS`, `GLOBAL_DAILY_AUDIO_SEC`, `FREE_DAILY_TOKENS`, `FREE_DAILY_AUDIO_SEC`, `FREE_PER_MIN`, `FREE_MAX_IMAGES`, `PRO_DAILY_TOKENS`, `PRO_DAILY_AUDIO_SEC`, `PRO_PER_MIN`, `PRO_MAX_IMAGES`, `MAX_SAVED_ITEMS`, `ALLOWED_IMAGE_HOSTS`.
- Paddle OCR: `SILICONFLOW_API_KEY`.
- Image generation: `OPENROUTER_API_KEY` is read from Vault; `DSAI_ALLOWED_ORIGIN` is configured as an Edge Function secret; Supabase URL/service key are provided by the runtime.
- Public health: `SUPABASE_SECRET_KEYS` or legacy `SUPABASE_SERVICE_ROLE_KEY`, plus `SUPABASE_URL`.

The deployed image-generation function accepts anonymous Supabase identities, despite the member-only Creative Studio route policy. The Groq Super API also does not explicitly reject anonymous identities in its inspected auth path. Client callsites were not found in the repository search. This is a policy mismatch/reachability review item; no deployed function was modified.
