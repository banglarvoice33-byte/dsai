import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const service = readFileSync(new URL("./workDeskConversationMessages.ts", import.meta.url), "utf8");
const router = readFileSync(new URL("./routers.ts", import.meta.url), "utf8");
const panel = readFileSync(new URL("../client/src/components/WorkDeskTextPanel.tsx", import.meta.url), "utf8");

describe("WorkDesk conversation keyset pagination", () => {
  it("uses an exclusive composite cursor with a deterministic role tie-break", () => {
    expect(service).toContain("message.created_at,");
    expect(service).toContain("message.task_id,");
    expect(service).toContain(") < (");
    expect(service).toContain("message.task_id,");
    expect(service).toContain("CASE message.role WHEN 'user' THEN 0 ELSE 1 END");
    expect(service).toContain("ORDER BY message.created_at DESC, message.task_id DESC");
    expect(service).toContain("LIMIT ${limit + 1}");
  });

  it("preserves user-before-assistant ordering when a turn shares one transaction timestamp", () => {
    expect(service).toContain("roleOrder: oldest.role === \"user\" ? 0 as const : 1 as const");
    expect(service).toContain("ORDER BY message.created_at DESC, message.task_id DESC");
    expect(service).toContain("return { items: items.reverse(), nextCursor }");
  });

  it("preserves PostgreSQL microseconds in the cursor instead of truncating through JavaScript Date", () => {
    expect(service).toContain("to_char(message.created_at AT TIME ZONE 'UTC'");
    expect(service).toContain("createdAt: String(oldest.createdAt)");
  });

  it("validates cursor fields and scopes every page to the authenticated owner and conversation", () => {
    expect(router).toContain("createdAt: z.string().datetime({ offset: true })");
    expect(router).toContain("taskId: z.string().uuid()");
    expect(router).toContain("roleOrder: z.union([z.literal(0), z.literal(1)])");
    expect(service).toContain("WHERE message.user_id = ${userId}");
    expect(service).toContain("AND message.conversation_id = ${conversationId}::uuid");
    expect(service).toContain("AND conversation.deleted_at IS NULL");
  });

  it("offers an explicit load-older action and renders pages in chronological order", () => {
    expect(panel).toContain("useInfiniteQuery(");
    expect(panel).toContain("getNextPageParam: lastPage => lastPage.nextCursor ?? undefined");
    expect(panel).toContain("conversationMessages.fetchNextPage()");
    expect(panel).toContain("conversationMessages.data?.pages.slice().reverse().flatMap(page => page.items)");
    expect(panel).toContain("পুরোনো বার্তা");
  });
  it("surfaces unreconciled platform and BYOK outcomes without inventing usage or cost", () => {
    const start = service.indexOf("export async function getWorkDeskUsageSummary");
    const end = service.indexOf("/** Recent per-user usage observations", start);
    const summary = service.slice(start, end);

    expect(summary).toContain('AS "unreconciledByokRequestCount"');
    expect(summary).toContain('AS "unreconciledPlatformRequestCount"');
    expect(summary).toContain("provider_outcome_status IN ('unknown', 'response_received')");
    expect(summary).toContain("NOT EXISTS");
    expect(summary).toContain("event.task_id = task.id");
    expect(summary).toContain("event.user_id = task.user_id");
    expect(summary).toContain("SUM(total_tokens) FILTER (WHERE reported)");
    expect(summary).toContain("SUM(provider_cost_usd) FILTER (WHERE billing_scope = 'platform')");
    expect(panel).toContain("unreconciledByokRequestCount");
    expect(panel).toContain("unreconciledPlatformRequestCount");
    expect(panel).toContain("দ্বৈত চার্জ এড়াতে");
  });

});