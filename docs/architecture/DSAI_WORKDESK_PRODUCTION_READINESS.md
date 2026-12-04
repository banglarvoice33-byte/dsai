# DSAI Work Desk — Production Readiness & Architecture Handover

**Prepared:** 2026-12-02  
**Scope:** Bengali-first Work Desk, OpenAI API BYOK, provider quality, UX, reliability, security and release gates.  
**Status:** Architecture handover draft; this document does not authorize merge, production deployment, database migration, provider activation or paid inference.

## 1. Executive decision

DSAI should not claim feature parity with ChatGPT. ChatGPT is an integrated OpenAI product; an OpenAI API key provides model access, not ChatGPT's complete product stack, orchestration, tools, safety operations, memory or interface.

The correct product promise is: **a reliable, transparent, Bengali-first work environment that uses selected AI providers responsibly and helps users complete specific tasks.**

Recommendation: keep the full production release **NO-GO** until the release gates in section 8 pass. A controlled internal or invited beta may be considered only after authorization, monitoring and data-handling gates are satisfied.

Never imply OpenAI endorsement, partnership, certification or that DSAI is ChatGPT. Keep ChatGPT app (Direct Use) separate from OpenAI API (BYOK).

## 2. Existing architecture observed

The current implementation is a Vite 7 + React 19 client, Wouter routing, Express + tRPC 11 server, and Postgres/Supabase persistence, deployed through Vercel. It is not a Next.js application.

The Work Desk already contains meaningful foundations:
- Bengali-first prompt instructions and Bengali/English/automatic language selection.
- Persistent conversations, messages, task history, search, pin/archive/delete, result editing and text export.
- Database-backed task lifecycle, idempotency key, cancellation monitoring, manual retry and failure/charge-state tracking.
- Owner-scoped encrypted provider connectors for BYOK; provider credentials are not sent to the browser.
- Explicit per-request paid-provider consent and Groq age attestation.
- Provider-reported usage normalization; missing token/cost data is not estimated.
- No automatic retry for paid requests with ambiguous provider outcomes; no silent paid-provider fallback.
- File upload/OCR surface, speech input/output controls, mobile composer and usage dashboard.

These are useful foundations, but they do not by themselves prove production-grade answer quality or end-to-end provider availability.

## 3. OpenAI API quality and model policy

### Current behavior
The OpenAI BYOK adapter currently calls `POST /v1/chat/completions`, uses the owner's API key, selects the server-controlled `gpt-5.6-luna` default, caps the requested output budget at 4,096 tokens, and reads provider-reported usage. The adapter uses a bounded response reader and a 30-second request timeout.

### Product implications
- ChatGPT subscription billing and API Platform billing are separate. Users need clear, provider-specific disclosure before sending paid requests.
- The default model is cost-sensitive; quality and cost should be evaluated against a stronger production model such as GPT-5.6 Sol before changing defaults. Do not silently increase spend.
- The API call is not equivalent to ChatGPT: current adapter does not expose ChatGPT's full product orchestration, hosted tools, memory, UI or safety experience.
- OpenAI model/API availability and account rate limits must be checked at runtime and in provider documentation; model IDs must be server-allowlisted, not user-arbitrary.
- Keep API keys server-side, owner-scoped, encrypted, redact them from logs and error payloads, and support disconnect/rotation.

### Recommended evolution
1. Keep the current Chat Completions adapter stable for the first controlled release.
2. Build a provider-neutral adapter contract and model capability registry (text, vision, tools, structured output, streaming, context/output limits, pricing metadata, lifecycle).
3. Add a separate OpenAI Responses API adapter in a later PR. It should support typed response items, refusal/incomplete states, usage parsing and tool orchestration. Do not silently replace the current adapter until contract tests and multi-turn evaluation pass.
4. Add streaming as a distinct task lifecycle feature (persisted events, resumable stream, cancellation, safe reconnect) rather than a superficial token animation.
5. Keep model selection explicit and cost-aware. Show model/provider and billing owner before paid execution; never infer exact cost if provider pricing/usage is unavailable.

## 4. Bengali answer-quality programme

