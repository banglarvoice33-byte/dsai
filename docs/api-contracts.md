# DSAI API Contract Index

**Source:** `server/routers.ts` on `main` @ `6147357a1f3633388897cb968c5f2852f2c41a80`  
**Transport:** tRPC 11 over `/api/trpc`; batched HTTP link; query = GET, mutation = POST.  
**Authorization:** `public` = no session required at procedure layer; `protected` = authenticated user required; `admin` = authenticated administrator required.  
**Response contract:** the router does not declare explicit `.output(zodSchema)` validators for these procedures. Response types are inferred from each handler's TypeScript return type and SuperJSON serialization. Exact response fields must be read from the named handler/service function; they must not be invented or assumed.  
**Input contract:** exact inline Zod expression or imported schema reference shown below. `—` means no explicit input schema.

| tRPC procedure | HTTP | Auth | Request schema / source |
|---|---:|---|---|
| `/api/trpc/capabilities.snapshot` | GET | protected | `—` (routers.ts:65) |
| `/api/trpc/aiProviders.status` | GET | admin | `—` (routers.ts:68) |
| `/api/trpc/aiProviders.test` | POST | admin | `z.object({ provider: z.enum(["openrouter", "xai", "openai", "gemini", "cloudflare"]), prompt: z.string().trim().min(1).max(4000) })` (routers.ts:69) |
| `/api/trpc/aiProviders.benchmark` | POST | admin | `z.object({ provider: z.enum(["openrouter", "xai", "openai", "gemini", "cloudflare"]) })` (routers.ts:70) |
| `/api/trpc/userConnectors.list` | GET | protected | `—` (routers.ts:73) |
| `/api/trpc/userConnectors.connect` | POST | protected | `z.object({ provider: z.enum(USER_CONNECTOR_PROVIDERS), apiKey: z.string().trim().min(12).max(4096), })` (routers.ts:74) |
| `/api/trpc/userConnectors.test` | POST | protected | `z.object({ provider: z.enum(USER_CONNECTOR_PROVIDERS) })` (routers.ts:99) |
| `/api/trpc/userConnectors.disconnect` | POST | protected | `z.object({ provider: z.enum(USER_CONNECTOR_PROVIDERS) })` (routers.ts:116) |
| `/api/trpc/aiAssistant.providerStatus` | GET | protected | `—` (routers.ts:123) |
| `/api/trpc/aiAssistant.complete` | POST | protected | `z.object({ prompt: z.string().trim().min(3).max(4000).optional(), messages: aiConversationHistorySchema.optional(), allowGemini: z.boolean().optional().default(false), }).refine(input => Boolean(input.prompt) !== Boolean(input.messages), { message: "Provide either a single prompt or a conversation history.", })` (routers.ts:124) |
| `/api/trpc/auth.me` | GET | public | `—` (routers.ts:165) |
| `/api/trpc/auth.captchaConfig` | GET | public | `—` (routers.ts:166) |
| `/api/trpc/auth.verifyCaptcha` | POST | public | `z.object({ token: z.string().min(1).max(4096) })` (routers.ts:167) |
| `/api/trpc/auth.logout` | POST | public | `—` (routers.ts:168) |
| `/api/trpc/waitlist.join` | POST | public | `z.object({ email: z.string().email().max(320), interest: interestSchema.default("both"), language: z.string().max(16).default("bn") })` (routers.ts:175) |
| `/api/trpc/lead.preview` | POST | public | `leadIntakeSchema` (routers.ts:180) |
| `/api/trpc/lead.compose` | POST | protected | `multilingualLeadInputSchema.extend({ requestId: z.string().uuid() })` (routers.ts:183) |
| `/api/trpc/lead.list` | GET | protected | `z.object({ limit: z.number().int().min(1).max(100).default(50) }).optional()` (routers.ts:189) |
| `/api/trpc/lead.save` | POST | protected | `z.object({ requestId: z.string().uuid().optional(), title: z.string().trim().min(1).max(240), company: z.string().trim().max(180).optional(), contactName: z.string().trim().min(2).max(160), email: z.string().trim().email().max(320).optional(), phone: z.string().trim().max(40).optional(), website: z.string().trim().url().max(500).optional(), source: z.string().trim().min(1).max(120).default("user-entered"), sourceUrl: z.string().trim().url().max(1000).optional(), sourceEvidence: z.string().max(5000).optional(), country: z.string().trim().max(80).optional(), language: z.string().trim().max(80).optional(), industry: z.string().trim().max(80).optional(), notes: z.string().max(5000).optional(), draftSubject: z.string().trim().max(240).optional(), draftBody: z.string().max(4000).optional(), }).refine(input => Boolean(input.email \|\| input.phone), { message: "একটি বৈধ ইমেইল অথবা ফোন নম্বর প্রয়োজন।", path: ["email"], })` (routers.ts:192) |
| `/api/trpc/lead.update` | POST | protected | `z.object({ id: z.number().int().positive(), status: leadStatusSchema.optional(), notes: z.string().max(5000).nullable().optional(), nextFollowUpAt: z.date().nullable().optional(), })` (routers.ts:237) |
| `/api/trpc/lead.activities` | GET | protected | `z.object({ leadId: z.number().int().positive(), limit: z.number().int().min(1).max(100).default(50) })` (routers.ts:245) |
| `/api/trpc/contractAcknowledgment.status` | GET | protected | `—` (routers.ts:250) |
| `/api/trpc/contractAcknowledgment.create` | POST | protected | `z.object({ title: z.string().trim().min(1).max(240), body: z.string().min(1).max(30000), recipientName: z.string().trim().min(2).max(160), recipientEmail: z.string().trim().email().max(320), })` (routers.ts:251) |
| `/api/trpc/contractAcknowledgment.list` | GET | protected | `—` (routers.ts:271) |
| `/api/trpc/contractAcknowledgment.open` | POST | public | `z.object({ token: z.string().min(43).max(64) })` (routers.ts:272) |
| `/api/trpc/contractAcknowledgment.markViewed` | POST | public | `z.object({ token: z.string().min(43).max(64) })` (routers.ts:275) |
| `/api/trpc/contractAcknowledgment.confirm` | POST | public | `z.object({ token: z.string().min(43).max(64), acknowledgmentName: z.string().trim().min(2).max(160) })` (routers.ts:278) |
| `/api/trpc/guestDemo.preview` | POST | public | `z.object({ prompt: z.string().trim().min(1).max(800), language: z.enum(["bn", "en"]).default("bn") })` (routers.ts:283) |
| `/api/trpc/traces.list` | GET | protected | `z.object({ limit: z.number().int().min(1).max(50).default(50) }).optional()` (routers.ts:288) |
| `/api/trpc/traces.create` | POST | protected | `z.object({ traceKey: z.string().trim().min(8).max(96), agentId: z.string().trim().min(1).max(80), agentName: z.string().trim().min(1).max(120), department: z.string().trim().min(1).max(160), status: traceStatusSchema, providerMode: providerModeSchema, requestLabel: z.string().trim().min(1).max(240), evidenceCount: z.number().int().min(0).max(10000), approvalRequired: z.boolean(), steps: z.array(z.object({ id: z.string().max(96), label: z.string().max(180), role: z.string().max(120), status: z.enum(["started", "completed", "blocked", "failed"]), startedAt: z.number().int().positive(), endedAt: z.number().int().positive().optional(), note: z.string().max(500).optional() })).max(30), startedAt: z.number().int().positive(), endedAt: z.number().int().positive().optional() })` (routers.ts:289) |
| `/api/trpc/performance.list` | GET | protected | `z.object({ limit: z.number().int().min(1).max(100).default(100) }).optional()` (routers.ts:292) |
| `/api/trpc/performance.record` | POST | admin | `z.object({ module: z.string().trim().min(1).max(120), route: z.string().trim().min(1).max(160), p50Ms: z.number().int().min(0).max(600000), p95Ms: z.number().int().min(0).max(600000), errorRateBps: z.number().int().min(0).max(10000), sampleCount: z.number().int().min(0).max(1000000), source: z.enum(["lab", "field", "synthetic"]) })` (routers.ts:293) |
| `/api/trpc/evaluation.listBenchmarks` | GET | protected | `z.object({ limit: z.number().int().min(1).max(30).default(30) }).optional()` (routers.ts:296) |
| `/api/trpc/evaluation.recordBenchmark` | POST | admin | `z.object({ suiteVersion: z.string().trim().min(1).max(40), language: z.string().trim().max(16).default("bn"), status: benchmarkStatusSchema, scoreBps: z.number().int().min(0).max(10000), sampleCount: z.number().int().min(0).max(100000), resultJson: z.string().max(20000) })` (routers.ts:297) |
| `/api/trpc/evaluation.runBengali` | POST | admin | `—` (routers.ts:298) |
| `/api/trpc/evaluation.listGates` | GET | protected | `z.object({ limit: z.number().int().min(1).max(100).default(100) }).optional()` (routers.ts:299) |
| `/api/trpc/evaluation.recordGate` | POST | admin | `z.object({ name: z.string().trim().min(1).max(160), category: gateCategorySchema, status: gateStatusSchema, thresholdLabel: z.string().trim().max(180), observedLabel: z.string().trim().max(180), details: z.string().trim().max(1000) })` (routers.ts:300) |
| `/api/trpc/oauthTests.list` | GET | protected | `z.object({ limit: z.number().int().min(1).max(50).default(50) }).optional()` (routers.ts:303) |
| `/api/trpc/oauthTests.record` | POST | protected | `z.object({ provider: z.string().trim().min(1).max(80), scenario: oauthScenarioSchema, outcome: benchmarkStatusSchema, scopes: z.string().trim().max(1000), detail: z.string().trim().max(1000) })` (routers.ts:304) |
| `/api/trpc/admin.operations.snapshot` | GET | admin | `—` (routers.ts:308) |
| `/api/trpc/admin.deletion.list` | GET | admin | `—` (routers.ts:311) |
| `/api/trpc/admin.deletion.update` | POST | admin | `z.object({ id: z.number().int().positive(), status: deletionStatusSchema, operatorNote: z.string().trim().max(2000).optional() })` (routers.ts:312) |
| `/api/trpc/admin.changelog.list` | GET | admin | `—` (routers.ts:315) |
| `/api/trpc/admin.changelog.create` | POST | admin | `z.object({ version: z.string().trim().min(1).max(40), title: z.string().trim().min(2).max(180), summary: z.string().trim().min(2).max(500), content: z.string().trim().min(2).max(12000), category: changelogCategorySchema.default("feature") })` (routers.ts:316) |
| `/api/trpc/admin.changelog.setStatus` | POST | admin | `z.object({ id: z.number().int().positive(), status: changelogStatusSchema })` (routers.ts:317) |
| `/api/trpc/admin.searchAnalytics.list` | GET | admin | `z.object({ limit: z.number().int().min(1).max(100).default(50) }).optional()` (routers.ts:320) |
| `/api/trpc/admin.connectors.list` | GET | admin | `—` (routers.ts:323) |
| `/api/trpc/admin.connectors.test` | POST | admin | `z.object({ slug: z.string().min(1).max(80) })` (routers.ts:324) |
| `/api/trpc/admin.connectors.setEnabled` | POST | admin | `z.object({ slug: z.string().min(1).max(80), enabled: z.boolean() })` (routers.ts:325) |
| `/api/trpc/admin.imageGeneration.status` | GET | admin | `—` (routers.ts:328) |
| `/api/trpc/admin.traces.list` | GET | admin | `z.object({ limit: z.number().int().min(1).max(100).default(100) }).optional()` (routers.ts:331) |
| `/api/trpc/admin.scholarship.list` | GET | admin | `—` (routers.ts:334) |
| `/api/trpc/admin.scholarship.review` | POST | admin | `z.object({ id: z.number().int().positive(), status: scholarshipReviewStatusSchema, reviewerNote: z.string().trim().max(1000).optional() })` (routers.ts:335) |
| `/api/trpc/search.record` | POST | public | `z.object({ term: z.string().trim().min(2).max(240), source: searchSourceSchema.default("homepage") })` (routers.ts:339) |
| `/api/trpc/changelog.published` | GET | public | `—` (routers.ts:347) |
| `/api/trpc/workDesk.openRouterFreeModels` | GET | protected | `—` (routers.ts:350) |
| `/api/trpc/workDesk.textTasks` | GET | protected | `z.object({ limit: z.number().int().min(1).max(50).default(30) }).optional()` (routers.ts:354) |
| `/api/trpc/workDesk.conversations` | GET | protected | `z.object({ limit: z.number().int().min(1).max(100).default(30), includeArchived: z.boolean().optional().default(false), }).optional()` (routers.ts:357) |
| `/api/trpc/workDesk.usage` | GET | protected | `z.object({ limit: z.number().int().min(1).max(100).default(50), periodDays: z.union([z.literal(7), z.literal(30), z.literal(90)]).nullable().default(30), }).optional()` (routers.ts:366) |
| `/api/trpc/workDesk.searchConversations` | GET | protected | `z.object({ query: z.string().trim().min(2).max(120), limit: z.number().int().min(1).max(100).default(30), includeArchived: z.boolean().optional().default(false), })` (routers.ts:379) |
| `/api/trpc/workDesk.conversationMessages` | GET | protected | `z.object({ conversationId: z.string().uuid(), limit: z.number().int().min(1).max(200).default(100), cursor: z.object({ createdAt: z.string().datetime({ offset: true }), taskId: z.string().uuid(), roleOrder: z.union([z.literal(0), z.literal(1)]), }).optional(), })` (routers.ts:386) |
| `/api/trpc/workDesk.renameConversation` | POST | protected | `z.object({ conversationId: z.string().uuid(), title: z.string().trim().min(1).max(160) })` (routers.ts:402) |
| `/api/trpc/workDesk.setConversationPinned` | POST | protected | `z.object({ conversationId: z.string().uuid(), pinned: z.boolean() })` (routers.ts:409) |
| `/api/trpc/workDesk.setConversationArchived` | POST | protected | `z.object({ conversationId: z.string().uuid(), archived: z.boolean() })` (routers.ts:416) |
| `/api/trpc/workDesk.deleteConversation` | POST | protected | `z.object({ conversationId: z.string().uuid() })` (routers.ts:423) |
| `/api/trpc/workDesk.createTextTask` | POST | protected | `z.object({ prompt: z.string().trim().min(3).max(12000), idempotencyKey: z.string().trim().min(16).max(128), language: z.enum(["bn", "en", "auto"]).default("bn"), provider: z.enum(["openrouter", "gemini"]).optional(), providerConsent: z.boolean().optional(), requestedModel: z.string().trim().min(1).max(160).optional(), conversationId: z.string().uuid().optional() }).superRefine((input, context) => { if (input.provider === "gemini" && input.providerConsent !== true) context.addIssue({ code: "custom", path: ["providerConsent"], message: "Gemini provider billing consent is required." }); if (input.provider === "gemini" && input.requestedModel) context.addIssue({ code: "custom", path: ["requestedModel"], message: "Model selection is available only for OpenRouter Free models." }); })` (routers.ts:430) |
| `/api/trpc/workDesk.startTextTask` | POST | protected | `z.object({ taskId: z.string().uuid() })` (routers.ts:443) |
| `/api/trpc/workDesk.saveTextTaskResult` | POST | protected | `z.object({ taskId: z.string().uuid(), editedResult: z.string().min(1).max(250000) })` (routers.ts:450) |
| `/api/trpc/workDesk.retryTextTask` | POST | protected | `z.object({ taskId: z.string().uuid(), providerConsent: z.boolean().optional() })` (routers.ts:464) |
| `/api/trpc/workDesk.textTask` | GET | protected | `z.object({ taskId: z.string().uuid() })` (routers.ts:474) |
| `/api/trpc/workDesk.cancelTextTask` | POST | protected | `z.object({ taskId: z.string().uuid() })` (routers.ts:479) |
| `/api/trpc/workDesk.tasks` | GET | protected | `z.object({ limit: z.number().int().min(1).max(50).default(30) }).optional()` (routers.ts:484) |
| `/api/trpc/workDesk.processPending` | POST | protected | `—` (routers.ts:487) |
| `/api/trpc/workDesk.task` | GET | protected | `z.object({ taskId: z.string().uuid() })` (routers.ts:489) |
| `/api/trpc/workDesk.createTask` | POST | protected | `z.object({ fileAssetId: z.number().int().positive(), idempotencyKey: z.string().trim().min(16).max(128), language: z.enum(["bn", "en", "auto"]).default("bn"), })` (routers.ts:496) |
| `/api/trpc/workDesk.cancelTask` | POST | protected | `z.object({ taskId: z.string().uuid() })` (routers.ts:518) |
| `/api/trpc/workDesk.retryTask` | POST | protected | `z.object({ taskId: z.string().uuid() })` (routers.ts:525) |
| `/api/trpc/files.policy` | GET | protected | `—` (routers.ts:541) |
| `/api/trpc/files.list` | GET | protected | `—` (routers.ts:549) |
| `/api/trpc/scholarship.status` | GET | protected | `—` (routers.ts:554) |
| `/api/trpc/scholarship.application` | GET | protected | `—` (routers.ts:555) |
| `/api/trpc/scholarship.submit` | POST | protected | `z.object({ language: z.string().max(16).default("bn"), country: z.string().trim().min(2).max(80), institution: z.string().trim().min(2).max(180), verificationMethod: scholarshipVerificationSchema.default("manual_review"), evidenceReferenceHash: z.string().trim().max(128).optional(), ageAttested18Plus: z.literal(true) })` (routers.ts:556) |
| `/api/trpc/scholarship.consume` | POST | protected | `z.object({ units: z.number().int().min(1).max(10).default(1) })` (routers.ts:557) |
| `/api/trpc/privacy.requestDeletion` | POST | public | `z.object({ email: z.string().email().max(320), scope: deletionScopeSchema, details: z.string().trim().max(2000).optional(), identityConfirmed: z.literal(true) })` (routers.ts:560) |
| `/api/trpc/access.list` | GET | protected | `—` (routers.ts:563) |
| `/api/trpc/access.create` | POST | protected | `z.object({ title: z.string().trim().min(2).max(180), workflow: workflowSchema, language: z.string().max(16).default("bn"), riskLevel: riskSchema.default("medium"), notes: z.string().max(5000).optional(), })` (routers.ts:564) |
| `/api/trpc/creative.list` | GET | protected | `—` (routers.ts:575) |
| `/api/trpc/creative.preview` | POST | public | `z.object({ mode: z.enum(["text-to-image", "text-to-video", "image-to-video"]), prompt: z.string().trim().min(3).max(4000), variationCount: z.union([z.literal(2), z.literal(3)]).optional(), durationSeconds: z.number().int().min(1).max(30).optional(), aspectRatio: z.string().trim().max(20).optional(), sourceAssetId: z.string().trim().max(128).optional(), rightsConfirmed: z.boolean(), safetyAcknowledged: z.boolean() })` (routers.ts:576) |
| `/api/trpc/creative.jobPlan` | POST | protected | `z.object({ requestId: z.string().trim().min(1).max(128), mode: z.enum(["text-to-image", "text-to-video", "image-to-video"]), prompt: z.string().trim().min(3).max(4000), estimatedCredits: z.number().int().min(1).max(1000), rightsConfirmed: z.boolean(), safetyAcknowledged: z.boolean() })` (routers.ts:579) |
| `/api/trpc/creative.request` | POST | protected | `z.object({ prompt: z.string().trim().min(3).max(4000), tier: tierSchema.default("free") })` (routers.ts:582) |

