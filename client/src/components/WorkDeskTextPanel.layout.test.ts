import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const panel = readFileSync(new URL("./WorkDeskTextPanel.tsx", import.meta.url), "utf8");

describe("Work Desk conversation-first information architecture", () => {
  it("places the composer and active response before recent task history on desktop", () => {
    expect(panel).toContain('flex min-h-[100dvh] w-full max-w-7xl flex-col gap-y-4 pb-28 md:min-h-0 md:gap-y-8 md:pb-0');
    expect(panel).toContain('order-3 relative z-10 overflow-hidden rounded-[28px] border border-[#e7e7e7] bg-white shadow-[0_8px_30px_rgba(0,0,0,.08)] md:order-1');
    expect(panel).toContain('order-4 md:order-2 overflow-hidden rounded-3xl border border-[#e0e8e1] bg-white');
    expect(panel).toContain('id="workdesk-history" className="order-5 overflow-hidden rounded-3xl border border-[#e0e8e1] bg-white md:order-5"');
    expect(panel).toContain('aria-label="নতুন কাজের নির্দেশনা"');
    expect(panel).toContain('aria-label="আপনার কাজের ফলাফল"');
  });

  it("shows a useful mobile empty state instead of an unexplained blank spacer", () => {
    expect(panel).toContain('!activeTask && !composerFocused');
    expect(panel).toContain('aria-label="কাজ শুরু করার পরিচিতি"');
    expect(panel).toContain("আজ কী করতে চান?");
    expect(panel).not.toContain('min-h-[20vh] flex-1 md:hidden');
  });

  it("renders the submitted prompt as a distinct user message before the AI response", () => {
    expect(panel).toContain("আপনার প্রশ্ন");
    expect(panel).toContain("{activeTask.prompt || \"নির্দেশনা দেওয়া হয়নি\"}");
    expect(panel).toContain('role="region" aria-label="DSAI উত্তর"');
    expect(panel).toContain("<Streamdown>{editedResult}</Streamdown>");
  });

  it("keeps task history accurately named and its search, filters, and actions connected", () => {
    expect(panel).toContain('aria-label="সাম্প্রতিক কাজের তালিকা"');
    expect(panel).toContain('placeholder="কাজ খুঁজুন"');
    expect(panel).toContain('onClick={() => void tasks.refetch()}');
    expect(panel).toContain('onClick={() => setFilter(item.id)}');
    expect(panel).toContain('onClick={() => { setFollowLatestTask(false); setSelectedTaskId(task.id); setShowCurrentResult(true); }}');
    expect(panel).toContain('onClick={() => retry.mutate({ taskId: task.id })}');
  });

  it("routes visible image and plan actions to their real product destinations", () => {
    expect(panel).toContain('href="/creative-studio"');
    expect(panel).toContain('aria-label="DSAI Plus plan details"');
    expect(panel).toContain('href="/plans"');
  });

  it("keeps primary workspace controls connected to real handlers", () => {
    expect(panel).toContain("onClick={startNewChat}");
    expect(panel).toContain("onClick={() => setShowFiles(value => !value)}");
    expect(panel).toContain("onClick={() => startSpeechInput(false)}");
    expect(panel).toContain("onClick={() => startSpeechInput(true)}");
    expect(panel).toContain("create.mutate(submission)");
    expect(panel).toContain('href="/ai-hub"');
    expect(panel).toContain('onClick={() => setShowFiles(true)}');
    expect(panel).toContain('aria-controls="workdesk-tools"');
    expect(panel).toContain('id="workdesk-tools"');
  });

  it("keeps a mobile send action fixed above navigation and submits the actual composer form", () => {
    expect(panel).toContain('id="workdesk-compose-form"');
    expect(panel).toContain('onClick={submitPrompt}');
    expect(panel).toContain('type="button" onClick={submitPrompt} disabled={isSubmitting}');
    expect(panel).toContain('fixed inset-x-0 z-50');
    expect(panel).toContain('bottom-[calc(76px+env(safe-area-inset-bottom))]');
    expect(panel).toContain('className="hidden min-h-11 rounded-full');
    expect(panel).toContain('aria-live="polite"');
  });

  it("creates Android-compatible idempotency keys without requiring crypto.randomUUID", () => {
    expect(panel).toContain("function createWorkDeskRequestId()");
    expect(panel).toContain('typeof cryptoApi?.randomUUID === "function"');
    expect(panel).toContain('typeof cryptoApi?.getRandomValues === "function"');
    expect(panel).toContain("createWorkDeskRequestId,");
    expect(panel).not.toContain("() => crypto.randomUUID()");
  });

  it("guards submission and exposes synchronous preparation errors instead of silently failing", () => {
    const submitStart = panel.indexOf("const submitPrompt = () =>");
    const submitEnd = panel.indexOf("const hasUnsavedEdits", submitStart);
    const submitBody = panel.slice(submitStart, submitEnd);
    expect(panel).toContain("submitPrompt();");
    expect(submitBody).toContain("if (documentExtractionPending)");
    expect(submitBody).toContain("try {");
    expect(submitBody).toContain("catch (error)");
    expect(submitBody).toContain("toast.error");
    expect(panel).toContain("const isSubmitting = create.isPending || start.isPending;");
    expect(panel).toContain("পাঠানোর আগে কমপক্ষে ৩টি অক্ষর লিখুন।");
  });
});
