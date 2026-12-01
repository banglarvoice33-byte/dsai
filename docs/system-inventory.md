# DSAI System Inventory

**Audit date:** 2026-12-02  
**Repository:** `banglarvoice33-byte/dsai`  
**Audited ref:** `main` @ `6147357a` (repository default branch)  
**Documentation branch:** `docs/unified-workspace-inventory-20261202`  
**Production domain:** `https://dsai-hub.vercel.app`  
**Status:** Evidence-based discovery snapshot; not a production-readiness certification.

## 1. Architecture and verified stack

DSAI is an **AI-enabled, service-oriented, component-driven web workspace**. The currently deployed architecture is not Next.js:

```
Browser (React 19 / Vite 7 / Wouter)
  -> TanStack Query + tRPC client (/api/trpc)
  -> Vercel single-function gateway (api/index.ts, __path rewrite)
  -> Express + tRPC 11 service layer
  -> PostgreSQL (Supabase) / private object storage / AI providers / connectors
  -> scheduled work (Vercel Cron + Supabase pg_cron; exact active jobs require runtime reconciliation)
```

Verified package versions include React 19.2.1, Vite 7.3.8, TypeScript 5.9.3, Wouter 3.7.1, tRPC 11.29.5, TanStack Query 5.90.2, Zod 4.6.7, React Hook Form 7.64.0, Radix UI, Tailwind CSS 4, Recharts 2, Vitest 4 and Framer Motion 12. Strict TypeScript is configured in the repository. Existing UI primitives are under `client/src/components/ui`; no `packages/ui` workspace was found in the audited tree.

**Architecture decision:** retain the working Vite/React + Express/tRPC topology. Do not migrate to Next.js App Router, change the Vercel gateway rewrite, replace authentication, or introduce a second backend until a tested migration plan demonstrates a concrete need. All changes remain additive and reversible.

## 2. Frontend routes and services

Routes are declared in `client/src/App.tsx`; access policy is centralized in `client/src/lib/routeAccess.ts`.

| Route | Current access | Current surface |
|---|---|---|
| `/`, `/learn`, `/developer`, `/method`, `/platform` | Public | Public discovery, guidance and platform information |
| `/workspace` | Member | Work Desk composer, marketplace, recent work and task entry |
| `/documents` | Member | File/document workspace |
| `/ai-hub` | Public | Searchable AI provider/service directory; listing is not proof of integration |
| `/creative-studio` | Member | Image generation, quota and history |
| `/lead-composer` | Member | Bengali-first lead composition and CRM workflow |
| `/scholarship` | Public route; protected operations | Scholarship information/application |
| `/plans`, `/capabilities`, `/try-first` | Public | Plans, capability disclosure and guided tryout |
| `/privacy`, `/terms`, `/governance`, `/evidence`, `/changelog`, `/about`, `/contact` | Public | Legal, governance, evidence and help surfaces |
| `/admin/**` | Admin | Admin overview, operations, connectors, platform, scholarship, changelog, deletion, search analytics, payments and gate evidence |
| `/agents/**`, `/traces/**`, `/integration-pilot/**` | Admin | Agent operations, trace store and integration pilot |

Additional routes in the source include `/auth/login`, `/auth/signup`, `/quality-gates`, `/confirm/:token` and `/404`. Unlisted routes render the 404 surface. Guest Creative Studio is disabled (`ALLOW_GUEST_CREATIVE_STUDIO = false`). Public route access does not imply that a mutation is public.

### Current UI and global shell

- Existing shared Radix-based UI primitives include buttons, forms, inputs, select, dialogs, drawers/sheets, menus, tabs, tables, skeletons, tooltips, charts, sidebar, toast/sonner and related controls.
- Existing shell: `DashboardLayout.tsx`, responsive sidebar, admin-only navigation and account/logout controls.
- Existing theme provider: `ThemeContext.tsx`.
- Existing network/error primitives: `NetworkStatus`, `ErrorBoundary`, skeletons and toast feedback.
- A unified global search across every record, file, thread, action and setting; command palette; universal notification center; workspace switcher; and single global composer are **not evidenced as complete**. Build only where there is a real backing API and permission model.
- Visual consistency is not yet token-complete: source pages still contain page-level literal colors, spacing and typography. A token audit and incremental migration are required before claiming all UI values use design tokens.

## 3. API inventory

### Transport and authorization