## Direct Express routes

| Method | Path | Auth / guard | Request / response |
|---|---|---|---|
| GET | `/health` | Public liveness | No body; health status |
| GET | `/healthz` | Public liveness | No body; health status |
| GET | `/readyz` | Public readiness | No body; DB readiness state |
| POST | `/api/billing/webhook` | Provider signature verification | Raw provider payload; handler-specific acknowledgement |
| POST | `/api/files/upload/init` | Authenticated, same-origin | Bounded file metadata; signed upload instructions |
| POST | `/api/files/:id/finalize` | Authenticated owner | Upload finalization; scan/asset state |
| GET | `/api/files/:id/download` | Authenticated owner + clean verdict | No body; short-lived signed download redirect/URL |
| GET | `/api/scheduled/cleanupFileAssets` | `CRON_SECRET` bearer | No body; cleanup result |
| POST | `/api/scheduled/cleanupFileAssets` | Legacy authenticated cron identity | No body; cleanup result |

## Contract interpretation rules

1. The actual HTTP URL includes the tRPC procedure path and batching metadata; the table names the logical procedure path.
2. For any mutation that changes data, verify ownership, role, quota, idempotency and audit behavior in its implementation, not just its procedure wrapper.
3. The tRPC router currently exposes imported schemas for several procedures (e.g. `aiConversationHistorySchema`, `leadIntakeSchema`, `multilingualLeadInputSchema`) whose full definitions live in their source modules.
4. Direct REST response bodies and service-specific response fields require implementation-level inspection; no undocumented output shape is inferred from UI use.
5. This index is a source snapshot, not a generated public OpenAPI contract. Generate a machine-readable contract only after adding explicit response validators and stable error schemas.