Create a versioned, human-reviewed Bengali evaluation set before advertising high-quality Bengali assistance. Minimum initial set: 100 representative tasks across:
- Everyday question answering and explanation.
- Bengali writing, rewriting and proofreading.
- Government forms, process guidance and document checklists.
- Summarization and extraction from Bengali/English documents.
- OCR cleanup with uncertain text explicitly marked.
- Research with citations and source verification.
- Tables, structured output and long-form reports.
- Coding and technical explanations in Bengali.
- Multi-turn follow-up, correction and context retention.
- Safety-sensitive requests and refusal/uncertainty handling.

For each case record: prompt, expected properties, prohibited errors, language/register, model/provider, response, token/usage report, latency, and human score. Use synthetic or consented non-sensitive data only; never place real customer documents or API keys in the evaluation corpus.

Score each response on a 1–5 rubric:
1. Factual correctness and groundedness.
2. Instruction following and completeness.
3. Natural, grammatical standard Bengali.
4. Structure, readability and task usefulness.
5. Appropriate uncertainty, citations and safety.

Proposed initial release gates (not claims about current performance):
- Zero critical privacy, credential leakage or authorization failures.
- At least 90% of the evaluation set scores 4/5 or better overall.
- 100% of source-sensitive test cases either cite verifiable sources or explicitly say verification is unavailable; zero fabricated citations.
- 100% of incomplete, refused, timed-out or ambiguous-charge cases are represented honestly in the UI.
- Human review signs off the benchmark results and records known limitations.

Do not use model self-grading as the sole quality measure. Compare at least two model tiers on the same fixed prompts; use blind human review for Bengali naturalness and usefulness.

## 5. Bengali-first UX acceptance

The existing Work Desk has a responsive mobile composer, Bengali labels, usage dashboard, history, files and provider controls. Remaining acceptance must test the whole journey, not only a screenshot or component test.

Required journeys:
1. New user signs in and understands what Work Desk does.
2. User writes a Bengali prompt, selects language, submits, sees progress, receives an answer and understands what happened.
3. User connects their own OpenAI key, sees the provider and billing disclosure, consents to a specific paid request, and can disconnect the key.
4. User understands ChatGPT app vs OpenAI API and that their billing systems are separate.
5. User attaches a document/image, sees scan/extraction status, and knows when the extracted text is included.
6. User sees a failed/uncertain request, can inspect status and does not accidentally create a duplicate paid request.
7. User resumes a multi-turn conversation, searches history, edits/saves a result and exports text.
8. User completes the same journeys on a small Android viewport with Bengali text scaling and the virtual keyboard open.

Visual/accessibility gates:
- Test 320, 360, 390, 768, 1024 and 1440 CSS-pixel viewports; portrait and landscape where relevant.
- No horizontal overflow, clipped Bengali conjuncts, hidden send controls or keyboard-obscured actions.
- Keyboard-only operation, visible focus, correct labels and status announcements; target WCAG 2.2 AA.
- Test 200% zoom, reduced motion, contrast, screen-reader names, empty/loading/error/success states.
- Review real rendered screenshots at mobile/tablet/desktop breakpoints; automated DOM tests alone are insufficient.
- Use consistent Bengali terminology; retain English only for brand names and necessary technical terms, explained at first use.

## 6. Reliability, security and operations

- Keep task state durable in Postgres; do not rely on in-memory queues or process-local cancellation state.
- Preserve idempotency across transport errors. A timeout after upstream submission is an unknown charge outcome, not a safe retry.
- Never auto-retry paid requests after ambiguous outcomes. Retry only when the provider request is known not to have been submitted or after explicit user confirmation.
- Honor provider rate-limit responses and bounded backoff only where the request is safe to retry. Avoid nested retry loops.
- Record request IDs, provider, model, latency, outcome, usage and billing scope. Never log API keys, raw credentials or unnecessary prompt/document contents.
- Set request, response-size, prompt-length, output-token and per-user rate limits. Keep user-owned BYOK spend limits and provider billing controls clearly outside DSAI's control unless verified.
- Add structured error classes for authentication, insufficient credit, rate limit, model unavailable, invalid input, timeout/unknown charge, refusal, incomplete output and provider outage.
- Monitor error rate, timeout rate, unknown-charge rate, p50/p95 latency, output truncation, reported-usage coverage and queue age. Define alert thresholds before beta.
- Provide a privacy/retention matrix for DSAI database, object storage, scanner quarantine and each external provider. Explain that provider retention is governed by the provider's current policy and account settings.