- Browser tRPC client: `/api/trpc`, HTTP batch link, SuperJSON, cookie credentials and Bearer token from the refreshed Supabase session.
- Express context attempts request authentication and exposes `ctx.user | null`.
- Procedure classes: `publicProcedure`, `protectedProcedure`, `adminProcedure`.
- Direct Express routes verified in `server/_core/index.ts`:
  - `GET /health`, `GET /healthz`: liveness.
  - `GET /readyz`: database configuration/handle readiness.
  - `POST /api/billing/webhook`: raw-body billing webhook handler.
  - `POST /api/files/upload/init`: authenticated, same-origin upload initialization.
  - `POST /api/files/:id/finalize`: authenticated upload verification and malware scan.
  - `GET /api/files/:id/download`: authenticated clean-file signed download.
  - `GET /api/scheduled/cleanupFileAssets`: bearer CRON_SECRET protected cleanup.
  - `POST /api/scheduled/cleanupFileAssets`: legacy authenticated cron identity route.
- Vercel rewrites all `/api/:path*` requests through `/api?__path=/api/:path*`; health routes use the same gateway. Do not alter this without gateway tests.
- Vercel function `api/index.ts` maxDuration is 60 seconds. Vercel Cron entries currently include cleanupFileAssets at `0 3 * * *` and processDocumentTasks at `30 4 * * *`.

### tRPC namespaces found in `server/routers.ts`

`capabilities`, `aiProviders`, `userConnectors`, `aiAssistant`, `auth`, `waitlist`, `lead`, `contractAcknowledgment`, `guestDemo`, `traces`, `performance`, `evaluation`, `oauthTests`, `admin`, `search`, `changelog`, `workDesk`, `files`, `scholarship`, `privacy`, `access`, `creative`.

Selected procedures and evidenced contracts:
- `auth.me`, `auth.captchaConfig`, `auth.verifyCaptcha({token})`, `auth.logout`.
- `userConnectors.list`, `connect({provider, apiKey})`, `test`, `disconnect`; provider enum is OpenRouter, Gemini, OpenAI and xAI.
- `aiProviders.status`, `test({provider,prompt})`, `benchmark({provider})`; admin-only.
- `workDesk`: conversations, conversation search/messages, rename/pin/archive/delete, usage, text-task create/start/save/retry/get/cancel, document-task list/create/process/get/cancel/retry.
- `files.policy`, `files.list`.
- `lead.preview`, `compose`, `list`, `save`, `update`, `activities`.
- `creative.list`, public preview, jobPlan and request.
- `scholarship.status`, `application`, `submit({language,country,institution,verificationMethod,evidenceReferenceHash,ageAttested18Plus:true})`, `consume({units})`.
- `traces.list`, `traces.create`; trace create validates bounded metadata, status and step arrays.
- `evaluation`: benchmark/gate listing, admin record and Bengali benchmark.
- `admin.operations.snapshot`, admin deletion/changelog/searchAnalytics/connectors/imageGeneration/traces/scholarship.
- `privacy.requestDeletion({email,scope,details,identityConfirmed:true})`.
- `access.list`, `access.create`; `contractAcknowledgment.status/create/list/open/markViewed/confirm`.

**Complete route index:** [docs/api-contracts.md](api-contracts.md) lists all 90 tRPC procedures with logical route, GET/POST method, public/protected/admin authorization and inline/imported input schema reference. The router declares no `.output(zodSchema)` validators; response types are inferred from handler return types. Service-level output fields and stable error codes therefore still need explicit contract documentation and tests before external API consumers are supported.

## 4. Database inventory

Live Supabase project discovered: `wleytsrflhboyevhigiu`, region `ap-south-1`, PostgreSQL 17.6, status `ACTIVE_HEALTHY`. Read-only catalog inspection found application tables across `public` and `private`; RLS is enabled on the inspected application tables, with several private tables also using FORCE RLS. This is not a policy correctness certification.

### Public domain tables observed

