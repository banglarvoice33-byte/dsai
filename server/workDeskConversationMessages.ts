import { sql } from "drizzle-orm";
import { getDb } from "./db";

const DEFAULT_CONVERSATION_LIMIT = 30;
const MAX_CONVERSATION_LIMIT = 100;
const DEFAULT_MESSAGE_LIMIT = 100;
const MAX_MESSAGE_LIMIT = 200;

type DatabaseTimestamp = Date | string;

export type WorkDeskConversationListItem = {
  id: string;
  title: string;
  createdAt: DatabaseTimestamp;
  updatedAt: DatabaseTimestamp;
  pinnedAt: DatabaseTimestamp | null;
  archivedAt: DatabaseTimestamp | null;
  messageCount: number;
  lastMessagePreview: string | null;
};

export type WorkDeskConversationSearchItem = Omit<WorkDeskConversationListItem, "createdAt">;

export type WorkDeskConversationMessage = {
  id: string;
  taskId: string;
  role: "user" | "assistant";
  content: string;
  status: "queued" | "running" | "streaming" | "completed" | "failed" | "cancelled";
  provider: string | null;
  model: string | null;
  errorCode: string | null;
  usage: Record<string, unknown>;
  createdAt: DatabaseTimestamp;
  updatedAt: DatabaseTimestamp;
};

export type WorkDeskUsagePeriodDays = 7 | 30 | 90 | null;

export function normalizeWorkDeskUsagePeriodDays(value?: number | null): WorkDeskUsagePeriodDays {
  if (value === null) return null;
  return value === 7 || value === 30 || value === 90 ? value : 30;
}

export type WorkDeskUsageSummary = {
  requestCount: number;
  pendingCount: number;
  failedCount: number;
  inFlightRequestCount: number;
  failedRequestCount: number;
  byokRequestCount: number;
  platformRequestCount: number;
  reportedUsageCount: number;
  unreportedUsageCount: number;
  unreconciledByokRequestCount: number;
  unreconciledPlatformRequestCount: number;
  reportedTotalTokens: number | string | null;
  byokReportedTokens: number | string | null;
  platformReportedTokens: number | string | null;
  byokProviderCostUsd: number | string | null;
  byokCostReportedCount: number;
  platformProviderCostUsd: number | string | null;
  platformCostReportedCount: number;
};

export type WorkDeskUsageEvent = {
  id: string;
  taskId: string;
  provider: string;
  upstreamProvider: string | null;
  providerRequestId: string | null;
  model: string | null;
  inputTokens: number | string | null;
  outputTokens: number | string | null;
  totalTokens: number | string | null;
  providerCostUsd: number | string | null;
  billingScope: "platform" | "byok";
  reported: boolean;
  createdAt: DatabaseTimestamp;
};

/** Convert a durable task lifecycle into the smaller user-visible message lifecycle. */
export function mapTaskStatusToMessageStatus(
  status: string,
): "queued" | "running" | "completed" | "failed" | "cancelled" {
  switch (status) {
    case "running":
      return "running";
    case "completed":
      return "completed";
    case "failed":
      return "failed";
    case "cancelled":
      return "cancelled";
    case "queued":
    case "retry_wait":
    default:
      return "queued";
  }
}

export function boundConversationQueryLimit(value: number, fallback: number, maximum: number) {
  return Number.isFinite(value) ? Math.min(Math.max(Math.trunc(value), 1), maximum) : fallback;
}

