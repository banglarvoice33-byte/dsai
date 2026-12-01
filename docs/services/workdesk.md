# Work Desk Service

## Purpose and primary user job
এক জায়গায় AI text task, conversation context, task history, retry/cancel এবং result editing ব্যবহার করা। এটি existing DSAI service; নতুন capability ধরে নেওয়া যাবে না।

## Roles
- Public visitor: no task execution.
- Authenticated member: own tasks/conversations only.
- Admin: operational oversight only through verified admin procedures.

## Data model
Private tables: `workdesk_text_tasks`, `workdesk_text_task_events`, `workdesk_text_conversations`, `workdesk_conversation_messages`, `workdesk_usage_events`. Owner, task status, retry count, lease, cancel request, provider/model attribution, edited result and usage evidence are represented.

## API endpoints
- REST worker: `GET /api/scheduled/processDocumentTasks` (cron-authenticated; processes one text-task batch and one document batch).
- User-facing tRPC procedures: **Unverified** until `server/routers` procedure registry and middleware are enumerated. Do not invent procedure names.

## UI screens and states
- Workspace composer and conversation history.
- Task list with queued/running/succeeded/failed/cancelled states only when returned by API.
- Detail/result view with edit, retry, cancel and copy/download actions only when supported.
- Loading, empty, retryable error, terminal error, quota limit, offline and permission-denied states.

## Permissions and validation
Server must authenticate user and scope every read/write by owner. Prompt length, mode, provider/model, quota and attachment constraints must match server Zod schema. Retry must be idempotent and must not duplicate chargeable provider calls. No paid fallback without explicit consent.

## Error messages
Map server codes to human-readable Bengali/English; preserve request ID for support. Never show raw secrets or provider stack traces.

## Audit and analytics
Use existing task events and usage records. Candidate analytics: `workdesk.task.created`, `workdesk.task.completed`, `workdesk.task.failed`, `workdesk.task.cancelled`, `workdesk.result.edited`. Emit only after confirming event pipeline; do not log raw prompt content.

## Connector and AI dependencies
Provider/model routing and BYOK support exist in migrations/data model. Actual provider availability, free-tier status and model fallback rules require runtime verification.

## Acceptance criteria
Owner isolation; correct daily cap (20 default per owner configuration); truthful pending/running/completed counts; retry/cancel persistence; result editing persistence; clear provider and billing attribution; mobile composer; keyboard and screen-reader access.


## Verified tRPC contract
All procedures below use `/api/trpc/workDesk.<name>` and are protected:
- Queries: `openRouterFreeModels`, `textTasks`, `conversations`, `usage`, `searchConversations`, `conversationMessages`, `textTask`, `tasks`, `task`.
- Mutations: `renameConversation`, `setConversationPinned`, `setConversationArchived`, `deleteConversation`, `createTextTask`, `startTextTask`, `saveTextTaskResult`, `retryTextTask`, `cancelTextTask`, `processPending`, `createTask`, `cancelTask`, `retryTask`.

Key contracts:
- Text task prompt: 3–12,000 chars; idempotency key: 16–128 chars; language: bn/en/auto.
- Gemini selection requires `providerConsent: true`; model selection is only available for OpenRouter Free.
- Conversation ID/task ID are UUIDs. Edited result: 1–250,000 chars.
- Document task creation requires a positive file asset ID and idempotency key; the file must be ready/clean and scanner available.
- Conversation search: 2–120 chars; message page size up to 200.
- Worker endpoint remains cron-authenticated; user `processPending` is a separate protected operation.


## Live operational snapshot (2026-12-01)
Supabase currently has 9 text tasks total (8 completed, 1 failed), no queued/running tasks, and 0 document tasks. The Supabase pg_cron worker is active every minute and its latest inspected HTTP responses were 200; this does not imply task activity when the queue is empty. UI counters must be derived from persisted task state, not scheduler invocation count.