- Identity/entitlements: `users`, `user_plans`, `student_pro_entitlements`, `student_pro_usage_counters`.
- Workspace: `workspaces`, `workspace_members`.
- Conversation: `conversations`, `messages`, `saved_items`.
- AI/usage: `ai_provider_rate_limits`, `ai_usage_logs`, `inference_usage`, `usage_counters`, `usage_logs`, `image_generation_usage`, `image_generation_daily_users`, `generated_images`.
- Files: `file_assets`, `dsai_r2_usage_counters`.
- Connectors/secrets governance: `integration_connectors`, `api_keys`, `key_audit_logs`, `key_delegations`.
- CRM: `lead_records`, `lead_activities`.
- Operations: `agent_traces`, `benchmark_runs`, `performance_snapshots`, `release_gate_checks`, `oauth_test_runs`.
- Governance/content: `access_cases`, `billing_webhook_events`, `changelog_entries`, `data_lifecycle_events`, `deletion_requests`, `search_analytics`, `waitlist_signups`.
- Scholarship: `student_scholarship_applications`, `student_scholarship_programs`.
- A `v_daily_cost` view is also present; views need independent security_invoker/privilege review.

### Private domain tables observed

- `ai_provider_quota_events`.
- `contract_acknowledgments`, `contract_acknowledgment_events`.
- `document_knowledge_documents`, `document_knowledge_chunks`.
- `document_tasks`, `document_task_events`.
- `file_scan_history`, `malware_signatures`, `threat_intel_sync_runs`.
- `image_generation_provider_daily_usage`, `image_generation_provider_minute_usage`.
- `user_connector_credentials`, `user_connector_rate_limits`, `user_connector_audit_log`.
- `workdesk_conversation_messages`, `workdesk_text_conversations`, `workdesk_text_tasks`, `workdesk_text_task_events`, `workdesk_usage_events`.

The live catalog reports 40 public tables plus one view, 20 private tables and 566 application columns (363 public, 203 private). All 60 base tables have RLS enabled; 2 public and 18 private tables have FORCE RLS. The live catalog reports 74 policies (57 public, 17 private), 151 indexes (87 public, 64 private), 60 primary keys, 25 unique constraints, 50 foreign keys and 92 check constraints (227 total constraints from pg_constraint). The complete live catalog snapshot is in [docs/database-schema.md](database-schema.md), including all 566 column definitions, constraints, index definitions and RLS policy expressions. The repository tree currently has 67 migration files, while the live Supabase ledger reports 75 applied migrations (latest version `20261201045409`), an 8-entry discrepancy. Treat this as migration-history drift; do not apply migrations as part of discovery.

## 5. Background jobs, queues and events

- Vercel Cron in `vercel.json`: file-asset cleanup daily; document task processor daily. Hobby limit is respected by the two configured entries.
- Live Supabase Cron currently has `dsai-workdesk-document-worker` active every minute; the latest 20 recorded executions all returned `succeeded` / `1 row`. `dsai-malwarebazaar-daily-sync` is present but disabled. Command text and credentials were not retrieved. Vercel has two daily jobs (cleanup and document task processor); verify actual recent invocations and overlap behavior separately.
- Work Desk document and text tasks have durable tables, task-event history, attempt counters, retry timestamps, leases/idempotency-related fields and status transitions in migrations/source.
- File upload is a control-plane flow: signed private upload, owner-scoped quarantine row, checksum/signature validation, scanner verdict and short-lived download URL.
- Billing webhook: `POST /api/billing/webhook`; signature verification, provider-specific idempotency and reconciliation need explicit tests.
- User connector audit: append-only action records for add/validate/rotate/disconnect/test; audit write errors are caught and logged so they do not break user flows. Whether this meets required audit durability is an open risk.

## 6. Integrations and connectors

- Supabase Auth + PostgreSQL + Storage; Supabase Cron/pg_net appear in migrations.
- Cloudflare Turnstile CAPTCHA.
- AI provider paths in code include OpenRouter, Gemini, OpenAI, xAI and Cloudflare; the free-only guard and per-provider routing/quota must be preserved.
- User-installed connector catalog in `server/userConnectors.ts`: OpenRouter (free route, account/model availability dependent), Gemini (account/quota/billing dependent), OpenAI and xAI (paid API; not allowed as silent free-mode fallback). BYOK keys are AES-GCM encrypted with owner/provider AAD and key IDs; plaintext keys must never enter logs, analytics or UI.
- Private object storage adapters support Supabase Storage and Cloudflare R2 paths; exact production provider state and retention require runtime verification.
- YARA scanner is represented in file-upload source. PR #219 (open at audit time) proposes retiring MalwareBazaar hash-intelligence code paths and aligning the Render YARA service; it is not merged evidence.
- AI Hub is a public directory; listing an external product does not mean DSAI has OAuth/API integration or permission to act on the user's account.