/** List only the authenticated owner's conversations; archived items are opt-in. */
export async function listWorkDeskConversations(
  userId: number,
  options: { limit?: number; includeArchived?: boolean } = {},
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const limit = boundConversationQueryLimit(options.limit ?? DEFAULT_CONVERSATION_LIMIT, DEFAULT_CONVERSATION_LIMIT, MAX_CONVERSATION_LIMIT);
  const includeArchived = options.includeArchived === true;
  const rows = await db.execute(sql`
    SELECT
      conversation.id,
      conversation.title,
      conversation.created_at AS "createdAt",
      conversation.updated_at AS "updatedAt",
      conversation.pinned_at AS "pinnedAt",
      conversation.archived_at AS "archivedAt",
      COUNT(message.id)::integer AS "messageCount",
      (
        SELECT LEFT(latest.content, 240)
        FROM private.workdesk_conversation_messages AS latest
        WHERE latest.user_id = conversation.user_id
          AND latest.conversation_id = conversation.id
        ORDER BY latest.created_at DESC, latest.id DESC
        LIMIT 1
      ) AS "lastMessagePreview"
    FROM private.workdesk_text_conversations AS conversation
    LEFT JOIN private.workdesk_conversation_messages AS message
      ON message.user_id = conversation.user_id
      AND message.conversation_id = conversation.id
    WHERE conversation.user_id = ${userId}
      AND conversation.deleted_at IS NULL
      AND (${includeArchived} OR conversation.archived_at IS NULL)
    GROUP BY conversation.id
    ORDER BY
      (conversation.pinned_at IS NOT NULL) DESC,
      COALESCE(MAX(message.created_at), conversation.updated_at) DESC,
      conversation.id DESC
    LIMIT ${limit}
  `);
  return rows as unknown as WorkDeskConversationListItem[];
}

export type WorkDeskConversationMessageCursor = {
  createdAt: string;
  taskId: string;
  roleOrder: 0 | 1;
};

export type WorkDeskConversationMessagePage = {
  items: WorkDeskConversationMessage[];
  nextCursor: WorkDeskConversationMessageCursor | null;
};

/**
 * Fetch one chronological page of messages. The cursor is an exclusive
 * (created_at, task_id, roleOrder) keyset. The role tie-break preserves the
 * user-before-assistant ordering for messages created in the same transaction.
 * Every page remains owner- and conversation-scoped.
 */
export async function listWorkDeskConversationMessages(
  userId: number,
  conversationId: string,
  requestedLimit = DEFAULT_MESSAGE_LIMIT,
  cursor?: WorkDeskConversationMessageCursor,
): Promise<WorkDeskConversationMessagePage> {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const limit = boundConversationQueryLimit(requestedLimit, DEFAULT_MESSAGE_LIMIT, MAX_MESSAGE_LIMIT);
  const rows = await db.execute(sql`
    SELECT
      message.id,
      message.task_id AS "taskId",
      message.role,
      message.content,
      message.status,
      message.provider,
      message.model,
      message.error_code AS "errorCode",
      message.usage_json AS usage,
      to_char(message.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt",
      message.updated_at AS "updatedAt"
    FROM private.workdesk_conversation_messages AS message
    INNER JOIN private.workdesk_text_conversations AS conversation
      ON conversation.id = message.conversation_id
      AND conversation.user_id = message.user_id
    WHERE message.user_id = ${userId}
      AND message.conversation_id = ${conversationId}::uuid
      AND conversation.deleted_at IS NULL
      AND (
        ${cursor?.createdAt ?? null}::timestamptz IS NULL
        OR (
          message.created_at,
          message.task_id,
          CASE message.role WHEN 'user' THEN 0 ELSE 1 END
        ) < (
          ${cursor?.createdAt ?? null}::timestamptz,
          ${cursor?.taskId ?? null}::uuid,
          ${cursor?.roleOrder ?? null}::integer
        )
      )
    ORDER BY message.created_at DESC, message.task_id DESC,
      CASE message.role WHEN 'user' THEN 0 ELSE 1 END DESC
    LIMIT ${limit + 1}
  `);
  const descending = (rows as unknown as WorkDeskConversationMessage[])
    // Defense in depth: legacy rows may still hold partial output on failed
    // messages; strip it before the content ever reaches the client.
    .map(message =>
      message.role === "assistant" && message.status === "failed"
        ? { ...message, status: "failed" as const, content: "" }
        : message,
    );
  const hasMore = descending.length > limit;
  const items = descending.slice(0, limit);
  const oldest = items[items.length - 1];
  const nextCursor = hasMore && oldest
    ? {
        // Preserve PostgreSQL microseconds; JS Date would truncate cursor precision to milliseconds.
        createdAt: String(oldest.createdAt),
        taskId: oldest.taskId,
        roleOrder: oldest.role === "user" ? 0 as const : 1 as const,
      }
    : null;

  return { items: items.reverse(), nextCursor };
}

