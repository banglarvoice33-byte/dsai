import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

/**
 * Structural regression tests for the production completion boundary.
 *
 * These checks intentionally complement (not replace) isolated-PostgreSQL
 * failure-injection and authenticated provider E2E tests. They protect the
 * invariant that every success-side write remains inside one transaction.
 */
const service = readFileSync(new URL("./workDeskTextTasks.ts", import.meta.url), "utf8");
const migration = readFileSync(
  new URL("../supabase/migrations/20261129120000_workdesk_message_persistence.sql", import.meta.url),
  "utf8",
);

function completionTransactionSource() {
  const start = service.indexOf("const finalRow = await db.transaction(async tx =>");
  const end = service.indexOf("\n      });", start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return service.slice(start, end);
}

describe("WorkDesk completion atomicity contract", () => {
  it("keeps task completion, both transcript messages, usage, and audit event in one transaction", () => {
    const transaction = completionTransactionSource();

    expect(transaction).toContain("UPDATE private.workdesk_text_tasks");
    expect(transaction).toContain("INSERT INTO private.workdesk_conversation_messages");
    expect(transaction).toContain("'user'");
    expect(transaction).toContain("'assistant'");
    expect(transaction).toContain("INSERT INTO private.workdesk_usage_events");
    expect(transaction).toContain("INSERT INTO private.workdesk_text_task_events");
    expect(transaction).toContain("return completedTask");
    expect(transaction).not.toContain("await db.execute");
  });

  it("requires the active worker lease before any success-side writes can occur", () => {
    const transaction = completionTransactionSource();
    const updateEnd = transaction.indexOf("RETURNING *");
    const guardedUpdate = transaction.slice(0, updateEnd);

    expect(guardedUpdate).toContain("AND user_id = ${row.user_id}");
    expect(guardedUpdate).toContain("AND status = 'running'");
    expect(guardedUpdate).toContain("AND lease_token = ${leaseToken}::uuid");
    expect(transaction).toContain("if (!completedTask) return null");
    expect(transaction.indexOf("if (!completedTask) return null"))
      .toBeLessThan(transaction.indexOf("INSERT INTO private.workdesk_conversation_messages"));
  });

  it("prevents a second usage observation for the same task at the database boundary", () => {
    expect(migration).toContain("CONSTRAINT workdesk_usage_events_task_unique UNIQUE (task_id)");
    expect(completionTransactionSource()).toContain("ON CONFLICT (task_id) DO NOTHING");
  });

  it("never retries provider execution after a response has been received", () => {
    const workerStart = service.indexOf("export async function runWorkDeskTextTaskBatch");
    const worker = service.slice(workerStart);
    const catchStart = worker.indexOf("} catch (error) {");
    const catchBody = worker.slice(catchStart);

    expect(worker).toContain("providerCompletionReceived = true");
    expect(catchBody).toContain("providerCompletionReceived,");
    expect(service).toContain("const retry = !input.providerCompletionReceived");
    expect(service).toContain("input.providerRequestStarted === false || chargeStatus === \"not_submitted\"");
    expect(service).not.toContain("&& !input.taskId");
  });

  it("resolves BYOK credentials before marking provider I/O as started", () => {
    const workerStart = service.indexOf("export async function runWorkDeskTextTaskBatch");
    const worker = service.slice(workerStart);
    const keyLookup = worker.indexOf("await getUserWorkDeskConnectorKey");
    const providerStart = worker.indexOf("providerRequestStarted = true");
    expect(keyLookup).toBeGreaterThanOrEqual(0);
    expect(providerStart).toBeGreaterThan(keyLookup);
    expect(worker).toContain("apiKeyOverride: connectorApiKey");
  });

  it("does not report provider cost or token counts as zero when the provider omitted them", () => {
    const transaction = completionTransactionSource();
    expect(transaction).toContain("${usage?.inputTokens ?? null}");
    expect(transaction).toContain("${usage?.outputTokens ?? null}");
    expect(transaction).toContain("${usage?.totalTokens ?? null}");
    expect(transaction).toContain("${usage?.providerCostUsd ?? null}");
  });
});
