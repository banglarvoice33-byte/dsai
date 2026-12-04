# Work Desk Service

## Purpose and primary user job
A member-facing task workspace for Bengali-first prompts, government-service preparation, reusable skills, task execution, conversation history and generated results. The UI is `/workspace`; main components include `WorkDeskTextPanel`, `WorkDeskMarketplace` and `ContractAcknowledgmentPanel`.

## Roles
Member for own conversations/tasks/files; admin for aggregate operational views. Guest creative access remains disabled. Server ownership checks are required for every task/message mutation.

## Data model
Live private tables: `workdesk_text_conversations`, `workdesk_conversation_messages`, `workdesk_text_tasks`, `workdesk_text_task_events`, `workdesk_usage_events`; document tasks/events are separate. Migrations add requested model, conversation context, message persistence and provider attribution. Exact FK/index constraints must be attached from catalog export.

## API endpoints
tRPC `workDesk`: `openRouterFreeModels`, `textTasks`, `conversations`, `usage`, `searchConversations`, `conversationMessages`, `renameConversation`, `setConversationPinned`, `setConversationArchived`, `deleteConversation`, `createTextTask`, `startTextTask`, `saveTextTaskResult`, `retryTextTask`, `textTask`, `cancelTextTask`, `tasks`, `processPending`, `task`, `createTask`, `cancelTask`, `retryTask`. Exact Zod schemas/response shapes are defined in `server/routers.ts` and service modules; extract them before external client use.

## UI screens and states
Composer, marketplace/skills, government service preparation, recent tasks/history, conversation detail, usage/quota and result editing. Required states: initial empty, loading, queued, running, retry-wait, completed, failed, canceled, offline, retrying and quota reached. Do not present a queued task as completed or imply submission to a government portal.

## Permissions and validation
Protected procedures, owner-scoped task/conversation/message queries, server-side plan/quota checks, bounded prompt/context/attachments, provider allowlist and explicit consent for user-billed BYOK. Validate task UUID, idempotency key, ownership, status transition and cancellation race.

## Error handling
Show Bengali actionable messages; preserve input on failure; retry only retryable errors; distinguish provider outage, quota, invalid file, auth and task state conflict. Never show fabricated progress percentage.

## Audit and analytics
Record task create/start/retry/cancel/result-save, provider/model attribution, user consent, state transitions and request correlation. Do not log prompt content or secrets into analytics by default. Existing task event and usage tables provide a base; product event taxonomy needs reconciliation.

## Connector/agent dependencies
OpenRouter free route; Gemini BYOK is account/quota/billing dependent and requires cost consent. Work Desk task orchestrator, document pipeline and lead/gov preparation context. No unrestricted sandbox is proven.

## Acceptance criteria
- User A cannot read, modify or cancel User B's tasks/messages.
- Duplicate submissions with same idempotency key do not create duplicate work.
- Queued/running/retry-wait/completed/failed/canceled are visually distinct.
- Cancel/retry races and provider failure are tested.
- Conversation pagination is complete and stable beyond the first page.
- Result edits persist; downloads reflect saved content.
- Mobile keyboard, focus order, screen-reader labels and offline recovery pass.
- Quota and provider attribution reconcile with server records.