/** Search titles and message bodies without exposing other users' rows. */
export async function searchWorkDeskConversations(userId: number, query: string, requestedLimit = 30, includeArchived = false) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const term = query.normalize("NFKC").trim().replace(/\s+/g, " ").slice(0, 120);
  if (term.length < 2) return [] as WorkDeskConversationSearchItem[];
  const limit = boundConversationQueryLimit(requestedLimit, DEFAULT_CONVERSATION_LIMIT, MAX_CONVERSATION_LIMIT);
  const rows = await db.execute(sql`
    SELECT
      conversation.id,
      conversation.title,
      conversation.updated_at AS "updatedAt",
      conversation.pinned_at AS "pinnedAt",
      conversation.archived_at AS "archivedAt",
      (
        SELECT COUNT(*)::integer
        FROM private.workdesk_conversation_messages AS count_message
        WHERE count_message.user_id = conversation.user_id
          AND count_message.conversation_id = conversation.id
      ) AS "messageCount",
      (
        SELECT LEFT(latest.content, 240)
        FROM private.workdesk_conversation_messages AS latest
        WHERE latest.user_id = conversation.user_id
          AND latest.conversation_id = conversation.id
        ORDER BY latest.created_at DESC, latest.id DESC
        LIMIT 1
      ) AS "lastMessagePreview"
    FROM private.workdesk_text_conversations AS conversation
    WHERE conversation.user_id = ${userId}
      AND conversation.deleted_at IS NULL
      AND (${includeArchived} OR conversation.archived_at IS NULL)
      AND (
        position(lower(${term}) in lower(conversation.title)) > 0
        OR EXISTS (
          SELECT 1
          FROM private.workdesk_conversation_messages AS message
          WHERE message.user_id = conversation.user_id
            AND message.conversation_id = conversation.id
            AND position(lower(${term}) in lower(message.content)) > 0
        )
      )
    ORDER BY (conversation.pinned_at IS NOT NULL) DESC, conversation.updated_at DESC
    LIMIT ${limit}
  `);
  return rows as unknown as WorkDeskConversationSearchItem[];
}

export function normalizeConversationTitle(title: string) {
  const normalized = title.normalize("NFC").trim().replace(/\s+/g, " ");
  return Array.from(normalized).slice(0, 160).join("");
}

export async function renameWorkDeskConversation(userId: number, conversationId: string, title: string) {
  const cleanTitle = normalizeConversationTitle(title);
  if (!cleanTitle) throw Object.assign(new Error("conversation_title_required"), { code: "BAD_REQUEST" });
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const rows = await db.execute(sql`
    UPDATE private.workdesk_text_conversations
    SET title = ${cleanTitle}, updated_at = now()
    WHERE id = ${conversationId}::uuid
      AND user_id = ${userId}
      AND deleted_at IS NULL
    RETURNING id, title, updated_at AS "updatedAt"
  `);
  return (rows as unknown as any[])[0] ?? null;
}

export async function setWorkDeskConversationPinned(userId: number, conversationId: string, pinned: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const rows = await db.execute(sql`
    UPDATE private.workdesk_text_conversations
    SET pinned_at = CASE WHEN ${pinned} THEN COALESCE(pinned_at, now()) ELSE NULL END,
        updated_at = now()
    WHERE id = ${conversationId}::uuid
      AND user_id = ${userId}
      AND deleted_at IS NULL
    RETURNING id, pinned_at AS "pinnedAt", updated_at AS "updatedAt"
  `);
  return (rows as unknown as any[])[0] ?? null;
}

