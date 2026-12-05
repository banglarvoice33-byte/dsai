import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const panel = readFileSync(new URL("./WorkDeskTextPanel.tsx", import.meta.url), "utf8");
const composer = readFileSync(new URL("./WorkDeskComposer.tsx", import.meta.url), "utf8");

describe("Work Desk responsive information order", () => {
  it("keeps conversations and tasks in one unified history list with composer and response surfaces", () => {
    expect(panel).toContain('flex min-h-[100dvh] w-full max-w-7xl flex-col gap-y-4 pb-6 md:min-h-0 md:gap-y-8 md:pb-0');
    expect(panel).toContain('id="workdesk-history" className="order-5 overflow-hidden rounded-3xl border border-[#e0e8e1] bg-white md:order-5" aria-label="ইতিহাস"');
    expect(panel).toContain('placeholder="কাজ ও কথোপকথন খুঁজুন"');
    expect(panel).toContain("const historyItems = [");
    expect(panel).toContain("historyItems.map(item => item.kind === \"conversation\"");
    expect(panel).toContain("new Date(b.date).getTime() - new Date(a.date).getTime()");
    expect(panel).toContain("const filteredConversations = visibleConversations.filter(conversation =>");
    expect(panel).toContain("const standaloneTasks = filteredTasks.filter(task =>");
    expect(panel).toContain("standaloneTasks.map(task =>");
    expect(panel).toContain("সর্বশেষ কাজ:");
    expect(panel).toContain("কথোপকথন ও আলাদা কাজের একীভূত তালিকা");
    expect(panel).toContain('aria-label="কাজের অবস্থা দিয়ে ফিল্টার"');
    expect(panel).toContain('order-4 relative z-10 overflow-hidden rounded-[28px] border border-[#e7e7e7] bg-white');
    expect(panel).toContain('order-3 md:order-2 overflow-hidden rounded-3xl border border-[#e0e8e1] bg-white');
    expect(panel).toContain('aria-label="নতুন কাজের নির্দেশনা"');
    expect(panel).toContain('aria-label="কথোপকথনের বার্তা"');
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
    expect(panel).toContain("{previewUserText(activeTask.prompt) || \"নির্দেশনা দেওয়া হয়নি\"}");
    expect(panel).toContain('role="region" aria-label="DSAI উত্তর"');
    expect(panel).toContain("<Streamdown>{editedResult}</Streamdown>");
  });

  it("keeps the conversation archive accurately named and its search, filter, and actions connected", () => {
    expect(panel).toContain('aria-label="ইতিহাস"');
    expect(panel).toContain('placeholder="কাজ ও কথোপকথন খুঁজুন"');
    expect(panel).toContain("setFilter");
    expect(panel).toContain("tasks.refetch");
    expect(panel).toContain('setShowArchivedConversations');
    expect(panel).toContain('trpc.workDesk.renameConversation.useMutation');
    expect(panel).toContain('trpc.workDesk.setConversationPinned.useMutation');
    expect(panel).toContain('trpc.workDesk.setConversationArchived.useMutation');
    expect(panel).toContain('trpc.workDesk.deleteConversation.useMutation');
  });

  it("routes visible image and free-use actions to their real product destinations", () => {
    expect(panel).toContain('href="/creative-studio"');
    expect(panel).toContain('aria-label="বিনামূল্যে ব্যবহার plan details"');
    expect(panel).toContain('title="বিনামূল্যে ব্যবহার"');
    expect(panel).toContain('href="/plans"');
  });

  it("keeps primary workspace controls connected to real handlers", () => {
    expect(panel).toContain("onClick={startNewChat}");
    expect(panel).toContain('onSelect: () => setShowFiles(true)');
    expect(panel).toContain('speechLang={language === "en" ? "en-US" : "bn-BD"}');
    expect(panel).not.toContain("startSpeechInput");
    expect(panel).toContain("create.mutate(submission)");
    expect(panel).toContain('href="/ai-hub"');
    expect(panel).toContain('onClick={() => setShowFiles(true)}');
    expect(panel).toContain('aria-controls="workdesk-tools"');
    expect(panel).toContain('id="workdesk-tools"');
  });

  it("keeps one inline send action in the composer and the legacy chrome switched off", () => {
    expect(panel).toContain('id="workdesk-compose-form"');
    expect(panel).toContain("onSubmit={submitPrompt}");
    expect(panel).toContain("canSubmit={canSubmit}");
    expect(panel).not.toContain('<Button type="submit" disabled={!canSubmit}');
    expect(panel).toContain('aria-live="polite"');
    expect(panel).toContain("const SHOW_LEGACY_CHROME = false;");
    expect(panel).toContain("{SHOW_LEGACY_CHROME && !composerFocused && <nav className=\"order-7 fixed");
    expect(panel).toContain("SHOW_LEGACY_CHROME && usage.data && (");
    expect(panel).toContain("(SHOW_LEGACY_CHROME || hasPersonalConnector)");
  });

  it("loads the free-route catalogue without opening options so the default send button can work", () => {
    const start = panel.indexOf("const modelCatalog = trpc.workDesk.openRouterFreeModels.useQuery");
    expect(start).toBeGreaterThan(-1);
    expect(panel.slice(start, start + 200)).toContain("enabled: true");
    expect(panel).not.toContain("enabled: showAdvanced");
  });

  it("caps the typed question at 300 characters and carries documents as a separate attachment", () => {
    expect(panel).toContain("const QUESTION_MAX_CHARS = 300;");
    expect(panel).toContain("const ATTACHMENT_MAX_CHARS = 11_000;");
    expect(panel).toContain("maxLength={QUESTION_MAX_CHARS}");
    expect(panel).toContain("{ prompt: fullPrompt,");
    expect(panel).toContain("setAttachment(null)");
    expect(panel).toContain("previewUserText(message.content)");
    expect(panel).not.toContain("maxLength={12000}");
  });

  it("binds the Free model picker to the authenticated catalogue and durable task payload", () => {
    expect(panel).toContain("trpc.workDesk.openRouterFreeModels.useQuery");
    expect(panel).toContain("enabled: true");
    expect(panel).toContain('models={selectedProvider === "openrouter" && canSelectFreeModel');
    expect(panel).toContain('modelId={selectedModel}');
    expect(panel).toContain('onModelChange={setSelectedModel}');
    expect(panel).toContain("modelCatalog.data?.models");
    expect(panel).toContain("requestedModel: selectedModel");
    expect(panel).toContain("canSelectFreeModel");
    expect(composer).toContain("মডেল বদলান, বর্তমান: ${currentModel.label}");
  });

  it("keeps the route label, voice controls, and failed-message presentation consistent", () => {
    expect(panel).toContain("DSAI-এর বিনামূল্যের সেবা এখন পাওয়া যাচ্ছে না");
    expect(panel).toContain("এই সংযোগে মডেল স্বয়ংক্রিয়ভাবে বেছে নেওয়া হবে");
    expect(panel).toContain("<WorkDeskComposer");
    expect(panel).toContain('speechLang={language === "en" ? "en-US" : "bn-BD"}');
    expect(panel).toContain('message.role === "assistant" && message.status === "failed"');
    expect(panel).toContain("দুঃখিত — উত্তর তৈরি করা যায়নি।");
  });

  it("creates Android-compatible idempotency keys without requiring crypto.randomUUID", () => {
    const requestId = readFileSync(new URL("../lib/requestId.ts", import.meta.url), "utf8");
    expect(panel).toContain("function createWorkDeskRequestId()");
    expect(panel).toContain("return createRequestId();");
    expect(requestId).toContain('typeof cryptoApi?.randomUUID === "function"');
    expect(requestId).toContain('typeof cryptoApi?.getRandomValues === "function"');
    expect(requestId).toContain("cryptoApi.getRandomValues(bytes)");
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
    expect(panel).toContain("ageConfirmed: providerAgeConfirmed");
    expect(panel).toContain("providerAgeConfirmed");
    expect(panel).toContain("selectedProviderReady");
    expect(panel).toContain("(!isPaidProviderSelected || providerBillingConsent)");
    expect(panel).toContain("(selectedProvider !== \"groq\" || providerAgeConfirmed)");
    expect(panel).toContain("selectedProvider === \"auto\"");
    expect(panel).toContain("selectedProvider === \"openrouter\"");
    expect(panel).toContain("selectedProvider === \"gemini\"");
    expect(panel).not.toContain("personalOpenAIReady");
    expect(panel).not.toContain("personalAnthropicReady");
    expect(panel).not.toContain("personalGroqReady");
    expect(panel).toContain('{ value: "auto", label: "DSAI-এর বিনামূল্যের সেবা", disabled: !canUseFreeRoute }');
    expect(panel).toContain('value={selectedProvider}');
    expect(panel).not.toContain('value={selectedProvider === "auto" ? "openrouter" : selectedProvider}');
    expect(panel).toContain('selectedProvider === "auto" && !canUseFreeRoute');
    expect(panel).toContain("নির্দেশনা পাঠানোর আগে আপনার OpenRouter API key সংযুক্ত করুন।");
    expect(panel).toContain("কী জানতে বা করতে চান? বাংলায় লিখুন…");
    expect(panel).toContain("OpenAI API, ChatGPT অ্যাপের আলাদা developer service। ChatGPT subscription ও API billing আলাদা; API ব্যবহারের জন্য আপনার API organization-এ পৃথক credit বা billing ব্যবস্থা প্রয়োজন হতে পারে।");
    expect(panel).toContain("পাঠানোর আগে কমপক্ষে ৩টি অক্ষর লিখুন।");
  });

  it("binds the conversation archive and transcript to persistent owner-scoped APIs", () => {
    expect(panel).toContain("trpc.workDesk.conversations.useQuery");
    expect(panel).toContain("trpc.workDesk.searchConversations.useQuery");
    expect(panel).toContain("trpc.workDesk.conversationMessages.useInfiniteQuery");
    expect(panel).toContain("trpc.workDesk.renameConversation.useMutation");
    expect(panel).toContain("trpc.workDesk.setConversationPinned.useMutation");
    expect(panel).toContain("trpc.workDesk.setConversationArchived.useMutation");
    expect(panel).toContain("trpc.workDesk.deleteConversation.useMutation");
    expect(panel).toContain("message.role === \"user\"");
    expect(panel).toContain("message.role === \"assistant\"");
    expect(panel).toContain("<Streamdown>{message.content}</Streamdown>");
    expect(panel).toContain("message.status === \"failed\"");
    expect(panel).toContain('["queued", "running", "streaming"]');
  });

  it("keeps history hidden and its data queries dormant until the user explicitly opens it", () => {
    expect(panel).not.toContain("followLatestTask");
    expect(panel).toContain("newChatRequestId = 0");
    expect(panel).toContain("onNewChatRequestHandled?.(0)");
    expect(panel).toContain("create.isPending || start.isPending");
    expect(panel).toContain("enabled: Boolean(selectedTaskId) || historyOpen");
    expect(panel).toContain("enabled: historyOpen");
    expect(panel).toContain("staleTime: 0");
    expect(panel).toContain("? 6000 : false");
    expect(panel).toContain('event.currentTarget.closest("details")?.removeAttribute("open")');
    expect(panel).toContain("{historyOpen && (");
    expect(panel).toContain('onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open"); onHistoryOpenChange?.(true); }}');
    expect(panel).not.toContain('id: "new-chat"');
    expect(panel).not.toContain("নতুন চ্যাট</button>");
    expect(panel).toContain("if (!activeTask) return;");
    expect(panel).not.toContain("if (!selectedTaskId && allTasks.length > 0)");
  });

  it("shows the actual provider and model attribution and does not invent missing metadata", () => {
    expect(panel).toContain('const isDsaiFreeTask = Boolean(activeTask && (');
    expect(panel).toContain('"উত্তর তৈরি: DSAI-এর বিনামূল্যের সেবা"');
    expect(panel).toContain("উত্তর তৈরি: ${formatProviderLabel(activeTask.provider)}");
    expect(panel).toContain('task.requestedProvider !== "automatic"');
    expect(panel).toContain("AI সেবাদাতা ও মডেলের তথ্য পাওয়া যায়নি");
  });

  it("only offers connected provider routes and clears model and consent when the route changes", () => {
    expect(panel).toContain("options={[");
    expect(panel).toContain("personalGeminiReady");
    expect(panel).not.toContain("personalOpenAIReady");
    expect(panel).toContain("setSelectedModel(\"\")");
    expect(panel).toContain("setProviderBillingConsent(false)");
    expect(panel).toContain("selectedProvider !== \"auto\" && selectedProvider !== \"openrouter\"");
  });

});

  it("uses a conversation-first layout without hiding the user's prompt", () => {
    expect(panel).toContain('order-4 relative z-10 overflow-hidden rounded-[28px] border border-[#e7e7e7] bg-white shadow-[0_8px_30px_rgba(0,0,0,.08)] md:order-1');
    expect(panel).toContain('order-3 md:order-2 overflow-hidden rounded-3xl border border-[#e0e8e1] bg-white');
    expect(panel).toContain('!activeTask && !composerFocused');
    expect(panel).toContain('aria-label="কাজ শুরু করার পরিচিতি"');
    expect(panel).toContain("আজ কী করতে চান?");
    expect(panel).toContain("আপনার প্রশ্ন");
    expect(panel).toContain('{previewUserText(activeTask.prompt) || "নির্দেশনা দেওয়া হয়নি"}');
    expect(panel).toContain('id="workdesk-history" className="order-5 overflow-hidden rounded-3xl border border-[#e0e8e1] bg-white md:order-5" aria-label="ইতিহাস"');
    expect(panel).not.toContain('min-h-[20vh] flex-1 md:hidden');
  });