## 7. Rollout plan

### Phase A — release blockers
- Complete exact-head CI for all open PRs.
- Review and merge the restored migration history PR before considering dependent migration changes.
- Resolve workspace membership owner-escalation with the reviewed forward-only migration; separately authorize production migration execution and verify grants/policies afterwards.
- Obtain live non-production YARA `/readyz` and authenticated `/scan` HTTP evidence.
- Validate BYOK adapters with opt-in test accounts and user-owned keys in a non-production environment; record success, usage and error evidence without exposing secrets.
- Confirm legal/privacy copy, provider billing disclosures, Groq age gate and connector deletion/rotation behavior.

### Phase B — product acceptance
- Complete the 100-case Bengali benchmark and independent human review.
- Run Playwright/Chromium journeys for all eight user flows in section 5.
- Run keyboard/screen-reader and responsive screenshot review.
- Run load/soak tests for task persistence, queue contention, cancellation, provider timeout and database outage.
- Validate observability dashboards, incident runbook, rollback and support escalation.

### Phase C — controlled beta
- Start with internal staff/test accounts; then a small invited cohort with clear beta labeling.
- Keep paid BYOK off by default until the user connects a key and explicitly consents to each paid request.
- Track quality and reliability weekly; pause rollout on any critical privacy/security issue or unknown-charge spike.
- Do not call a beta "production-ready" or claim OpenAI partnership.

### Phase D — general availability
- Release only the exact commit that passed CI, preview acceptance, security review and human QA.
- Use a tested deployment promotion/rollback path; verify health/readiness, auth, one free route and one opted-in BYOK route.
- Perform a short post-release error/latency/queue/usage review and publish known limitations.

## 8. Go / No-Go checklist

A release owner must mark each item with evidence and date. Blank or unverified means **NO-GO**.

- [ ] All required PRs reviewed and merged under owner release policy; no Draft PR relied upon as deployed code.
- [ ] Exact release commit has green required CI, Chromium, scanner, Docker, supply-chain and migration checks.
- [ ] Repository migration versions and live ledger reconcile; every migration source is reviewed.
- [ ] Workspace authorization migration is reviewed, explicitly approved, applied in the correct order, and post-apply privileges/policies are verified.
- [ ] No unresolved critical/high security finding; RLS and private data access are verified.
- [ ] OpenAI and other BYOK provider calls pass non-production end-to-end tests with owner-controlled keys and no secret leakage.
- [ ] Bengali benchmark meets the proposed thresholds with human sign-off.
- [ ] All critical mobile, desktop, keyboard and screen-reader journeys pass.
- [ ] Usage, billing owner, provider identity, error state and unknown-charge state are understandable to users.
- [ ] Monitoring, alerting, incident response, support ownership and rollback are ready.
- [ ] Legal, Privacy, Safety and provider-specific terms are reviewed and current.
- [ ] Production deployment and database migration each have explicit owner authorization.

## 9. Current evidence boundary

At handover time:
- The Vercel production project reports a READY deployment on `main` at commit `6147357a1f3633388897cb968c5f2852f2c41a80`. This is deployment state, not proof that the latest open PR changes are in production.
- PR #222 is open/draft. Its OpenAI/Anthropic/Groq BYOK changes and latest Bengali UX refinements are not production code.
- The latest PR #222 commit needs its own exact-head CI result after the UX changes.
- PR #224's workspace authorization migration remains unapplied in the live database.
- No live OpenAI BYOK inference was performed in this audit.
- No benchmark, human Bengali quality score, production load test or full rendered visual acceptance report has been produced yet.
- No production migration or production deployment was executed as part of this handover.

## 10. Official references

- OpenAI API models: https://developers.openai.com/api/docs/models
- OpenAI production best practices: https://developers.openai.com/api/docs/guides/production-best-practices
- OpenAI deployment checklist: https://developers.openai.com/api/docs/guides/deployment-checklist
- OpenAI rate limits and retry guidance: https://developers.openai.com/api/docs/guides/rate-limits
- OpenAI API data controls and retention: https://developers.openai.com/api/docs/guides/your-data
- OpenAI ChatGPT/API billing separation: https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Vercel deployments and promotion: https://vercel.com/docs/deployments