export async function setWorkDeskConversationArchived(userId: number, conversationId: string, archived: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const rows = await db.execute(sql`
    UPDATE private.workdesk_text_conversations
    SET archived_at = CASE WHEN ${archived} THEN COALESCE(archived_at, now()) ELSE NULL END,
        updated_at = now()
    WHERE id = ${conversationId}::uuid
      AND user_id = ${userId}
      AND deleted_at IS NULL
    RETURNING id, archived_at AS "archivedAt", updated_at AS "updatedAt"
  `);
  return (rows as unknown as any[])[0] ?? null;
}

/** Soft-delete preserves the audit trail and makes accidental deletion recoverable by operators. */
export async function softDeleteWorkDeskConversation(userId: number, conversationId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const rows = await db.execute(sql`
    UPDATE private.workdesk_text_conversations
    SET deleted_at = COALESCE(deleted_at, now()),
        archived_at = COALESCE(archived_at, now()),
        updated_at = now()
    WHERE id = ${conversationId}::uuid
      AND user_id = ${userId}
      AND deleted_at IS NULL
    RETURNING id, deleted_at AS "deletedAt"
  `);
  return (rows as unknown as any[])[0] ?? null;
}

/** Aggregate only persisted provider observations; NULL means the provider did not report a value. */
export async function getWorkDeskUsageSummary(userId: number, requestedPeriodDays?: number | null) {
  const periodDays = normalizeWorkDeskUsagePeriodDays(requestedPeriodDays);
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const rows = await db.execute(sql`
    SELECT
      COUNT(*)::integer AS "requestCount",
      -- Count each task once even when it is both in-flight and awaiting usage reconciliation.
      (SELECT COUNT(DISTINCT task.id)::integer
       FROM private.workdesk_text_tasks AS task
       WHERE task.user_id = ${userId}
         AND (
           task.status IN ('queued', 'running', 'retry_wait')
           OR (
             task.provider_outcome_status IN ('unknown', 'response_received')
             AND NOT EXISTS (
               SELECT 1
               FROM private.workdesk_usage_events AS event
               WHERE event.task_id = task.id
                 AND event.user_id = task.user_id
             )
           )
         )
         AND (${periodDays}::integer IS NULL OR task.created_at >= now() - (${periodDays}::integer * INTERVAL '1 day'))) AS "pendingCount",
      (COUNT(*) FILTER (WHERE billing_scope = 'byok'))::integer AS "byokRequestCount",
      (COUNT(*) FILTER (WHERE billing_scope = 'platform'))::integer AS "platformRequestCount",
      (COUNT(*) FILTER (WHERE reported))::integer AS "reportedUsageCount",
      (COUNT(*) FILTER (WHERE NOT reported))::integer AS "unreportedUsageCount",
      (SELECT COUNT(*)::integer
       FROM private.workdesk_text_tasks AS task
       WHERE task.user_id = ${userId}
         AND task.status IN ('queued', 'running', 'retry_wait')
         AND (${periodDays}::integer IS NULL OR task.created_at >= now() - (${periodDays}::integer * INTERVAL '1 day'))) AS "inFlightRequestCount",
      (SELECT COUNT(*)::integer
       FROM private.workdesk_text_tasks AS task
       WHERE task.user_id = ${userId}
         AND task.status = 'failed'
         AND (${periodDays}::integer IS NULL OR task.created_at >= now() - (${periodDays}::integer * INTERVAL '1 day'))) AS "failedRequestCount",
      (SELECT COUNT(*)::integer
       FROM private.workdesk_text_tasks AS task
       WHERE task.user_id = ${userId}
         AND task.requested_provider IS NOT NULL
         AND task.provider_outcome_status IN ('unknown', 'response_received')
         AND NOT EXISTS (
           SELECT 1
           FROM private.workdesk_usage_events AS event
           WHERE event.task_id = task.id
             AND event.user_id = task.user_id
         )
         AND (${periodDays}::integer IS NULL OR task.created_at >= now() - (${periodDays}::integer * INTERVAL '1 day'))) AS "unreconciledByokRequestCount",
      (SELECT COUNT(*)::integer
       FROM private.workdesk_text_tasks AS task
       WHERE task.user_id = ${userId}
         AND task.requested_provider IS NULL
         AND task.provider_outcome_status IN ('unknown', 'response_received')
         AND NOT EXISTS (
           SELECT 1
           FROM private.workdesk_usage_events AS event
           WHERE event.task_id = task.id
             AND event.user_id = task.user_id
         )
         AND (${periodDays}::integer IS NULL OR task.created_at >= now() - (${periodDays}::integer * INTERVAL '1 day'))) AS "unreconciledPlatformRequestCount",
      SUM(total_tokens) FILTER (WHERE reported) AS "reportedTotalTokens",
      SUM(total_tokens) FILTER (WHERE reported AND billing_scope = 'byok') AS "byokReportedTokens",
      SUM(total_tokens) FILTER (WHERE reported AND billing_scope = 'platform') AS "platformReportedTokens",
      SUM(provider_cost_usd) FILTER (WHERE billing_scope = 'byok') AS "byokProviderCostUsd",
      (COUNT(provider_cost_usd) FILTER (WHERE billing_scope = 'byok'))::integer AS "byokCostReportedCount",
      SUM(provider_cost_usd) FILTER (WHERE billing_scope = 'platform') AS "platformProviderCostUsd",
      (COUNT(provider_cost_usd) FILTER (WHERE billing_scope = 'platform'))::integer AS "platformCostReportedCount"
    FROM private.workdesk_usage_events
    WHERE user_id = ${userId}
      AND (${periodDays}::integer IS NULL OR created_at >= now() - (${periodDays}::integer * INTERVAL '1 day'))
  `);
  const summary = (rows as unknown as WorkDeskUsageSummary[])[0];
  if (!summary) {
    return {
      requestCount: 0,
      pendingCount: 0,
      failedCount: 0,
      byokRequestCount: 0,
      platformRequestCount: 0,
      reportedUsageCount: 0,
      unreportedUsageCount: 0,
      unreconciledByokRequestCount: 0,
      unreconciledPlatformRequestCount: 0,
      reportedTotalTokens: null,
      byokReportedTokens: null,
      platformReportedTokens: null,
      byokProviderCostUsd: null,
      byokCostReportedCount: 0,
      platformProviderCostUsd: null,
      platformCostReportedCount: 0,
    } as WorkDeskUsageSummary;
  }
  // pendingCount is computed from distinct task IDs in SQL so a task that is
  // both running and unreconciled is never counted twice.
  summary.failedCount = summary.failedRequestCount ?? 0;
  return summary;
}

/** Recent per-user usage observations, never a wallet or an estimated invoice. */
export async function listWorkDeskUsageEvents(userId: number, requestedLimit = 50, requestedPeriodDays?: number | null) {
  const periodDays = normalizeWorkDeskUsagePeriodDays(requestedPeriodDays);
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const limit = boundConversationQueryLimit(requestedLimit, 50, 100);
  const rows = await db.execute(sql`
    SELECT
      id,
      task_id AS "taskId",
      provider,
      upstream_provider AS "upstreamProvider",
      provider_request_id AS "providerRequestId",
      model,
      input_tokens AS "inputTokens",
      output_tokens AS "outputTokens",
      total_tokens AS "totalTokens",
      provider_cost_usd AS "providerCostUsd",
      billing_scope AS "billingScope",
      reported,
      created_at AS "createdAt"
    FROM private.workdesk_usage_events
    WHERE user_id = ${userId}
      AND (${periodDays}::integer IS NULL OR created_at >= now() - (${periodDays}::integer * INTERVAL '1 day'))
    ORDER BY created_at DESC, id DESC
    LIMIT ${limit}
  `);
  return rows as unknown as WorkDeskUsageEvent[];
}