For each OAuth integration, provider-specific scopes, refresh-token handling, revocation and webhook status must be recorded from implementation and live provider configuration. No OAuth scope is inferred from a display label.

## 7. Roles, permissions, plans and quotas

- Frontend route access levels: `public`, `member`, `admin`.
- `/workspace`, `/documents`, `/creative-studio`, `/lead-composer` are member routes; `/admin/**`, `/agents/**`, `/traces/**`, `/integration-pilot/**` are admin routes.
- Server tRPC uses public/protected/admin procedures. Server authorization is authoritative; hiding a menu item is not authorization.
- User connector provider set: OpenRouter, Gemini, OpenAI, xAI. Paid APIs are not Work Desk free-mode execution paths.
- Work Desk daily task limit is configured by `WORKDESK_DAILY_TASK_LIMIT` with default 20 in current product policy.
- Creative Studio source currently declares daily image quota default 2.
- Scholarship submission requires explicit 18+ attestation and supports institutional email/manual review/provider assertion modes.
- Full plan/entitlement matrix, effective quotas per role and provider, and enforcement parity between UI/API/database are not yet fully reconciled. Do not expose a paid entitlement or silently charge a user.

## 8. Files, privacy, security and retention

- File upload control plane enforces authenticated same-origin initialization, bounded metadata, MIME/extension match, SHA-256 and signature checks, private quarantine, live scanner requirement and clean-only signed downloads.
- Source constants include file max size and retention days; current UI policy must read `files.policy` rather than duplicate values.
- Document knowledge uses private document/chunk tables and vector embeddings; retrieval access must remain owner-scoped.
- Security controls found: request IDs, security headers, request telemetry, rate limits, Turnstile, auth gates, explicit private-schema RLS, connector key encryption and audit records.
- Data lifecycle/deletion requests exist. Retention periods for every table, log, export, connector secret, conversation and backup need a single verified retention matrix.
- Never log secrets, full uploaded content, access tokens, plaintext API keys or unnecessary personal data.

### High-priority authorization finding — Workspace membership

The live policy catalog shows `public.workspace_members` has a permissive `INSERT` policy `insert_own_memberships` with check `user_id = auth.uid() AND role = 'owner'`, without checking that the target workspace was created by the caller or that the caller was already authorized to invite members. The `authenticated` database role has `INSERT`, `SELECT`, `UPDATE` and `DELETE` table grants on this table, although the observed RLS policy set contains no `UPDATE` or `DELETE` allow policy. `public.workspaces` is readable by its creator or a member. `public.api_keys` has a membership-based SELECT policy, but the `authenticated` role currently has no SELECT table grant on `api_keys`; direct PostgREST key-row access is therefore not established by this finding. This is a confirmed policy/grant design weakness and a potential cross-workspace owner escalation through membership state; no exploit attempt or data mutation was performed. Keep workspace invitations, switching and shared-key features disabled until an isolated migration removes direct self-promotion and a negative RLS integration test proves cross-workspace membership insertion is denied. Do not fix by adding a policy subquery that recursively invokes the `workspaces`/`workspace_members` policies; use a reviewed server-only membership creation path.

## 9. AI/agent capabilities and operational controls

- AI assistant and provider routing, provider status/benchmarks, Bengali benchmarks, creative agent/pipeline, lead agent/action plan, Work Desk task orchestration and trace recording exist in source.
- Trace statuses include queued, running, paused_for_approval, completed and failed. Trace input schema records agent identity, provider mode, steps, approval flag and evidence count.
- No general-purpose isolated agent sandbox is proven by the audited tree. Do not claim sandbox isolation, arbitrary computer use or autonomous cross-service execution without separate runtime evidence.
- Required future contract: immutable run ID, user/thread ownership, bounded plan/tool schemas, per-tool authorization, human approval for consequential actions, cancellation, idempotency, timeouts, output scanning, citations and audit record.
- Cost estimates must be labelled estimates and must never imply a charge or guaranteed price.

## 10. Error handling, analytics and acceptance baseline

- Client: TanStack Query retry/cache, global query/mutation error subscribers, unauthorized redirect preserving `returnTo`, ErrorBoundary, network status and toast.
- Server: request ID, HTTP completion telemetry, rate limits and stable error codes on file routes. tRPC error mapping and correlation coverage require endpoint-by-endpoint audit.
- Analytics currently include search terms and operational telemetry; a consistent product analytics event taxonomy is not evidenced across every service.
- Each service acceptance criterion must include: authorized owner access; Zod input validation; typed response; safe idempotency for writes; audit event for sensitive mutations; deterministic empty/loading/error/offline/retry states; keyboard/screen-reader support; responsive mobile behavior; no false success; tests for authorization, cross-user isolation, failure injection and recovery.

