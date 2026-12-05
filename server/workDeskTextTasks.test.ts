import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { assertWorkDeskProviderAllowed, canRetryWorkDeskTaskProviderOutcome, resolveWorkDeskFailureDisposition, resolveWorkDeskLeaseExpiryDisposition } from "./workDeskTextTasks";

const service = readFileSync(new URL("./workDeskTextTasks.ts", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/20261121150000_dsai_workdesk_persist_edited_results.sql", import.meta.url), "utf8");
const panel = readFileSync(new URL("../client/src/components/WorkDeskTextPanel.tsx", import.meta.url), "utf8");
const workspace = readFileSync(new URL("../client/src/pages/Workspace.tsx", import.meta.url), "utf8");

describe("WorkDesk owner editing and UI integration", () => {
  it("keeps original AI output and owner-edited output in separate persisted fields", () => {
    const saveStart = service.indexOf("export async function saveWorkDeskTextTaskResult");
    const saveBody = service.slice(saveStart);
    expect(saveBody).toContain("edited_result_text = \${clean}");
    expect(saveBody).toContain("edited_result_updated_at = now()");
    expect(saveBody).not.toContain("SET result_text = \${clean}");
    expect(saveBody).toContain("'edited'");
    expect(service).toContain("originalResult:");
    expect(service).toContain("editedResult:");
    expect(migration).toContain("edited_result_text text");
    expect(migration).toContain("edited_result_updated_at timestamptz");
  });

  it("connects prompt creation, task history, retries, cancellation and editing to real tRPC procedures", () => {
    expect(panel).toContain("trpc.workDesk.createTextTask.useMutation");
    expect(panel).toContain("trpc.workDesk.textTasks.useQuery");
    expect(panel).toContain("trpc.workDesk.retryTextTask.useMutation");
    expect(panel).toContain("trpc.workDesk.cancelTextTask.useMutation");
    expect(panel).toContain("trpc.workDesk.saveTextTaskResult.useMutation");
    expect(panel).toContain("createWorkDeskRequestId,");
  });

  it("returns a durable task ID before starting provider work so the owner can cancel immediately", () => {
    const createStart = service.indexOf("export async function createWorkDeskTextTask");
    const createEnd = service.indexOf("export async function startWorkDeskTextTask");
    const createBody = service.slice(createStart, createEnd);
    const retryStart = service.indexOf("export async function retryWorkDeskTextTask");
    const retryEnd = service.indexOf("async function claimNextTextTask");
    const retryBody = service.slice(retryStart, retryEnd);
    const startStart = service.indexOf("export async function startWorkDeskTextTask");
    const startEnd = service.indexOf("export async function listWorkDeskTextTasks");
    const startBody = service.slice(startStart, startEnd);

    expect(createBody).not.toContain("runWorkDeskTextTaskBatch");
    expect(retryBody).not.toContain("runWorkDeskTextTaskBatch");
    expect(startBody).toContain("runWorkDeskTextTaskBatch(1, userId, taskId)");
    expect(startBody).toContain("getWorkDeskTextTask(userId, taskId)");
    expect(panel).toContain("trpc.workDesk.startTextTask.useMutation");
    expect(panel).toContain("start.mutate({ taskId: result.id })");
    expect(panel).toContain('task.status === "queued"');
  });

  it("polls the owner-scoped database lease and aborts provider I/O after cancellation", () => {
    expect(service).toContain("runWithTaskCancellation");
    expect(service).toContain("cancel_requested_at IS NULL");
    expect(service).toContain("providerAbort.abort(new Error(\"workdesk_task_cancelled\"))");
    expect(service).toContain("signal,");
  });

  it("requires per-request billing consent and never auto-retries user-funded BYOK tasks", () => {
    expect(service).toContain("providerConsent !== true");
    expect(service).toContain('"gemini", "openai", "anthropic", "groq"');
    expect(service).toContain("requested_provider IN ('gemini', 'openai', 'anthropic', 'groq')");
    expect(service).toContain('if (requestedModel && input.provider && input.provider !== "openrouter")');
    expect(panel).toContain('selectedProvider === "auto" || selectedProvider === "openrouter"');
    expect(service).toContain('existing?.requestedProvider && existing.requestedProvider !== "openrouter"');

    expect(service).toContain("provider_charge_status");
    expect(service).toContain('billingConsent: Boolean(existing?.requestedProvider && existing.requestedProvider !== "openrouter")');
    expect(panel).toContain("providerBillingConsent");
    expect(panel).toContain("providerConsent: true");
    expect(panel).toContain("retryTaskWithConsent");
    expect(panel).toContain("setProviderBillingConsent(false)");
    expect(panel).toContain("providerChargeStatus === \"unknown\"");
  });
  it("rejects unapproved providers at task creation and retry boundaries", () => {
    expect(() => assertWorkDeskProviderAllowed("openrouter")).not.toThrow();
    expect(() => assertWorkDeskProviderAllowed("gemini")).not.toThrow();
    for (const provider of ["openai", "anthropic", "groq"] as const) {
      expect(() => assertWorkDeskProviderAllowed(provider)).toThrowError(
        expect.objectContaining({ code: "PAID_PROVIDER_BLOCKED" }),
      );
    }
    expect(service).toContain("assertWorkDeskProviderAllowed(input.provider)");
    expect(service).toContain("assertWorkDeskProviderAllowed(existing?.requestedProvider)");
  });

  it("requires natural Bengali, consistent technical terms and complete bounded answers", () => {
    expect(service).toContain("প্রমিত ও সহজ বাংলা");
    expect(service).toContain("বাংলা হরফে ইংরেজি উচ্চারণ");
    expect(service).toContain("সংক্ষিপ্ত কিন্তু পূর্ণাঙ্গ উত্তর");
    expect(service).toContain("maxTokens: 1800");
  });

  it("hydrates a task result when polling changes the same task from queued to completed without overwriting drafts", () => {
    expect(panel).toContain("activeTask.status === \"completed\"");
    expect(panel).toContain("!isEditingResult");
    expect(panel).toContain("hasLocalDraft");
    expect(panel).toContain("setEditedResult(activeTask.result ?? \"\")");
    expect(panel).toContain("activeTask?.result");
    expect(panel).toContain("activeTask?.originalResult");
  });

  it("follows the newest task after stale cached history and preserves explicit history selection", () => {
    expect(panel).toContain("const [followLatestTask, setFollowLatestTask] = useState(true)");
    expect(panel).toContain("followLatestTask && allTasks.length > 0");
    expect(panel).toContain("setFollowLatestTask(false)");
    expect(panel).toContain("setFollowLatestTask(true)");
  });

  it("shows the immutable original only when it differs from the current result", () => {
    expect(panel).toContain("activeTask.originalResult && editedResult !== activeTask.originalResult");
  });

  it("makes WorkDesk the first workspace destination without removing file upload and OCR", () => {
    expect(workspace).toContain('initialShowFiles={window.location.pathname === "/documents" || new URLSearchParams(window.location.search).get("panel") === "files"}');
    expect(workspace).toContain("<WorkDeskTextPanel");
    expect(workspace).toContain("<ContractAcknowledgmentPanel");
    expect(panel).toContain('import FileUploadPanel from "@/components/FileUploadPanel"');
    expect(panel).toContain("ফাইল / ছবি যোগ করুন");
    expect(panel).toContain("onOcrText=");
  });
});

describe("WorkDesk completion persistence failure safety", () => {
  it("does not repeat provider execution after a successful provider response when persistence fails", () => {
    const workerStart = service.indexOf("export async function runWorkDeskTextTaskBatch");
    const workerBody = service.slice(workerStart);
    expect(workerBody).toContain("let providerCompletionReceived = false");
    expect(workerBody).toContain("providerCompletionReceived = true");
    expect(workerBody).toContain("resolveWorkDeskFailureDisposition({");
    expect(workerBody).toContain("provider_outcome_status = ${providerCompletionReceived ?");
  });

  it("initializes explicit OpenRouter BYOK work as not submitted and marks in-flight cancellation unknown", () => {
    expect(service).toContain('${input.provider ? "not_submitted" : "not_applicable"}');
    expect(service).toContain("requested_provider IS NOT NULL AND status = 'running' THEN 'unknown'");
    expect(service).toContain("requested_provider IS NOT NULL THEN 'not_submitted'");
  });

  it("records a successful OpenRouter BYOK provider response as submitted if persistence fails", () => {
    expect(resolveWorkDeskFailureDisposition({
      requestedProvider: "openrouter",
      providerCompletionReceived: true,
      permanent: false,
      attemptCount: 1,
      maxAttempts: 3,
    })).toEqual({ chargeStatus: "submitted", retry: false });
  });

  it("marks an OpenRouter BYOK transport failure as not submitted only when the adapter proves that state", () => {
    expect(resolveWorkDeskFailureDisposition({
      requestedProvider: "openrouter",
      providerCompletionReceived: false,
      providerChargeStatus: "unknown",
      permanent: false,
      attemptCount: 1,
      maxAttempts: 3,
    })).toEqual({ chargeStatus: "unknown", retry: false });
  });

  it("marks a BYOK request not submitted only when local control flow proves provider I/O never started", () => {
    expect(resolveWorkDeskFailureDisposition({
      requestedProvider: "openrouter",
      providerCompletionReceived: false,
      providerRequestStarted: false,
      taskId: "task-123",
      permanent: false,
      attemptCount: 1,
      maxAttempts: 3,
    })).toEqual({ chargeStatus: "not_submitted", retry: true });
  });

  it("treats a BYOK transport failure after request start as ambiguous unless the adapter proves otherwise", () => {
    expect(resolveWorkDeskFailureDisposition({
      requestedProvider: "openrouter",
      providerCompletionReceived: false,
      providerRequestStarted: true,
      permanent: false,
      attemptCount: 1,
      maxAttempts: 3,
    })).toEqual({ chargeStatus: "unknown", retry: false });
  });

  it("records a successful BYOK Gemini provider response as submitted even if transcript persistence fails", () => {
    const workerStart = service.indexOf("export async function runWorkDeskTextTaskBatch");
    const workerBody = service.slice(workerStart);
    expect(service).toContain('type WorkDeskChargeStatus = "unknown" | "submitted" | "not_submitted" | "not_applicable"');
    expect(workerBody).toContain("providerCompletionReceived = true");
    expect(workerBody).toContain("provider_charge_status = ${chargeStatus}");
  });
});

describe("WorkDesk provider failure disposition", () => {
  it("never retries after a provider response, and marks BYOK Gemini as submitted", () => {
    expect(resolveWorkDeskFailureDisposition({
      requestedProvider: "gemini",
      providerCompletionReceived: true,
      permanent: false,
      attemptCount: 1,
      maxAttempts: 3,
    })).toEqual({ chargeStatus: "submitted", retry: false });
  });

  it.each(["gemini", "openai", "anthropic", "groq"] as const)("does not automatically retry a %s request that failed before a response", requestedProvider => {
    expect(resolveWorkDeskFailureDisposition({
      requestedProvider,
      providerCompletionReceived: false,
      permanent: false,
      attemptCount: 1,
      maxAttempts: 3,
    })).toEqual({ chargeStatus: "unknown", retry: false });
  });

  it("allows bounded retries for platform-funded failures proven to occur before provider I/O", () => {
    expect(resolveWorkDeskFailureDisposition({
      requestedProvider: null,
      providerCompletionReceived: false,
      providerRequestStarted: false,
      taskId: "task-123",
      permanent: false,
      attemptCount: 1,
      maxAttempts: 3,
    })).toEqual({ chargeStatus: "not_applicable", retry: true });
  });

  it("does not retry a durable task after provider I/O has started and its outcome is uncertain", () => {
    expect(resolveWorkDeskFailureDisposition({
      requestedProvider: null,
      providerCompletionReceived: false,
      providerRequestStarted: true,
      taskId: "task-123",
      permanent: false,
      attemptCount: 1,
      maxAttempts: 3,
    })).toEqual({ chargeStatus: "not_applicable", retry: false });
  });

  it("does not retry when provider start evidence is missing", () => {
    expect(resolveWorkDeskFailureDisposition({
      requestedProvider: null,
      providerCompletionReceived: false,
      taskId: "task-123",
      permanent: false,
      attemptCount: 1,
      maxAttempts: 3,
    })).toEqual({ chargeStatus: "not_applicable", retry: false });
  });

  it("preserves an explicit provider charge status reported by the adapter", () => {
    expect(resolveWorkDeskFailureDisposition({
      requestedProvider: "gemini",
      providerCompletionReceived: false,
      providerChargeStatus: "unknown",
      permanent: false,
      attemptCount: 1,
      maxAttempts: 3,
    }).chargeStatus).toBe("unknown");
  });
});


describe("WorkDesk expired worker lease safety", () => {
  it("fails an expired BYOK task with unknown charge status instead of replaying provider I/O", () => {
    expect(resolveWorkDeskLeaseExpiryDisposition({ requestedProvider: "gemini" })).toEqual({
      status: "failed",
      chargeStatus: "unknown",
      retry: false,
    });
  });

  it("requires an explicit retry for expired platform-funded work as well", () => {
    expect(resolveWorkDeskLeaseExpiryDisposition({ requestedProvider: null })).toEqual({
      status: "failed",
      chargeStatus: "not_applicable",
      retry: false,
    });
  });

  it("records expired leases as terminal failures and removes them from the automatic retry queue", () => {
    const recoveryStart = service.indexOf("const recovered = await db.execute");
    const recoveryEnd = service.indexOf("let processed = 0", recoveryStart);
    const recoverySql = service.slice(recoveryStart, recoveryEnd);
    expect(recoverySql).toContain("SET status = 'failed'");
    expect(recoverySql).toContain("provider_charge_status = CASE WHEN requested_provider IS NOT NULL THEN 'unknown'");
    expect(recoverySql).toContain("'automaticRetry', false");
    expect(recoverySql).not.toContain("THEN 'retry_wait'");
  });
});


describe("WorkDesk manual retry provider outcome guard", () => {
  it("allows replay only when the previous attempt is durably proven not to have started", () => {
    expect(canRetryWorkDeskTaskProviderOutcome("not_started")).toBe(true);
    expect(canRetryWorkDeskTaskProviderOutcome("in_flight")).toBe(false);
    expect(canRetryWorkDeskTaskProviderOutcome("unknown")).toBe(false);
    expect(canRetryWorkDeskTaskProviderOutcome("response_received")).toBe(false);
    expect(canRetryWorkDeskTaskProviderOutcome(null)).toBe(false);
    expect(canRetryWorkDeskTaskProviderOutcome(undefined)).toBe(false);
  });

  it("enforces the outcome guard again in the SQL compare-and-set, not only in the UI", () => {
    expect(service).toContain("provider_outcome_status = 'not_started'");
    expect(service).toContain("AND provider_outcome_status = 'not_started'");
    expect(service).toContain("PROVIDER_OUTCOME_RECONCILIATION_REQUIRED");
    expect(service).toContain("provider_outcome_status = 'unknown'");
    expect(service).toContain("provider_outcome_status = 'response_received'");
    expect(panel).toContain("provider_outcome_requires_reconciliation");
    expect(panel).toContain("দ্বৈত খরচ এড়াতে পুনরায় পাঠানো বন্ধ রাখা হয়েছে");
  });
});