## 11. Release and deployment state

- Vercel project `dsai` reports framework `vite`; latest Production deployment is `READY` on `main` commit `6147357a1f3633388897cb968c5f2852f2c41a80` (deployment `dpl_9DZ4KB6VYy4y8hMj34mX8si9GJCL`). The production domain list includes `dsai-hub.vercel.app` and `dsai-one.vercel.app`. READY is deployment state, not end-to-end acceptance.
- Render workspace was discovered read-only. `dsai-yara-free` is a Free web service on `main`, configured with `/readyz` health-check path and auto-deploy after checks pass; its latest deploy of main `6147357a` is `live` and its build/deploy events succeeded. `dsai-yara-scanner` is a second Free service on `main` with no health-check path configured; its latest deploy of the same commit is also `live`. These duplicate scanner services are a configuration/ownership ambiguity; do not delete either without the security PR's reviewed decision.
- A separate Free service `dsai-yara-pr219-acceptance` is configured on `fix/yara-only-release-20261202`, with auto-deploy disabled and no health-check path; its latest deployment is live on commit `180348e8`. This is a non-production acceptance service candidate, but its exact source SHA does not match the current PR #219 head `db82f5a6` based on the PR snapshot, so it is not yet proven to be the exact tested PR artifact.
- Render request/app logs for `dsai-yara-free` returned no records in the queried window `2026-12-01T19:30:00Z` through the tool's current end time. No live `/readyz` response was obtained in this audit; therefore scanner runtime health is **UNVERIFIED**, despite the Render deploy being live.
- PR #219 (`fix/yara-only-release-20261202`) remains open and separate from this documentation branch. Its description states production scanner URL/key configuration; secret values were not retrieved or exposed in this inventory.
- No production deployment, database migration, secret change, provider activation, payment action or infrastructure change was performed for this inventory.

## 12. Assumption register and reversible delivery plan

| ID | Assumption | Safe default | Validation | Fallback / reversible change |
|---|---|---|---|---|
| A1 | Existing Vite frontend remains authoritative | Keep Vite/React | route and build tests | isolate any future framework migration behind separate branch |
| A2 | tRPC remains primary BFF | add typed procedures, no duplicate REST API | router contract tests | feature flag and keep old procedure |
| A3 | PostgreSQL/Supabase remains source of truth | no schema mutation during audit | live catalog + migration diff | additive migration only after explicit release gate |
| A4 | public AI Hub is a directory | label listed vs integrated | connector registry/source check | remove misleading action; preserve directory |
| A5 | Free mode means no silent paid fallback | block paid provider routes | provider routing tests | explicit user BYOK cost consent only |
| A6 | files are untrusted until clean verdict | quarantine and deny processing/download | scanner integration test | remain quarantined on scanner outage |
| A7 | admin is server-authorized | adminProcedure + DB policy | cross-user/role tests | deny on auth ambiguity |
| A8 | analytics must minimize data | event metadata only | schema/privacy review | disable event capture without affecting core workflow |
| A9 | notifications/global search/command palette may be incomplete | do not fabricate data/actions | API and page inspection | expose only supported actions |
| A10 | Render scanner environment is separate | no account/workspace guessing | inspect selected Render workspace and service deployment | keep runtime/secret validation unverified until health and config metadata are proven |

## 13. Next discovery gates

1. Generate complete tRPC input/output contract matrix from all nested routers.
2. Export table columns, FK/unique/check constraints, indexes, RLS policies and grants from live catalog; review views and functions separately.
3. Reconcile all repository migrations with Supabase migration ledger; do not apply anything.
4. Inspect effective Supabase Cron jobs and run history.
5. Verify the exact non-production scanner service commit, health endpoint, runtime logs and secret presence without revealing secret values.
6. Export Render/Vercel environment variable names and configuration metadata without reading secret values.
7. Verify storage bucket policies, provider scopes, webhook signatures and rate-limit behavior.
8. Build service-specific API/UI/error/permission/analytics acceptance matrices; then implement one service at a time.

**Evidence rule:** a source file, migration, configuration flag or dashboard status proves that code/configuration exists; it does not by itself prove successful production execution.
