import { useEffect, useMemo, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Activity, ArrowDownToLine, Check, CheckCircle2, Clock3, Copy, FileText,
  Filter, Grid2X2, ImagePlus, Lightbulb, Loader2, Menu, MessageSquare, Mic, Plus,
  RefreshCw, RotateCcw, Save, Search, Send, ShieldCheck, Sparkles, WandSparkles,
  XCircle, Volume2, Square, Pencil,
  Ellipsis,
} from "lucide-react";
import FileUploadPanel from "@/components/FileUploadPanel";
import { Streamdown } from "streamdown";
import { normalizeBanglaForSpeech } from "@/lib/bn-speech.mjs";
import { createRequestId } from "@/lib/requestId";
import { toast } from "sonner";
import { resolveWorkDeskTaskSubmission, type WorkDeskTaskSubmission } from "@shared/workDeskTaskSubmission";

const statusLabel: Record<string, string> = {
  queued: "চলছে", running: "চলছে", retry_wait: "চলছে",
  completed: "সম্পন্ন", failed: "ব্যর্থ", cancelled: "বাতিল",
};
const statusTone: Record<string, string> = {
  queued: "border-sky-200 bg-sky-50 text-sky-800",
  running: "border-sky-200 bg-sky-50 text-sky-800",
  retry_wait: "border-sky-200 bg-sky-50 text-sky-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-800",
  failed: "border-rose-200 bg-rose-50 text-rose-800",
  cancelled: "border-slate-200 bg-slate-100 text-slate-600",
};

// Interface cleanup: duplicate navigation, usage widgets, the fixed send bar and the bottom tab bar are
// switched off here and removed in a follow-up PR; keeping the code lets the source-level tests stay meaningful.
const SHOW_LEGACY_CHROME = false;
// The typed question stays short; documents, OCR text and service guidance travel as a separate attachment.
const QUESTION_MAX_CHARS = 300;
const ATTACHMENT_MAX_CHARS = 11_000;

function previewUserText(value: string | null | undefined) {
  const text = (value ?? "").trim();
  if (text.length <= 400) return text;
  const firstBlock = text.split(/\n\s*\n/)[0] ?? text;
  const head = firstBlock.length > 240 ? firstBlock.slice(0, 240).trim() + "…" : firstBlock;
  return head + "\n— সংযুক্ত লেখা সহ পাঠানো হয়েছে";
}

function createWorkDeskRequestId() {
  return createRequestId();
}

function formatDate(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleString("bn-BD", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka",
  });
}
async function copyText(value: string) {
  try { await navigator.clipboard.writeText(value); toast.success("লেখা কপি হয়েছে।"); }
  catch { toast.error("কপি করা যায়নি। ব্রাউজারের clipboard অনুমতি পরীক্ষা করুন।"); }
}

function formatProviderCost(value: unknown) {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,12})?$/.test(raw)) return null;
  return "USD " + raw;
}

function formatTokenCount(value: unknown) {
  const count = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isSafeInteger(count) && count >= 0 ? count.toLocaleString("en-US") : null;
}
function downloadText(value: string, taskId: string) {
  const blob = new Blob([value], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "dsai-workdesk-" + taskId.slice(0, 8) + ".txt";
  document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
}

type SpeechChunk = { text: string; lang: "bn-BD" | "en-US" };

type WorkDeskSpeechResult = { 0: { transcript: string } };
type WorkDeskSpeechEvent = { resultIndex: number; results: ArrayLike<WorkDeskSpeechResult> };
type WorkDeskSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: WorkDeskSpeechEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type WorkDeskSpeechRecognitionConstructor = new () => WorkDeskSpeechRecognition;

function splitSpeechChunks(value: string, maxLength = 220): SpeechChunk[] {
  const chunks: SpeechChunk[] = [];
  const segments = value.replace(/\s+/g, " ").trim().match(/[\u0980-\u09FF]+|[^\u0980-\u09FF]+/g) ?? [];
  for (const segment of segments) {
    const lang = /[\u0980-\u09FF]/.test(segment) ? "bn-BD" : "en-US";
    let remaining = segment.trim();
    while (remaining.length > maxLength) {
      let boundary = remaining.lastIndexOf(" ", maxLength);
      if (boundary < Math.floor(maxLength * 0.55)) boundary = maxLength;
      const text = remaining.slice(0, boundary).trim();
      if (text) chunks.push({ text, lang });
      remaining = remaining.slice(boundary).trim();
    }
    if (remaining) chunks.push({ text: remaining, lang });
  }
  return chunks;
}

export default function WorkDeskTextPanel({ prefillText, skillPrompt, initialShowFiles = false, onOpenTools }: { prefillText?: string | null; skillPrompt?: { id: string; prompt: string } | null; initialShowFiles?: boolean; onOpenTools?: () => void }) {
  const [prompt, setPrompt] = useState("");
  const [attachment, setAttachment] = useState<{ label: string; text: string } | null>(null);
  const [language, setLanguage] = useState<"bn" | "en" | "auto">("bn");
  const [filter, setFilter] = useState<"all" | "active" | "completed" | "failed">("all");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  // Conversation identity is persisted with every task; changing models does not reset context.
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversationSearch, setConversationSearch] = useState("");
  const [showArchivedConversations, setShowArchivedConversations] = useState(false);
  const [renamingConversationId, setRenamingConversationId] = useState<string | null>(null);
  const [conversationTitleDraft, setConversationTitleDraft] = useState("");
  // Follow the newest server task until the user explicitly selects history.
  const [followLatestTask, setFollowLatestTask] = useState(true);
  const [editedResult, setEditedResult] = useState("");
  const [isEditingResult, setIsEditingResult] = useState(false);
  const [draftTaskId, setDraftTaskId] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<"auto" | "openrouter" | "gemini" | "openai" | "anthropic" | "groq">("auto");
  const [selectedModel, setSelectedModel] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [usagePeriodDays, setUsagePeriodDays] = useState<7 | 30 | 90 | null>(30);
  const [showUsageDashboard, setShowUsageDashboard] = useState(false);
  const [providerBillingConsent, setProviderBillingConsent] = useState(false);
  const [showFiles, setShowFiles] = useState(initialShowFiles);
  const [documentExtractionPending, setDocumentExtractionPending] = useState(false);
  const [showCurrentResult, setShowCurrentResult] = useState(true);
  const [composerFocused, setComposerFocused] = useState(false);
  const [isListening, setIsListening] = useState(false);
  // Retain the idempotency key after a transport error; the server may already have persisted the task.
  const [pendingSubmission, setPendingSubmission] = useState<WorkDeskTaskSubmission | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechQueueRef = useRef<SpeechChunk[]>([]);
  const speechRunIdRef = useRef(0);
  const recognitionRef = useRef<WorkDeskSpeechRecognition | null>(null);

  const addAttachment = (label: string, text: string) => {
    const incoming = text.trim();
    if (!incoming) return;
    setAttachment(current => {
      const joined = [current?.text, incoming].filter(Boolean).join("\n\n");
      if (joined.length > ATTACHMENT_MAX_CHARS) toast.info("লেখা অনেক বড়; প্রথম অংশ যুক্ত করা হয়েছে।");
      return { label: current?.label ?? label, text: joined.slice(0, ATTACHMENT_MAX_CHARS) };
    });
  };

  useEffect(() => {
    const incoming = prefillText?.trim();
    if (!incoming) return;
    addAttachment("ছবির লেখা", incoming);
  }, [prefillText]);

  // A selected marketplace skill is a reusable prompt recipe, not an external
  // tool invocation. It is loaded into the normal, authenticated WorkDesk queue.
  useEffect(() => {
    const template = skillPrompt?.prompt.trim();
    if (!template) return;
    if (attachment && attachment.text !== template && !window.confirm("আগের সংযুক্তি বদলে নতুন নির্দেশনা বসবে। এগোবেন?")) return;
    setAttachment({ label: "সেবা-নির্দেশনা", text: template.slice(0, ATTACHMENT_MAX_CHARS) });
    setLanguage("bn");
    toast.success("নির্দেশনা যুক্ত হয়েছে। চাইলে ছোট প্রশ্ন লিখে পাঠান।");
  }, [skillPrompt?.id]);

  const connectorList = trpc.userConnectors.list.useQuery(undefined, { retry: false, staleTime: 30_000 });
  const personalOpenRouterReady = Boolean(connectorList.data?.some(item => item.id === "openrouter" && item.connected && item.workDeskEnabled));
  const personalGeminiReady = Boolean(connectorList.data?.some(item => item.id === "gemini" && item.connected && item.workDeskEnabled));
  const personalOpenAIReady = Boolean(connectorList.data?.some(item => item.id === "openai" && item.connected && item.workDeskEnabled));
  const personalAnthropicReady = Boolean(connectorList.data?.some(item => item.id === "anthropic" && item.connected && item.workDeskEnabled));
  const personalGroqReady = Boolean(connectorList.data?.some(item => item.id === "groq" && item.connected && item.workDeskEnabled));
  const hasPersonalConnector = Boolean(connectorList.data?.some(item => item.connected && item.workDeskEnabled));
  const modelCatalog = trpc.workDesk.openRouterFreeModels.useQuery(undefined, {
    enabled: true,
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const canSelectFreeModel = modelCatalog.data?.platformAvailable === true
    || (selectedProvider === "openrouter" && personalOpenRouterReady);
  useEffect(() => {
    if (selectedModel && (
      !canSelectFreeModel
      || (modelCatalog.data && !modelCatalog.data.models.some(model => model.id === selectedModel))
    )) {
      setSelectedModel("");
    }
  }, [canSelectFreeModel, modelCatalog.data, selectedModel]);
  const canUseFreeRoute = modelCatalog.data?.platformAvailable === true;
  useEffect(() => { if ((!personalOpenRouterReady && selectedProvider === "openrouter") || (!personalGeminiReady && selectedProvider === "gemini") || (!personalOpenAIReady && selectedProvider === "openai") || (!personalAnthropicReady && selectedProvider === "anthropic") || (!personalGroqReady && selectedProvider === "groq")) setSelectedProvider("auto"); }, [personalOpenRouterReady, personalGeminiReady, personalOpenAIReady, personalAnthropicReady, personalGroqReady, selectedProvider]);

  const tasks = trpc.workDesk.textTasks.useQuery({ limit: 30 }, {
    retry: false,
    refetchInterval: query => query.state.data?.some(task => ["queued", "running", "retry_wait"].includes(task.status)) ? 6000 : 30000,
    refetchIntervalInBackground: false,
    staleTime: 5000,
  });
  const usage = trpc.workDesk.usage.useQuery({ limit: 20, periodDays: usagePeriodDays }, {
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const conversations = trpc.workDesk.conversations.useQuery({ limit: 30, includeArchived: showArchivedConversations }, {
    retry: false,
    staleTime: 10_000,
    refetchOnWindowFocus: false,
  });
  const conversationSearchResults = trpc.workDesk.searchConversations.useQuery(
    { query: conversationSearch.trim(), limit: 30, includeArchived: showArchivedConversations },
    { enabled: conversationSearch.trim().length >= 2, retry: false, staleTime: 10_000 },
  );
  const conversationMessages = trpc.workDesk.conversationMessages.useInfiniteQuery(
    { conversationId: conversationId ?? "00000000-0000-4000-8000-000000000000", limit: 100 },
    {
      enabled: Boolean(conversationId),
      retry: false,
      getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
      refetchInterval: query => query.state.data?.pages.some(page => page.items.some(message => ["queued", "running", "streaming"].includes(message.status))) ? 2_000 : false,
      refetchIntervalInBackground: false,
      staleTime: 1_000,
    },
  );
  // Infinite-query pages arrive newest-first; render all loaded pages oldest-first.
  const conversationMessageItems = conversationMessages.data?.pages.slice().reverse().flatMap(page => page.items) ?? [];
  const start = trpc.workDesk.startTextTask.useMutation({
    onSuccess: async () => { await Promise.all([tasks.refetch(), usage.refetch()]); },
    onError: error => {
      toast.error(error.message || "কাজটি শুরু করা যায়নি। তালিকা থেকে আবার শুরু করুন।");
      void tasks.refetch();
    },
  });
  const create = trpc.workDesk.createTextTask.useMutation({
    onSuccess: async result => {
      setPendingSubmission(null);
      setConversationId(result.conversationId);
      setPrompt(""); setAttachment(null); setFollowLatestTask(true); setSelectedTaskId(result.id); setShowCurrentResult(true);
      // Start separately after receiving the task ID. This leaves the UI free
      // to issue Cancel while the provider request is still running.
      if (["queued", "retry_wait"].includes(result.status)) start.mutate({ taskId: result.id });
      await Promise.all([tasks.refetch(), conversations.refetch()]);
      toast.success(result.status === "completed" ? "আপনার কাজ সম্পন্ন হয়েছে।" : "কাজ জমা হয়েছে; প্রক্রিয়া শুরু হচ্ছে।");
    },
    onError: error => toast.error(error.message || "কাজটি জমা দেওয়া যায়নি।"),
  });
  const save = trpc.workDesk.saveTextTaskResult.useMutation({
    onSuccess: async result => {
      setEditedResult(result.result ?? "");
      setIsEditingResult(false);
      await tasks.refetch();
      toast.success("আপনার সম্পাদিত ফলাফল স্থায়ীভাবে সংরক্ষণ হয়েছে।");
    },
    onError: error => toast.error(error.message || "সম্পাদিত ফলাফল সংরক্ষণ করা যায়নি।"),
  });
  const retry = trpc.workDesk.retryTextTask.useMutation({
    onSuccess: async result => {
      setFollowLatestTask(true);
      setSelectedTaskId(result.id);
      setShowCurrentResult(true);
      if (result.status === "queued") start.mutate({ taskId: result.id });
      await tasks.refetch();
      toast.success("কাজটি আবার শুরু হচ্ছে।");
    },
    onError: error => toast.error(
      error.message.includes("provider_outcome_requires_reconciliation")
        ? "আগের AI অনুরোধের ফলাফল নিশ্চিত নয় বা উত্তর ইতিমধ্যে পাওয়া গেছে। দ্বৈত খরচ এড়াতে পুনরায় পাঠানো বন্ধ রাখা হয়েছে; আগে Usage ও provider request reference মিলিয়ে দেখুন।"
        : error.message || "কাজটি আবার শুরু করা যায়নি।",
    ),
  });
  const cancel = trpc.workDesk.cancelTextTask.useMutation({
    onSuccess: async () => { await tasks.refetch(); toast.info("কাজ বাতিল করা হয়েছে।"); },
    onError: error => toast.error(error.message || "কাজটি বাতিল করা যায়নি।"),
  });
  const renameConversation = trpc.workDesk.renameConversation.useMutation({
    onSuccess: async () => {
      setRenamingConversationId(null);
      setConversationTitleDraft("");
      await conversations.refetch();
      toast.success("কথোপকথনের নাম সংরক্ষণ হয়েছে।");
    },
    onError: error => toast.error(error.message || "নাম পরিবর্তন করা যায়নি।"),
  });
  const pinConversation = trpc.workDesk.setConversationPinned.useMutation({
    onSuccess: async () => { await conversations.refetch(); },
    onError: error => toast.error(error.message || "পিনের অবস্থা পরিবর্তন করা যায়নি।"),
  });
  const archiveConversation = trpc.workDesk.setConversationArchived.useMutation({
    onSuccess: async result => {
      if (result.archivedAt && conversationId === result.id) { setConversationId(null); setShowCurrentResult(false); }
      await conversations.refetch();
      toast.success("কথোপকথন আর্কাইভ করা হয়েছে।");
    },
    onError: error => toast.error(error.message || "আর্কাইভ করা যায়নি।"),
  });
  const deleteConversation = trpc.workDesk.deleteConversation.useMutation({
    onSuccess: async (_result, variables) => {
      if (conversationId === variables.conversationId) { setConversationId(null); setShowCurrentResult(false); }
      await conversations.refetch();
      toast.success("কথোপকথন তালিকা থেকে সরানো হয়েছে।");
    },
    onError: error => toast.error(error.message || "কথোপকথন সরানো যায়নি।"),
  });

  const allTasks = tasks.data ?? [];
  const retryTaskWithConsent = (taskId: string) => {
    const task = allTasks.find(item => item.id === taskId);
    const paid = Boolean(task?.requestedProvider && task.requestedProvider !== "openrouter");
    const providerName = task?.requestedProvider === "openai" ? "OpenAI" : task?.requestedProvider === "anthropic" ? "Anthropic" : task?.requestedProvider === "groq" ? "Groq" : task?.requestedProvider === "gemini" ? "Google Gemini" : "OpenRouter";
    const groqAgeNote = task?.requestedProvider === "groq" ? " আপনি নিশ্চিত করুন যে আপনার বয়স কমপক্ষে ১৮ বছর।" : "";
    if (paid && !window.confirm(`এই retry-তে আপনার ${providerName} API key ব্যবহার হবে এবং provider আপনার account-এ charge করতে পারে।${groqAgeNote} আপনি কি নতুন paid request-এ সম্মতি দিচ্ছেন?`)) return;
    retry.mutate({ taskId, ...(paid ? { providerConsent: true } : {}), ...(task?.requestedProvider === "groq" ? { ageConfirmed: true } : {}) });
  };
  const activeCount = allTasks.filter(task => ["queued", "running", "retry_wait"].includes(task.status)).length;
  const completedCount = allTasks.filter(task => task.status === "completed").length;
  const failedCount = allTasks.filter(task => task.status === "failed").length;
  const latestTaskTitleByConversation = useMemo(() => {
    const map = new Map<string, string>();
    for (const task of allTasks) {
      if (!task.conversationId || map.has(task.conversationId)) continue;
      map.set(task.conversationId, task.prompt ? task.prompt.slice(0, 60) : "নির্দেশনা");
    }
    return map;
  }, [allTasks]);
  const filteredTasks = useMemo(() => allTasks.filter(task => {
    const matchesFilter = filter === "all" ||
      (filter === "active" && ["queued", "running", "retry_wait"].includes(task.status)) ||
      (filter === "completed" && task.status === "completed") ||
      (filter === "failed" && task.status === "failed");
    const q = conversationSearch.trim().toLocaleLowerCase();
    return matchesFilter && (!q || String(task.prompt ?? "").toLocaleLowerCase().includes(q));
  }), [allTasks, conversationSearch, filter]);
  const activeTask = allTasks.find(task => task.id === selectedTaskId) ?? null;
  const visibleConversations = conversationSearch.trim().length >= 2
    ? (conversationSearchResults.data ?? [])
    : (conversations.data ?? []);
  const filteredConversations = visibleConversations.filter(conversation =>
    filter === "all" || allTasks.some(task =>
      task.conversationId === conversation.id && (
        (filter === "active" && ["queued", "running", "retry_wait"].includes(task.status)) ||
        (filter === "completed" && task.status === "completed") ||
        (filter === "failed" && task.status === "failed")
      ),
    ),
  );
  const standaloneTasks = filteredTasks.filter(task =>
    !task.conversationId || !filteredConversations.some(conversation => conversation.id === task.conversationId),
  );

  // One chronological History feed combines conversations and standalone tasks.
  const historyItems = [
    ...filteredConversations.map(conversation => ({ kind: "conversation" as const, date: conversation.updatedAt, conversation })),
    ...standaloneTasks.map(task => ({ kind: "task" as const, date: task.createdAt, task })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  useEffect(() => {
    if (followLatestTask && allTasks.length > 0 && selectedTaskId !== allTasks[0].id) {
      // The first cached response may be stale; keep following the newest row after refetch.
      setSelectedTaskId(allTasks[0].id);
      return;
    }
    if (!activeTask) {
      if (!selectedTaskId && allTasks.length > 0) setSelectedTaskId(allTasks[0].id);
      return;
    }

    if (draftTaskId !== activeTask.id) {
      // A newly selected task starts with its persisted result, never the prior task's draft.
      setEditedResult(activeTask.result ?? "");
      setIsEditingResult(false);
      setDraftTaskId(activeTask.id);
      return;
    }

    // Polling updates the same task object as queued/running work completes.
    // Hydrate its result when it arrives, but never overwrite an active or unsaved edit.
    const persistedOriginal = activeTask.originalResult ?? "";
    const hasLocalDraft = editedResult.trim().length > 0
      && editedResult !== persistedOriginal
      && editedResult !== (activeTask.result ?? "");
    if (
      activeTask.status === "completed"
      && !isEditingResult
      && !hasLocalDraft
      && editedResult !== (activeTask.result ?? "")
    ) {
      setEditedResult(activeTask.result ?? "");
    }
  }, [
    activeTask?.id,
    activeTask?.status,
    activeTask?.result,
    activeTask?.originalResult,
    draftTaskId,
    selectedTaskId,
    allTasks,
    followLatestTask,
    isEditingResult,
    editedResult,
  ]);

  const stopSpeaking = () => {
    speechRunIdRef.current += 1;
    speechQueueRef.current = [];
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const speakResult = () => {
    if (!editedResult.trim()) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      toast.error("এই ব্রাউজারে Read Aloud সমর্থিত নয়।");
      return;
    }
    stopSpeaking();
    const normalized = normalizeBanglaForSpeech(editedResult).text;
    speechQueueRef.current = splitSpeechChunks(normalized);
    const runId = speechRunIdRef.current;
    const voices = window.speechSynthesis.getVoices();

    const speakNext = () => {
      if (runId !== speechRunIdRef.current) return;
      const chunk = speechQueueRef.current.shift();
      if (!chunk) { setIsSpeaking(false); return; }
      const preferredVoice = voices.find(voice => chunk.lang === "bn-BD"
        ? /^(bn|bn-bd)(-|$)/i.test(voice.lang)
        : /^(en-us|en-gb|en)(-|$)/i.test(voice.lang));
      const utterance = new SpeechSynthesisUtterance(chunk.text);
      utterance.lang = chunk.lang;
      utterance.rate = 0.92;
      if (preferredVoice) utterance.voice = preferredVoice;
      utterance.onend = speakNext;
      utterance.onerror = event => {
        if (runId !== speechRunIdRef.current) return;
        speechQueueRef.current = [];
        setIsSpeaking(false);
        if (event.error !== "canceled" && event.error !== "interrupted") toast.error("লেখাটি পড়ে শোনানো যায়নি।");
      };
      window.speechSynthesis.speak(utterance);
    };
    setIsSpeaking(true);
    speakNext();
  };

  useEffect(() => () => {
    speechRunIdRef.current += 1;
    speechQueueRef.current = [];
    recognitionRef.current?.abort();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const stopSpeechInput = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  const startSpeechInput = (continuous = false) => {
    if (isListening) {
      stopSpeechInput();
      return;
    }

    const speechWindow = window as unknown as {
      SpeechRecognition?: WorkDeskSpeechRecognitionConstructor;
      webkitSpeechRecognition?: WorkDeskSpeechRecognitionConstructor;
    };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      toast.error("এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়।");
      return;
    }

    try {
      const recognition = new Recognition();
      recognition.lang = language === "en" ? "en-US" : "bn-BD";
      recognition.continuous = continuous;
      recognition.interimResults = false;
      recognition.onresult = event => {
        const transcript = Array.from(
          { length: event.results.length - event.resultIndex },
          (_, index) => event.results[event.resultIndex + index][0]?.transcript ?? "",
        ).join(" ").trim();
        if (transcript) {
          setPrompt(current => [current.trim(), transcript].filter(Boolean).join(" ").slice(0, QUESTION_MAX_CHARS));
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
        recognitionRef.current = null;
        toast.error("মাইক্রোফোন ইনপুট পাওয়া যায়নি। ব্রাউজারের microphone permission পরীক্ষা করুন।");
      };
      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      toast.error("ভয়েস ইনপুট শুরু করা যায়নি। আবার চেষ্টা করুন।");
    }
  };

  const startNewChat = () => {
    if (documentExtractionPending || create.isPending) {
      toast.info("বর্তমান কাজ বা নথি প্রক্রিয়া শেষ হলে নতুন চ্যাট শুরু করুন।");
      return;
    }
    stopSpeaking();
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setIsListening(false);
    setPrompt(""); setAttachment(null);
    setConversationId(null);
    setSelectedTaskId(null);
    setShowCurrentResult(false);
    setFollowLatestTask(false);
    setIsEditingResult(false);
    setShowFiles(false);
    setSelectedProvider("auto");
    setSelectedModel("");
    setProviderBillingConsent(false);
    setPendingSubmission(null);
    setEditedResult("");
    setDraftTaskId(null);
  };

  const isSubmitting = create.isPending || start.isPending;
  const isPaidProviderSelected = selectedProvider === "gemini" || selectedProvider === "openai" || selectedProvider === "anthropic" || selectedProvider === "groq";
  const selectedProviderReady = selectedProvider === "gemini" ? personalGeminiReady : selectedProvider === "openai" ? personalOpenAIReady : selectedProvider === "anthropic" ? personalAnthropicReady : selectedProvider === "groq" ? personalGroqReady : selectedProvider === "openrouter" ? personalOpenRouterReady : canUseFreeRoute;
  const canSubmit = (prompt.trim().length >= 3 || Boolean(attachment)) && prompt.trim().length <= QUESTION_MAX_CHARS && !documentExtractionPending && !isSubmitting && (isPaidProviderSelected ? providerBillingConsent && selectedProviderReady : selectedProviderReady);
  const submitPrompt = () => {
    if (isSubmitting) return;
    if (documentExtractionPending) {
      toast.info("নথির নিরাপত্তা যাচাই ও লেখা পড়া শেষ হলে পাঠাতে পারবেন।");
      return;
    }
    const cleanPrompt = prompt.normalize("NFC").trim();
    if (cleanPrompt.length < 3 && !attachment) {
      toast.info("পাঠানোর আগে কমপক্ষে ৩টি অক্ষর লিখুন।");
      document.getElementById("workdesk-text-prompt")?.focus();
      return;
    }
    if (cleanPrompt.length > QUESTION_MAX_CHARS) {
      toast.error("প্রশ্ন ৩০০ অক্ষরের মধ্যে রাখুন। বড় লেখা নথি হিসেবে যুক্ত করুন।");
      return;
    }
    if (isPaidProviderSelected && !providerBillingConsent) {
      toast.info("Paid provider ব্যবহারের আগে এই request-এর billing consent দিন।");
      return;
    }
    if (selectedProvider === "auto" && !canUseFreeRoute) {
      toast.info("DSAI Free route অনুপলব্ধ। নিজের OpenRouter key সংযুক্ত করে “আমার OpenRouter Free” নির্বাচন করুন।");
      return;
    }
    if (selectedProvider === "openrouter" && !personalOpenRouterReady) {
      toast.info("নির্দেশনা পাঠানোর আগে আপনার OpenRouter API key সংযুক্ত করুন।");
      return;
    }
    const fullPrompt = [cleanPrompt, attachment?.text].filter(Boolean).join("\n\n");
    try {
      const submission = resolveWorkDeskTaskSubmission(
        pendingSubmission,
        { prompt: fullPrompt, language, conversationId: conversationId ?? createWorkDeskRequestId(), ...(selectedProvider === "openrouter" ? { provider: "openrouter" as const } : selectedProvider !== "auto" ? { provider: selectedProvider, providerConsent: providerBillingConsent } : {}), ...(selectedProvider === "groq" ? { ageConfirmed: providerBillingConsent } : {}), ...(selectedModel ? { requestedModel: selectedModel } : {}) },
        createWorkDeskRequestId,
      );
      setConversationId(submission.conversationId ?? null);
      setPendingSubmission(submission);
      create.mutate(submission);
      if (isPaidProviderSelected) setProviderBillingConsent(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "অনুরোধ প্রস্তুত করা যায়নি। আবার চেষ্টা করুন।");
    }
  };
  const hasUnsavedEdits = Boolean(activeTask?.status === "completed" && editedResult.trim() && editedResult !== (activeTask.result ?? ""));

  return (
    <section className="mx-auto flex min-h-[100dvh] w-full max-w-7xl flex-col gap-y-4 pb-6 md:min-h-0 md:gap-y-8 md:pb-0" aria-labelledby="workdesk-title">
      <div className="order-0 sticky top-0 z-40 -mx-4 flex items-center justify-between border-b border-[#ececec] bg-white/95 px-4 py-3 backdrop-blur md:hidden">
        <details className="relative">
          <summary aria-label="DSAI নেভিগেশন মেনু" className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-full bg-white text-[#202020] shadow-[0_2px_12px_rgba(0,0,0,.07)] [&::-webkit-details-marker]:hidden">
            <Menu size={21} />
          </summary>
          <nav className="absolute left-0 top-12 z-50 min-w-56 rounded-2xl border border-[#e8e8e8] bg-white p-2 shadow-xl" aria-label="কর্মক্ষেত্রের নেভিগেশন">
            <button type="button" onClick={startNewChat} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[#24372c] hover:bg-[#f5f7f5]"><MessageSquare size={17} /> নতুন চ্যাট</button>
            <a href="/ai-hub" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-[#52675b] hover:bg-[#f5f7f5]"><Lightbulb size={17} /> AI Hub / সেবা খুঁজুন</a>
            <button type="button" onClick={() => setShowFiles(true)} aria-controls="workdesk-tools" aria-expanded={showFiles} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-[#52675b] hover:bg-[#f5f7f5]"><Grid2X2 size={17} /> ফাইল ও নথি যোগ করুন</button>
          <button type="button" onClick={() => document.getElementById("workdesk-history")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-[#52675b] hover:bg-[#f5f7f5]"><Clock3 size={17} /> আগের কাজ ও কথোপকথন</button>
          {onOpenTools && <button type="button" onClick={onOpenTools} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-[#52675b] hover:bg-[#f5f7f5]"><Grid2X2 size={17} /> সেবা, টুল ও সংযোগ</button>}
            <a href="/documents" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-[#52675b] hover:bg-[#f5f7f5]"><FileText size={17} /> নথি</a>
          <a href="/plans" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-[#52675b] hover:bg-[#f5f7f5]"><Sparkles size={17} /> ব্যবহারসীমা</a>
          </nav>
        </details>

        {SHOW_LEGACY_CHROME && (
<a href="/plans" aria-label="বিনামূল্যে ব্যবহার plan details" title="বিনামূল্যে ব্যবহার" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#eaf4ee] px-4 py-2.5 text-sm font-semibold text-[#176b4b] transition hover:bg-[#dcefe3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#176b4b]">
          <Sparkles size={17} /> বিনামূল্যে ব্যবহার
        </a>
)}

        <button type="button" onClick={startNewChat} aria-label="নতুন কথোপকথন শুরু করুন" title="নতুন কথোপকথন" className="grid h-11 w-11 place-items-center rounded-full bg-white text-[#202020] shadow-[0_2px_12px_rgba(0,0,0,.07)] transition hover:bg-[#f7f9fc]">
          <Plus size={23} />
        </button>
      </div>

      <header className="order-0 hidden flex-wrap items-end justify-between gap-4 px-1 md:flex">
        <div>
          
          <h1 id="workdesk-title" className="text-3xl font-semibold tracking-tight text-[#1d3028] sm:text-4xl lg:text-5xl">কী করতে চান?</h1>
          
        </div>
        <div className="flex items-center gap-2 text-sm text-[#52675b]">
          <span className="rounded-full border border-[#dce7df] bg-white px-3 py-2.5 text-sm"><Activity className="mr-1 inline h-3.5 w-3.5 text-[#27805b]" />{activeCount.toLocaleString("bn-BD")} চলমান</span>
          <span className="rounded-full border border-[#dce7df] bg-white px-3 py-2.5 text-sm"><CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-emerald-600" />{completedCount.toLocaleString("bn-BD")} সম্পন্ন</span>
        </div>
      </header>
      {SHOW_LEGACY_CHROME && (
<nav aria-label="Work Desk navigation" className="order-0 flex flex-wrap items-center gap-2 px-1">
        <Button type="button" variant="outline" size="sm" onClick={startNewChat}>
          নতুন কাজ
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => document.getElementById("workdesk-history")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        >
          ইতিহাস
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void usage.refetch();
            setShowUsageDashboard(true);
            requestAnimationFrame(() => {
              document.getElementById("workdesk-usage")?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
          }}
        >
          ব্যবহার
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => {
            setShowFiles(true);
            requestAnimationFrame(() => {
              document.getElementById("workdesk-tools")?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
          }}>
          সংযোগ
        </Button>
      </nav>
)}


      {SHOW_LEGACY_CHROME && usage.data && (
        <>
<div className="order-1 flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowUsageDashboard(value => !value)}
          >
            {showUsageDashboard ? "AI ব্যবহার লুকান" : "AI ব্যবহার দেখুন"}
          </Button>
        </div>
        <section id="workdesk-usage" className="order-1 grid gap-3 rounded-2xl border border-[#e3eae3] bg-[#fbfdfb] p-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="বাস্তব AI ব্যবহার সারাংশ" hidden={!showUsageDashboard}>
          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#263c30]">AI ব্যবহার / Usage dashboard</h2>
              <p className="mt-1 text-[10px] text-[#839087]">প্রদানকারীর রিপোর্ট করা usage</p>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#52675b]">
              <span>সময়কাল</span>
              <select
                aria-label="ব্যবহারের হিসাবের সময়কাল"
                value={usagePeriodDays === null ? "all" : String(usagePeriodDays)}
                onChange={event => {
                  const value = event.currentTarget.value;
                  if (value === "all") setUsagePeriodDays(null);
                  else if (value === "7") setUsagePeriodDays(7);
                  else if (value === "90") setUsagePeriodDays(90);
                  else setUsagePeriodDays(30);
                }}
                className="min-h-9 rounded-lg border border-[#dce7df] bg-white px-2 text-xs text-[#263c30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#27805b]"
              >
                <option value="7">শেষ ৭ দিন</option>
                <option value="30">শেষ ৩০ দিন</option>
                <option value="90">শেষ ৯০ দিন</option>
                <option value="all">সব সময়</option>
              </select>
            </label>
          </div>
          {Number(usage.data.summary.requestCount ?? 0) > 0 ? (
            <>
              <div><p className="text-[11px] text-[#718078]">সম্পন্ন AI inference</p><p className="mt-1 text-lg font-semibold text-[#263c30]">{Number(usage.data.summary.requestCount).toLocaleString("bn-BD")}</p><p className="mt-1 text-[10px] text-[#839087]">DSAI: {Number(usage.data.summary.platformRequestCount ?? 0).toLocaleString("bn-BD")} · আপনার API: {Number(usage.data.summary.byokRequestCount ?? 0).toLocaleString("bn-BD")}</p></div>
              <div><p className="text-[11px] text-[#718078]">অপেক্ষমাণ / অনিশ্চিত</p><p className="mt-1 text-lg font-semibold text-amber-700">{Number(usage.data.summary.pendingCount ?? 0).toLocaleString("bn-BD")}</p><p className="mt-1 text-[10px] text-[#839087]">চলমান বা provider report-এর অপেক্ষায় থাকা অনুরোধ</p></div>
              <div><p className="text-[11px] text-[#718078]">ব্যর্থ</p><p className="mt-1 text-lg font-semibold text-rose-700">{Number(usage.data.summary.failedCount ?? 0).toLocaleString("bn-BD")}</p><p className="mt-1 text-[10px] text-[#839087]">সম্পন্ন হয়নি; কাজের তালিকা থেকে আবার চেষ্টা করা যাবে</p></div>
              <div><p className="text-[11px] text-[#718078]">রিপোর্ট পাওয়া টোকেন</p><p className="mt-1 text-lg font-semibold text-[#263c30]">{formatTokenCount(usage.data.summary.reportedTotalTokens) ?? "তথ্য পাওয়া যায়নি"}</p><p className="mt-1 text-[10px] text-[#839087]">DSAI: {formatTokenCount(usage.data.summary.platformReportedTokens) ?? "—"} · BYOK: {formatTokenCount(usage.data.summary.byokReportedTokens) ?? "—"}</p><p className="mt-1 text-[10px] text-[#839087]">{Number(usage.data.summary.reportedUsageCount ?? 0).toLocaleString("bn-BD")} / {Number(usage.data.summary.requestCount).toLocaleString("bn-BD")} inference-এ usage report</p></div>
              <div><p className="text-[11px] text-[#718078]">DSAI সংযোগের রিপোর্ট করা খরচ</p><p className="mt-1 text-lg font-semibold text-[#263c30]">{formatProviderCost(usage.data.summary.platformProviderCostUsd) ?? "প্রদানকারী খরচ জানায়নি"}</p><p className="mt-1 text-[10px] text-[#839087]">{Number(usage.data.summary.platformCostReportedCount ?? 0).toLocaleString("bn-BD")}টি খরচ-রিপোর্ট · DSAI provider expenditure; আপনার বিল নয়</p></div>
              <div><p className="text-[11px] text-[#718078]">আপনার API (BYOK) রিপোর্ট করা খরচ</p><p className="mt-1 text-lg font-semibold text-[#263c30]">{formatProviderCost(usage.data.summary.byokProviderCostUsd) ?? "প্রদানকারী খরচ জানায়নি"}</p><p className="mt-1 text-[10px] text-[#839087]">{Number(usage.data.summary.byokCostReportedCount ?? 0).toLocaleString("bn-BD")}টি খরচ-রিপোর্ট · provider-এর হিসাব; আপনার invoice নয়</p></div>
            </>
          ) : (
            <p className="sm:col-span-2 lg:col-span-4 rounded-xl border border-dashed border-[#dce7df] bg-white px-4 py-5 text-center text-xs leading-5 text-[#718078]">
              {Number(usage.data.summary.pendingCount ?? 0) + Number(usage.data.summary.failedCount ?? 0) > 0 ? <>এই সময়সীমায় কোনো সম্পন্ন inference record নেই। এখন {Number(usage.data.summary.pendingCount ?? 0).toLocaleString("bn-BD")}টি অনুরোধ অপেক্ষমাণ এবং {Number(usage.data.summary.failedCount ?? 0).toLocaleString("bn-BD")}টি ব্যর্থ — উপরের কাউন্টার ও কাজের তালিকা দেখুন।</> : <>এই সময়সীমায় কোনো সম্পন্ন inference record নেই। কাজ সম্পন্ন হলে provider-এর রিপোর্ট করা token ও খরচ এখানে দেখা যাবে।</>}
            </p>
          )}
          <details className="sm:col-span-2 lg:col-span-4 rounded-xl border border-[#e3eae3] bg-white px-3 py-2">
            <summary className="cursor-pointer text-xs font-medium text-[#52675b]">খরচ ও usage বিস্তারিত</summary>
            <p className="mt-2 text-[10px] leading-5 text-[#839087]">রিপোর্ট করা inference cost পূর্ণ invoice, tax বা তৃতীয় পক্ষের fee-এর বিকল্প নয়। provider কোনো metric না দিলে সেটি অনুপস্থিতই থাকবে।</p>
          </details>
          {Number(usage.data.summary.unreconciledByokRequestCount ?? 0) > 0 && <p className="sm:col-span-2 lg:col-span-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950">{Number(usage.data.summary.unreconciledByokRequestCount).toLocaleString("bn-BD")}টি BYOK অনুরোধের provider outcome বা usage record এখনো পুনর্মিলিত হয়নি। অনুমান করে token/খরচ যোগ করা হয়নি; দ্বৈত চার্জ এড়াতে পুনরায় পাঠানোর আগে provider history পরীক্ষা করুন।</p>}
          {Number(usage.data.summary.unreconciledPlatformRequestCount ?? 0) > 0 && <p className="sm:col-span-2 lg:col-span-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950">DSAI সংযোগের {Number(usage.data.summary.unreconciledPlatformRequestCount).toLocaleString("bn-BD")}টি অনুরোধের provider outcome বা usage record নিশ্চিত নয়। এগুলো সম্পন্ন inference total-এ যোগ করা হয়নি এবং পুনর্মিলন না হওয়া পর্যন্ত স্বয়ংক্রিয়ভাবে পুনরায় পাঠানো হবে না।</p>}
          {usage.data.events.length > 0 && (
            <details className="sm:col-span-2 lg:col-span-4">
              <summary className="cursor-pointer text-xs font-medium text-[#52675b]">সাম্প্রতিক usage record দেখুন</summary>
              <div className="mt-3 space-y-2">
                {usage.data.events.slice(0, 5).map(event => (
                  <div key={event.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e8eee8] pt-2 text-xs">
                    <span className="min-w-0 flex-1 break-all text-[#52675b]">{event.provider}{event.upstreamProvider ? ` → ${event.upstreamProvider}` : ""}{event.model ? ` · ${event.model}` : ""}</span>
                    <span className="text-[#718078]">{formatTokenCount(event.totalTokens) ? `${formatTokenCount(event.totalTokens)} tokens` : "টোকেন তথ্য নেই"}</span>
                    {event.providerRequestId && <span className="max-w-full break-all text-[#9aa59e]" title="Provider request reference">Ref: {event.providerRequestId}</span>}
                    <span className="text-[#718078]">{formatProviderCost(event.providerCostUsd) ?? "খরচ রিপোর্ট হয়নি"}</span>
                    <span className="text-[#839087]">{event.billingScope === "byok" ? "আপনার API" : "DSAI সংযোগ"}</span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </section>
        </>
      )}
      {SHOW_LEGACY_CHROME && usage.isError && <div className="order-1 flex items-center gap-2 text-xs text-[#839087]" role="status">
            <span>ব্যবহারের হিসাব এখন পাওয়া যাচ্ছে না।</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void usage.refetch()} disabled={usage.isFetching}>
              আবার চেষ্টা
            </Button>
          </div>}

      {!activeTask && !composerFocused && (
        <section className="order-1 flex min-h-[22vh] flex-col items-center justify-center px-6 py-8 text-center md:hidden" aria-label="কাজ শুরু করার পরিচিতি">
          <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-[#eaf4ee] text-[#176b4b]">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="text-xl font-semibold tracking-tight text-[#263c30]">আজ কী করতে চান?</h2>
          <p className="mt-2 max-w-xs text-sm leading-6 text-[#718078]">প্রশ্ন লিখুন, নথি যোগ করুন অথবা আপনার কাজের জন্য উপযুক্ত AI সেবা খুঁজুন।</p>
        </section>
      )}

      {SHOW_LEGACY_CHROME && !composerFocused && (
        <div className="order-2 flex flex-col gap-4 px-6 md:hidden" aria-label="Quick actions">
          <a href="/creative-studio" className="flex min-h-11 items-center gap-3 text-left text-sm font-medium text-[#252525] transition hover:text-[#176b4b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#176b4b]">
            <ImagePlus size={20} className="text-[#555]" /> ছবি তৈরি করুন
          </a>
          <button type="button" onClick={() => { setPrompt(current => [current.trim(), "নিচের বিষয়টি লিখুন বা সম্পাদনা করুন:"].filter(Boolean).join("\n\n").slice(0, QUESTION_MAX_CHARS)); document.getElementById("workdesk-text-prompt")?.focus(); }} className="flex min-h-9 items-center gap-3 text-left text-sm font-medium text-[#252525]">
            <Pencil size={19} className="text-[#555]" /> লিখুন বা সম্পাদনা করুন
          </button>
        </div>
      )}

      {conversationId && (
        <section className="order-3 md:order-2 overflow-hidden rounded-3xl border border-[#e0e8e1] bg-white" aria-label="কথোপকথনের বার্তা" aria-live="polite">
          <div className="flex items-center justify-between gap-3 border-b border-[#edf1ed] px-5 py-3">
            <div>
              <h2 className="text-sm font-semibold text-[#263c30]">কথোপকথন</h2>
              <p className="text-xs text-[#778278]">প্রতিটি প্রশ্ন ও AI উত্তর আলাদাভাবে সংরক্ষিত</p>
            </div>
            <div className="flex items-center gap-2">
              {conversationMessages.hasNextPage && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void conversationMessages.fetchNextPage()}
                  disabled={conversationMessages.isFetchingNextPage}
                >
                  {conversationMessages.isFetchingNextPage ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
                  {conversationMessages.isFetchingNextPage ? "লোড হচ্ছে…" : "পুরোনো বার্তা"}
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" onClick={() => void conversationMessages.refetch()} disabled={conversationMessages.isFetching}>
                <RefreshCw className={"mr-1 h-3.5 w-3.5 " + (conversationMessages.isFetching ? "animate-spin" : "")} /> হালনাগাদ
              </Button>
            </div>
          </div>
          <div className="space-y-4 p-4 sm:p-5">
            {conversationMessages.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-[#778278]"><Loader2 className="h-4 w-4 animate-spin" /> কথোপকথন লোড হচ্ছে…</div>
            ) : conversationMessages.isError ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                কথোপকথনের বার্তা এখন পাওয়া যাচ্ছে না। ডেটাবেস migration ও সংযোগ যাচাই প্রয়োজন।
                <Button type="button" variant="outline" size="sm" className="ml-2 mt-2" onClick={() => void conversationMessages.refetch()}>আবার চেষ্টা</Button>
              </div>
            ) : conversationMessageItems.length ? conversationMessageItems.map(message => (
              <article key={message.id} className={"max-w-[94%] rounded-2xl p-4 sm:max-w-[88%] " + (message.role === "user" ? "ml-auto bg-[#eaf4ee] text-[#24372d]" : "mr-auto border border-[#e5ebe5] bg-[#fbfdfb] text-[#263c30]")}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#718078]">
                  <span>{message.role === "user" ? "আপনি" : "DSAI"}</span>
                  <span>{message.status === "completed" ? "সম্পন্ন" : message.status === "failed" ? "ব্যর্থ" : message.status === "cancelled" ? "বাতিল" : "উত্তর তৈরি হচ্ছে"}</span>
                </div>
                {message.role === "assistant" && message.status === "failed" ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-800">
                    দুঃখিত — উত্তর তৈরি করা যায়নি। সাময়িক সমস্যা হতে পারে।
                    {message.taskId && allTasks.some(task => task.id === message.taskId) && (
                      <Button type="button" size="sm" variant="outline" className="ml-2" onClick={() => { const tid = message.taskId!; retryTaskWithConsent(tid); }} disabled={retry.isPending}>
                        <RotateCcw className="mr-1 h-3 w-3" /> আবার চেষ্টা করুন
                      </Button>
                    )}
                  </div>
                ) : message.role === "assistant" && message.content ? (
                  <div className="prose prose-sm max-w-none break-words text-[#263c30] sm:prose-base"><Streamdown>{message.content}</Streamdown></div>
                ) : message.role === "user" ? (
                  <p className="whitespace-pre-wrap break-words text-sm leading-7">{previewUserText(message.content)}</p>
                ) : message.status === "cancelled" ? (
                  <p className="text-sm leading-7 text-[#778278]">এই অনুরোধটি বাতিল করা হয়েছে।</p>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-[#718078]"><Loader2 className="h-4 w-4 animate-spin" /> উত্তর প্রস্তুত হচ্ছে…</p>
                )}
                {message.role === "assistant" && message.status !== "completed" && (message.provider || message.model) && !message.provider && !message.model && null}
                {message.role === "assistant" && message.status === "completed" && (message.provider || message.model) && (
                  <p className="mt-3 border-t border-[#e5ebe5] pt-2 text-[10px] text-[#839087]">
                    {[message.provider, message.model].filter(Boolean).join(" · ")}
                  </p>
                )}
                {message.role === "assistant" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {message.status === "completed" && message.content && (
                      <>
                        <Button type="button" size="sm" variant="outline" onClick={() => void copyText(message.content)}>কপি</Button>
                        {allTasks.some(task => task.id === message.taskId) && (
                          <Button type="button" size="sm" variant="outline" onClick={() => {
                            setEditedResult(message.content);
                            setDraftTaskId(message.taskId);
                            setSelectedTaskId(message.taskId);
                            setShowCurrentResult(true);
                            setIsEditingResult(true);
                          }}>সম্পাদনা ও ডাউনলোড</Button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </article>
            )) : (
              <p className="py-6 text-center text-sm text-[#778278]">এই কথোপকথনে এখনো কোনো বার্তা নেই।</p>
            )}
          </div>
        </section>
      )}

      {activeTask && showCurrentResult && (!conversationId || conversationMessages.isError || !conversationMessageItems.length || isEditingResult) && (
        <section className="order-3 md:order-2 overflow-hidden rounded-3xl border border-[#e0e8e1] bg-white shadow-[0_8px_28px_rgba(22,55,38,.04)]" aria-label="আপনার কাজের ফলাফল" aria-live="polite" hidden={!(selectedTaskId || tasks.data?.some(task => ["queued", "running", "retry_wait"].includes(task.status)))}>
          <div className="flex items-center justify-between gap-3 border-b border-[#edf1ed] px-5 py-3">
            <span className="text-sm font-semibold text-[#344b3c]">আপনার কাজের ফলাফল</span>
            <span className={"rounded-full border px-2.5 py-1 text-[10px] font-medium " + (statusTone[activeTask.status] ?? statusTone.cancelled)}>{statusLabel[activeTask.status] ?? "অবস্থা জানা যাচ্ছে না"}</span>
          </div>
          <div className="px-5 pt-5 sm:px-6">
            <div className="ml-auto max-w-3xl rounded-2xl rounded-br-md bg-[#eaf4ee] px-4 py-3 text-sm leading-7 text-[#274635] sm:px-5">
              <p className="mb-1 text-[11px] font-semibold text-[#5f7868]">আপনার প্রশ্ন</p>
              <p className="whitespace-pre-wrap break-words">{previewUserText(activeTask.prompt) || "নির্দেশনা দেওয়া হয়নি"}</p>
            </div>
          </div>
          {activeTask.status === "completed" ? (
            <div className="space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-[#20372c] sm:text-lg">DSAI উত্তর</p>
                  
                </div>
                <details className="group rounded-xl border border-[#e5ebe5] bg-[#f8faf8] px-3 py-2 text-xs text-[#637268]">
                  <summary className="cursor-pointer font-medium">সেবার বিবরণ</summary>
                  <div className="mt-2 space-y-1 border-t border-[#e5ebe5] pt-2">
                    <p>সংযোগের ধরন: {activeTask.requestedProvider === "openrouter" ? "আপনার OpenRouter API" : activeTask.requestedProvider === "gemini" ? "আপনার Google Gemini API" : activeTask.requestedProvider === "openai" ? "আপনার OpenAI API" : activeTask.requestedProvider === "anthropic" ? "আপনার Anthropic API" : activeTask.requestedProvider === "groq" ? "আপনার Groq API" : "DSAI-এর বিনামূল্যের AI সংযোগ"}</p>
                    {activeTask.provider && <p>AI সেবা: {activeTask.provider}</p>}
                    {activeTask.model && <p className="break-all">AI মডেল: {activeTask.model}</p>}
                    {activeTask.requestedProvider && (
                      <p>{activeTask.requestedProvider === "gemini" ? "Google Gemini" : activeTask.requestedProvider === "openai" ? "OpenAI" : activeTask.requestedProvider === "anthropic" ? "Anthropic" : activeTask.requestedProvider === "groq" ? "Groq" : "OpenRouter"} BYOK বিলিং অবস্থা: {activeTask.providerChargeStatus === "unknown" ? "নিশ্চিত নয়—আবার পাঠালে দ্বৈত চার্জ হতে পারে" : activeTask.providerChargeStatus === "submitted" ? "প্রদানকারীর কাছে পাঠানো হয়েছে" : activeTask.providerChargeStatus === "not_submitted" ? "এখনো পাঠানো হয়নি" : "প্রযোজ্য নয়"}</p>
                    )}
                  </div>
                </details>
              </div>
              {activeTask.editedResult && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">আপনার সম্পাদিত ফলাফল সংরক্ষিত।</p>}
              {isEditingResult ? (
                <textarea value={editedResult} onChange={event => setEditedResult(event.target.value)} rows={14} maxLength={250000} aria-label="সম্পাদনাযোগ্য DSAI ফলাফল" className="min-h-72 w-full resize-y rounded-2xl border border-[#dce5dd] bg-[#fbfdfb] p-4 text-base leading-8 text-[#24372d] sm:text-lg outline-none focus:border-[#27805b] focus:ring-4 focus:ring-[#27805b]/10" />
              ) : (
                <div role="region" aria-label="DSAI উত্তর" className="min-h-72 rounded-2xl border border-[#e2e9e2] bg-[#fbfdfb] p-5 text-base leading-8 text-[#24372d] sm:p-7 sm:text-lg">
                  {editedResult.trim() ? <div className="prose prose-base max-w-none break-words text-[#24372d] sm:prose-lg"><Streamdown>{editedResult}</Streamdown></div> : <p className="text-[#7b897f]">এই কাজের কোনো লেখা ফলাফল পাওয়া যায়নি।</p>}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#778278]">{editedResult.length.toLocaleString("bn-BD")} / ২,৫০,০০০ অক্ষর</span>
                <div className="flex flex-wrap gap-2">
                  {!isSpeaking ? <Button type="button" variant="outline" size="sm" onClick={speakResult} disabled={!editedResult.trim()}><Volume2 className="mr-1 h-3.5 w-3.5" /> শুনুন</Button> : <Button type="button" variant="outline" size="sm" onClick={stopSpeaking}><Square className="mr-1 h-3.5 w-3.5" /> থামুন</Button>}
                  <Button type="button" variant="outline" size="sm" onClick={() => setIsEditingResult(value => !value)} disabled={!editedResult.trim()}><WandSparkles className="mr-1 h-3.5 w-3.5" /> {isEditingResult ? "সম্পাদনা বন্ধ" : "সম্পাদনা"}</Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => void copyText(editedResult)} disabled={!editedResult.trim()}><Copy className="mr-1 h-3.5 w-3.5" /> কপি</Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => downloadText(editedResult, activeTask.id)} disabled={!editedResult.trim()}><ArrowDownToLine className="mr-1 h-3.5 w-3.5" /> ডাউনলোড</Button>
                  <Button type="button" size="sm" onClick={() => save.mutate({ taskId: activeTask.id, editedResult })} disabled={!hasUnsavedEdits || save.isPending || !editedResult.trim()} className="bg-[#176b4b] text-white hover:bg-[#10563b]"><Save className="mr-1 h-3.5 w-3.5" /> {save.isPending ? "সংরক্ষণ হচ্ছে…" : "পরিবর্তন সংরক্ষণ"}</Button>
                </div>
              </div>
              {activeTask.originalResult && editedResult !== activeTask.originalResult && <details className="rounded-xl border border-[#e5ebe5] bg-[#f8faf8] p-3"><summary className="cursor-pointer text-xs font-semibold text-[#526257]">মূল AI ফলাফল</summary><pre className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-[#405046]">{activeTask.originalResult}</pre></details>}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
              {["queued", "running", "retry_wait"].includes(activeTask.status) ? <Loader2 className="h-7 w-7 animate-spin text-[#27805b]" /> : <Activity className="h-7 w-7 text-amber-600" />}
              <p className="text-sm font-semibold text-[#2c4235]">{statusLabel[activeTask.status] ?? "অবস্থা জানা যাচ্ছে না"}</p>
              <p className="max-w-lg text-sm leading-6 text-[#718078]">{activeTask.errorMessage || "ফলাফল প্রস্তুত হলে এখানে দেখা যাবে।"}</p>
               {activeTask.requestedProvider && activeTask.providerChargeStatus === "unknown" && <p className="max-w-lg rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950">{activeTask.requestedProvider === "gemini" ? "Google Gemini" : activeTask.requestedProvider === "openai" ? "OpenAI" : activeTask.requestedProvider === "anthropic" ? "Anthropic" : activeTask.requestedProvider === "groq" ? "Groq" : "OpenRouter"} অনুরোধ গ্রহণ বা বিল করেছে কি না নিশ্চিত হওয়া যায়নি। provider-এর usage history পরীক্ষা না করে আবার চালাবেন না। পুনরায় চেষ্টা করলে নতুন provider charge হতে পারে।</p>}
              <div className="flex flex-wrap justify-center gap-2">
                {["queued", "running", "retry_wait"].includes(activeTask.status) && <Button type="button" variant="outline" size="sm" onClick={() => cancel.mutate({ taskId: activeTask.id })} disabled={cancel.isPending}>কাজ বাতিল</Button>}
                {activeTask.status === "queued" && <Button type="button" variant="outline" size="sm" onClick={() => start.mutate({ taskId: activeTask.id })} disabled={start.isPending}>আবার শুরু</Button>}
                 {activeTask.status === "failed" && <Button type="button" variant="outline" size="sm" onClick={() => retryTaskWithConsent(activeTask.id)} disabled={retry.isPending}><RotateCcw className="mr-1 h-3.5 w-3.5" /> পুনরায় চেষ্টা</Button>}
              </div>
            </div>
          )}
        </section>
      )}

      <section className="order-4 relative z-10 overflow-hidden rounded-[28px] border border-[#e7e7e7] bg-white shadow-[0_8px_30px_rgba(0,0,0,.08)] md:order-1 md:rounded-[28px] md:border-[#dfe7df] md:shadow-[0_18px_55px_rgba(22,55,38,.07)]" aria-label="নতুন কাজের নির্দেশনা">
        <form id="workdesk-compose-form" className="space-y-3 p-3 sm:p-5" onSubmit={event => {
          event.preventDefault();
          submitPrompt();
        }}>
          {SHOW_LEGACY_CHROME && (
<div className="flex items-center justify-between gap-3 px-2 pt-1">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#303030]"><Sparkles className="h-4 w-4 text-[#176b4b]" /> DSAI-কে নির্দেশনা দিন</span>
            <span className="text-[11px] text-[#8e8e93]">{prompt.length.toLocaleString("bn-BD")} / ১২,০০০</span>
          </div>
)}

          {attachment && <div className="mx-1 flex items-center justify-between gap-2 rounded-xl bg-[#f1f6f2] px-3 py-2 text-xs text-[#176b4b]" role="status">
              <span className="min-w-0 truncate">সংযুক্ত: {attachment.label} ({attachment.text.length.toLocaleString("bn-BD")} অক্ষর)</span>
              <button type="button" onClick={() => setAttachment(null)} aria-label="সংযুক্তি সরান" className="shrink-0 font-semibold underline">সরান</button>
            </div>}
            <div className="flex items-end gap-2 px-1">
            <button type="button" onClick={() => setShowFiles(value => !value)} aria-label="ফাইল / ছবি যোগ করুন" title="ফাইল / ছবি যোগ করুন" aria-expanded={showFiles} className="grid h-11 w-10 shrink-0 place-items-center rounded-full text-[#252525] transition hover:bg-[#f4f5f6]">
              <Plus size={25} />
            </button>
            <textarea
              id="workdesk-text-prompt"
              value={prompt}
              onChange={event => setPrompt(event.target.value)}
              onFocus={() => setComposerFocused(true)}
              onBlur={() => setComposerFocused(false)}
              maxLength={QUESTION_MAX_CHARS}
              rows={2}
              aria-label="আপনার কাজ লিখুন…"
              placeholder="কী জানতে বা করতে চান? বাংলায় লিখুন…"
              className="max-h-40 min-h-[54px] min-w-0 flex-1 resize-y border-0 bg-white px-1 py-3 text-base leading-6 text-[#202020] outline-none placeholder:text-[#8e8e93] focus:ring-0"
            />
            <button type="button" onClick={() => startSpeechInput(false)} aria-label="কথা থেকে লেখা" aria-pressed={isListening} title="কথা লিখে নিন" className={`grid h-11 w-9 shrink-0 place-items-center rounded-full border border-[#e1e8e1] bg-white transition ${isListening ? "border-[#9bbca7] bg-[#eaf4ee] text-[#176b4b]" : "text-[#647167] hover:bg-[#f4f7f4]"}`}>
              <Mic size={22} />
            </button>
            <button type="button" onClick={submitPrompt} disabled={!canSubmit} aria-label={isSubmitting ? "অনুরোধ পাঠানো হচ্ছে" : "পাঠান"} title="পাঠান" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#176b4b] text-white transition hover:bg-[#10563b] disabled:cursor-not-allowed disabled:opacity-40 md:hidden">
              {isSubmitting ? <Loader2 size={20} className="animate-spin" /> : <Send size={19} />}
            </button>
            {SHOW_LEGACY_CHROME && (
<button type="button" onClick={() => startSpeechInput(true)} aria-label="ভয়েসে নির্দেশনা দিন" aria-pressed={isListening} title="ভয়েসে নির্দেশনা দিন" className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#e1e8e1] bg-white transition ${isListening ? "border-[#9bbca7] bg-[#eaf4ee] text-[#176b4b]" : "text-[#647167] hover:bg-[#f4f7f4]"}`}>
              <Activity size={22} />
            </button>
)}
          </div>

          {prompt.length >= 240 && <p className="px-3 text-right text-[11px] text-[#8e8e93]">{prompt.length.toLocaleString("bn-BD")} / ৩০০</p>}
          {isListening && <div className="flex items-center justify-between rounded-xl bg-[#f1f6f2] px-3 py-2 text-xs text-[#176b4b]" role="status">
            <span className="inline-flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full bg-[#176b4b]" /> শুনছি… কথা শেষ হলে মাইক্রোফোন বন্ধ করুন।</span>
            <button type="button" onClick={stopSpeechInput} className="font-semibold underline">থামুন</button>
          </div>}

          {showFiles && <div id="workdesk-tools" className="mx-1 rounded-2xl border border-[#e5ebe5] bg-[#f8faf8] p-3 sm:p-4">
            <FileUploadPanel
              onOcrText={text => addAttachment("ছবির লেখা", text)}
              onExtractedText={text => addAttachment("নথি", "নথির লেখা:\n" + text.trim())}
              onExtractionPending={setDocumentExtractionPending}
            />
          </div>}

          {documentExtractionPending && <p role="status" className="mx-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">নথির নিরাপত্তা যাচাই ও লেখা পড়া হচ্ছে। শেষ হলে নির্দেশনায় যোগ হবে; তার আগে পাঠানো বন্ধ থাকবে।</p>}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#edf1ed] px-2 pt-3">
            {(SHOW_LEGACY_CHROME || hasPersonalConnector) && (
<details open={showAdvanced} onToggle={event => setShowAdvanced(event.currentTarget.open)} className="min-w-0 flex-1">
              <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-full px-3 text-xs font-semibold text-[#52675b] hover:bg-[#f5f7f5] [&::-webkit-details-marker]:hidden">
                <Sparkles size={15} /> আরও বিকল্প
              </summary>
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#f8faf8] p-3">
                <label className="flex items-center gap-2 text-xs text-[#5e7065]">ভাষা
                  <select value={language} onChange={event => setLanguage(event.target.value as "bn" | "en" | "auto")} className="min-h-10 rounded-lg border border-[#e1e8e1] bg-white px-3 py-2 text-sm text-[#33463b]"><option value="bn">বাংলা</option><option value="en">English</option><option value="auto">স্বয়ংক্রিয়</option></select>
                </label>
                <select aria-label="AI সেবাদাতা নির্বাচন" value={selectedProvider} onChange={event => { const next = event.target.value as "auto" | "openrouter" | "gemini" | "openai" | "anthropic" | "groq"; setSelectedProvider(next); setProviderBillingConsent(false); if (next === "gemini") setSelectedModel(""); }} className="min-h-10 max-w-full rounded-full border border-[#e1e8e1] bg-white px-3 py-2 text-xs text-[#52675b]">
                  {canUseFreeRoute ? <option value="auto">DSAI Free route</option> : <option value="auto">OpenRouter API key প্রয়োজন</option>}{personalOpenRouterReady && <option value="openrouter">আমার OpenRouter Free</option>}{personalGeminiReady && <option value="gemini">আমার Gemini BYOK</option>}{personalOpenAIReady && <option value="openai">আমার OpenAI GPT (BYOK)</option>}{personalAnthropicReady && <option value="anthropic">আমার Anthropic Claude (BYOK)</option>}{personalGroqReady && <option value="groq">আমার Groq (BYOK)</option>}
                </select>
                {(selectedProvider === "auto" || selectedProvider === "openrouter") && <label className="flex min-w-0 items-center gap-2 text-xs text-[#5e7065]">মডেল
                  <select aria-label="OpenRouter Free মডেল নির্বাচন" value={selectedModel} disabled={!canSelectFreeModel || modelCatalog.isLoading || modelCatalog.isError} onChange={event => setSelectedModel(event.target.value)} className="min-h-10 min-w-0 max-w-full rounded-lg border border-[#e1e8e1] bg-white px-3 py-2 text-xs text-[#33463b] disabled:cursor-not-allowed disabled:bg-[#f2f4f2]">
                    <option value="">স্বয়ংক্রিয় Free routing</option>
                    {(modelCatalog.data?.models ?? []).map(model => <option key={model.id} value={model.id}>{model.name} · Free</option>)}
                  </select>
                </label>}
                {selectedProvider === "auto" && !canUseFreeRoute && <p className="w-full text-xs leading-5 text-[#7b897f]" role="status">OpenRouter API key প্রয়োজন — DSAI Free route সক্রিয় নেই। নিজের OpenRouter API key সংযুক্ত করে “আমার OpenRouter Free” নির্বাচন করুন।</p>}{selectedProvider === "auto" && canUseFreeRoute && !canSelectFreeModel && <p className="w-full text-xs leading-5 text-[#7b897f]" role="status">DSAI Free route সক্রিয় আছে, তবে Free model তালিকা এখন পাওয়া যাচ্ছে না। পরে আবার চেষ্টা করুন।</p>}{selectedProvider === "openrouter" && personalOpenRouterReady && !canSelectFreeModel && <p className="w-full text-xs leading-5 text-[#7b897f]" role="status">আপনার OpenRouter key সংযুক্ত আছে, তবে Free model তালিকা এখন পাওয়া যাচ্ছে না। পরে আবার চেষ্টা করুন।</p>}
                {modelCatalog.isError && <p className="w-full text-xs leading-5 text-amber-800" role="status">Free model তালিকা পাওয়া যায়নি। পরে আবার চেষ্টা করুন; কোনো paid model দেখানো হবে না।</p>}
                {isPaidProviderSelected && <label className="flex max-w-2xl items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950"><input type="checkbox" checked={providerBillingConsent} onChange={event => setProviderBillingConsent(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-amber-700" /><span>{selectedProvider === "groq" ? "আমি নিশ্চিত করছি যে আমার বয়স কমপক্ষে ১৮ বছর। " : ""}আমি সম্মতি দিচ্ছি: এই অনুরোধটি আমার নিজের {selectedProvider === "openai" ? "OpenAI" : selectedProvider === "anthropic" ? "Anthropic Claude" : selectedProvider === "groq" ? "Groq" : "Google Gemini"} API key দিয়ে সংশ্লিষ্ট সেবাদাতার কাছে পাঠানো হবে। ব্যবহার অনুযায়ী সেবাদাতা আমার API account-এ অর্থ নিতে পারে। বিলিং সরাসরি সেবাদাতার সঙ্গে আমার দায়িত্ব; DSAI এই খরচ বহন করবে না।</span></label>}{selectedProvider === "openai" && <p className="w-full rounded-xl border border-[#dce7df] bg-white px-3 py-2 text-xs leading-5 text-[#52675b]" role="note">OpenAI API, ChatGPT অ্যাপের আলাদা developer service। ChatGPT subscription ও API billing আলাদা; API ব্যবহারের জন্য আপনার API organization-এ পৃথক credit বা billing ব্যবস্থা প্রয়োজন হতে পারে।</p>}
              </div>
            </details>
)}
            <Button type="submit" disabled={!canSubmit} aria-label={isSubmitting ? "অনুরোধ পাঠানো হচ্ছে" : "AI-তে নির্দেশনা পাঠান"} className="hidden min-h-11 rounded-full bg-[#176b4b] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#10563b] md:inline-flex">
              {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {start.isPending ? "AI-তে পাঠানো হচ্ছে…" : "পাঠানো হচ্ছে…"}</> : <><Send className="mr-2 h-4 w-4" /> পাঠান</>}
            </Button>
          </div>
        {selectedProvider === "auto" && !canUseFreeRoute && !modelCatalog.isLoading && <p className="px-3 pb-1 text-xs text-amber-800" role="status">এখন ফ্রি সেবা চালু নেই। <a href="/workspace?view=tools&tab=connectors" className="font-semibold underline">নিজের AI key যুক্ত করুন</a>।</p>}
        </form>
      </section>
      <p className="order-6 px-2 text-center text-xs leading-5 text-[#7b897f] md:order-3">
        এআই-তৈরি উত্তর ভুল হতে পারে—গুরুত্বপূর্ণ তথ্য যাচাই করে নিন। <a href="/terms" className="underline">শর্তাবলি</a>
      </p>

      {SHOW_LEGACY_CHROME && (
<div className={`fixed inset-x-0 z-50 border-t border-[#e7e7e7] bg-white/95 px-4 py-2 shadow-[0_-4px_18px_rgba(0,0,0,.06)] backdrop-blur md:hidden bottom-[calc(76px+env(safe-area-inset-bottom))]`} style={{ paddingBottom: "max(env(safe-area-inset-bottom), 8px)" }}>
        <Button type="button" onClick={submitPrompt} disabled={!canSubmit} aria-label={isSubmitting ? "অনুরোধ পাঠানো হচ্ছে" : "AI-তে নির্দেশনা পাঠান"} className="min-h-12 w-full rounded-full bg-[#176b4b] px-6 text-base font-semibold text-white shadow-sm hover:bg-[#10563b] disabled:cursor-not-allowed disabled:opacity-55">
          {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {start.isPending ? "AI-তে পাঠানো হচ্ছে…" : "পাঠানো হচ্ছে…"}</> : <><Send className="mr-2 h-4 w-4" /> পাঠান</>}
        </Button>
        <p className="mt-1 text-center text-[11px] text-[#718078]" role="status" aria-live="polite">
          {documentExtractionPending ? "নথি প্রক্রিয়া শেষ হলে পাঠাতে পারবেন।" : isPaidProviderSelected && !providerBillingConsent ? "Paid AI provider ব্যবহারের আগে বিলিং সম্মতি দিন।" : prompt.trim().length < 3 ? "কমপক্ষে ৩টি অক্ষর লিখুন।" : create.isError ? (create.error?.message || "অনুরোধ পাঠানো যায়নি। আবার চেষ্টা করুন।") : isSubmitting ? "আপনার অনুরোধ AI-তে পাঠানো হচ্ছে…" : "নির্দেশনা পাঠাতে চাপুন।"}
        </p>
      </div>
)}

      {SHOW_LEGACY_CHROME && !composerFocused && <nav className="order-7 fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#ededed] bg-white/95 px-4 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 shadow-[0_-4px_18px_rgba(0,0,0,.04)] backdrop-blur md:hidden" aria-label="Primary navigation">
        <button type="button" onClick={() => { setShowCurrentResult(false); document.getElementById("workdesk-text-prompt")?.focus(); }} className="flex min-h-12 flex-col items-center justify-center gap-1 text-[#176b4b]">
          <MessageSquare size={22} fill="currentColor" /> <span className="text-[10px] font-semibold">চ্যাট</span>
        </button>
        <a href="/ai-hub" className="flex min-h-12 flex-col items-center justify-center gap-1 text-[#8e8e93]">
          <Lightbulb size={22} /> <span className="text-[10px]">Explore</span>
        </a>
        <button type="button" onClick={() => {
            setShowFiles(true);
            requestAnimationFrame(() => {
              document.getElementById("workdesk-tools")?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
          }} aria-controls="workdesk-tools" aria-expanded={showFiles} className="flex min-h-12 flex-col items-center justify-center gap-1 text-[#8e8e93]">
          <Grid2X2 size={22} /> <span className="text-[10px]">Tools</span>
        </button>
        <button
          type="button"
          onClick={() => {
            void usage.refetch();
            setShowUsageDashboard(true);
            requestAnimationFrame(() => {
              document.getElementById("workdesk-usage")?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
          }}
          className="flex min-h-12 flex-col items-center justify-center gap-1 text-[#8e8e93]"
        >
          <Activity size={22} /> <span className="text-[10px]">ব্যবহার</span>
        </button>
        <button
          type="button"
          onClick={() => setShowFiles(true)}
          aria-controls="workdesk-tools"
          aria-expanded={showFiles}
          className="flex min-h-12 flex-col items-center justify-center gap-1 text-[#8e8e93]"
        >
          <Grid2X2 size={22} /> <span className="text-[10px]">সংযোগ</span>
        </button>
      </nav>}

      <section id="workdesk-history" className="order-5 overflow-hidden rounded-3xl border border-[#e0e8e1] bg-white md:order-5" aria-label="ইতিহাস">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf1ed] px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-[#263c30] sm:text-xl">ইতিহাস</h2>
            <p className="mt-1 text-xs text-[#778278]">কথোপকথন ও আলাদা কাজের একীভূত তালিকা</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <span className="sr-only">কাজ ও কথোপকথন খুঁজুন</span>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8b968c]" />
              <input value={conversationSearch} onChange={event => setConversationSearch(event.target.value)} placeholder="কাজ ও কথোপকথন খুঁজুন" className="h-11 w-44 rounded-full border border-[#e1e8e1] bg-[#fbfdfb] pl-9 pr-3 text-sm outline-none focus:border-[#27805b] sm:w-60" />
            </label>
            <Button type="button" size="sm" variant="outline" onClick={() => setShowArchivedConversations(value => !value)}>
              {showArchivedConversations ? "আর্কাইভ লুকান" : "আর্কাইভ দেখুন"}
            </Button>
            <select value={filter} onChange={event => setFilter(event.target.value as "all" | "active" | "completed" | "failed")} aria-label="কাজের অবস্থা দিয়ে ফিল্টার" className="h-10 rounded-full border border-[#e1e8e1] bg-white px-3 text-xs text-[#52675b]"><option value="all">সব কাজ</option><option value="active">চলমান</option><option value="completed">সম্পন্ন</option><option value="failed">ব্যর্থ</option></select>
            <Button type="button" size="sm" variant="outline" onClick={() => void tasks.refetch()} disabled={tasks.isFetching}><RefreshCw className={"mr-1 h-3.5 w-3.5 " + (tasks.isFetching ? "animate-spin" : "")} /> হালনাগাদ</Button>
          </div>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          {conversations.isLoading || tasks.isLoading ? (
            <div className="col-span-full flex items-center gap-2 py-6 text-sm text-[#778278]"><Loader2 className="h-4 w-4 animate-spin" /> ইতিহাস লোড হচ্ছে…</div>
          ) : conversations.isError || tasks.isError ? (
            <div className="col-span-full rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              ইতিহাসের সব তথ্য পাওয়া যায়নি। <Button type="button" variant="outline" size="sm" onClick={() => { void conversations.refetch(); void tasks.refetch(); }}>আবার চেষ্টা</Button>
            </div>
          ) : conversationSearch.trim().length >= 2 && conversationSearchResults.isLoading ? (
            <div className="col-span-full py-6 text-sm text-[#778278]">খোঁজা হচ্ছে…</div>
          ) : historyItems.length ? historyItems.map(item => item.kind === "conversation" ? (
            <article key={`conversation:${item.conversation.id}`} className={"rounded-2xl border p-4 " + (conversationId === item.conversation.id ? "border-[#9bbca7] bg-[#f5faf6]" : "border-[#e5ebe5] bg-white")}>
              {renamingConversationId === item.conversation.id ? (
                <div className="flex gap-2">
                  <input autoFocus value={conversationTitleDraft} onChange={event => setConversationTitleDraft(event.target.value)} maxLength={160} aria-label="কথোপকথনের নতুন নাম" className="h-10 min-w-0 flex-1 rounded-lg border border-[#dce5dd] px-3 text-sm" />
                  <Button type="button" size="sm" onClick={() => renameConversation.mutate({ conversationId: item.conversation.id, title: conversationTitleDraft })} disabled={renameConversation.isPending || !conversationTitleDraft.trim()}>সংরক্ষণ</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setRenamingConversationId(null)}>বাতিল</Button>
                </div>
              ) : (
                <button type="button" onClick={() => {
                  setConversationId(item.conversation.id);
                  setFollowLatestTask(false);
                  const latest = allTasks.find(task => task.conversationId === item.conversation.id);
                  setSelectedTaskId(latest?.id ?? null);
                  setShowCurrentResult(false);
                }} className="w-full text-left">
                  <div className="flex items-center gap-2">
                    {item.conversation.pinnedAt && <span className="rounded-full bg-[#eaf4ee] px-2 py-0.5 text-[10px] font-semibold text-[#176b4b]">পিন</span>}
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold text-[#2c4235]">{item.conversation.title}</p>
                    <span className="text-[10px] text-[#839087]">{Number(item.conversation.messageCount ?? 0).toLocaleString("bn-BD")} বার্তা</span>
                  </div>
                  {latestTaskTitleByConversation.get(item.conversation.id) && <p className="mt-2 truncate text-xs font-medium text-[#52675b]">সর্বশেষ কাজ: {latestTaskTitleByConversation.get(item.conversation.id)}</p>}
                  {item.conversation.lastMessagePreview && <p className="mt-2 line-clamp-2 break-words text-xs leading-5 text-[#718078]">{item.conversation.lastMessagePreview}</p>}
                  <p className="mt-2 text-[10px] text-[#839087]">{formatDate(item.conversation.updatedAt)}</p>
                </button>
              )}
              {renamingConversationId !== item.conversation.id && (
  <div className="mt-3 flex items-center justify-end border-t border-[#e6ebe6] pt-3">
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="আরও কাজ"
        >
          <Ellipsis className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onSelect={() =>
            pinConversation.mutate({
              conversationId: item.conversation.id,
              pinned: !item.conversation.pinnedAt,
            })
          }
        >
          {item.conversation.pinnedAt ? "পিন খুলুন" : "পিন করুন"}
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={() => {
            setRenamingConversationId(item.conversation.id);
            setConversationTitleDraft(item.conversation.title);
          }}
        >
          নাম বদল
        </DropdownMenuItem>

        <DropdownMenuItem
          onSelect={() =>
            archiveConversation.mutate({
              conversationId: item.conversation.id,
              archived: !item.conversation.archivedAt,
            })
          }
        >
          {item.conversation.archivedAt ? "আর্কাইভ থেকে ফেরান" : "আর্কাইভ"}
        </DropdownMenuItem>

        <DropdownMenuItem
          className="text-red-600"
          onSelect={() => {
            if (window.confirm("এই কথোপকথনটি তালিকা থেকে সরাতে চান?")) {
              deleteConversation.mutate({
                conversationId: item.conversation.id,
              });
            }
          }}
        >
          মুছুন
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
)}
            </article>
          ) : (
            <article key={`task:${item.task.id}`} className={"rounded-2xl border p-4 transition " + (selectedTaskId === item.task.id ? "border-[#9bbca7] bg-[#f5faf6]" : "border-[#e5ebe5] bg-white hover:border-[#c8d7ca]")}>
              <button type="button" onClick={() => { setFollowLatestTask(false); setConversationId(item.task.conversationId); setSelectedTaskId(item.task.id); setShowCurrentResult(true); }} className="w-full text-left">
                <div className="flex items-center justify-between gap-3"><span className={"rounded-full border px-2.5 py-1 text-[10px] font-medium " + (statusTone[item.task.status] ?? statusTone.cancelled)}>{statusLabel[item.task.status] ?? "অবস্থা জানা যাচ্ছে না"}</span><span className="text-xs text-[#75847a]">{formatDate(item.task.createdAt)}</span></div>
                <p className="mt-3 line-clamp-3 whitespace-pre-wrap break-words text-base leading-7 text-[#34473a]">{item.task.prompt || "নির্দেশনা"}</p>
                {item.task.editedResult && <div className="mt-3 text-xs font-medium text-emerald-700"><Check size={13} className="mr-1 inline" />সম্পাদনা সংরক্ষিত</div>}
              </button>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-[#e6e9e2] pt-3">
                {item.task.result && <Button variant="outline" size="sm" onClick={() => { setSelectedTaskId(item.task.id); void copyText(item.task.result!); }}><Copy className="mr-1 h-3 w-3" /> কপি</Button>}
                {item.task.status === "queued" && <Button variant="outline" size="sm" onClick={() => { setSelectedTaskId(item.task.id); start.mutate({ taskId: item.task.id }); }} disabled={start.isPending}><Send className="mr-1 h-3 w-3" /> শুরু করুন</Button>}
                {["queued", "running", "retry_wait"].includes(item.task.status) && <Button variant="outline" size="sm" onClick={() => cancel.mutate({ taskId: item.task.id })} disabled={cancel.isPending}><XCircle className="mr-1 h-3 w-3" /> বাতিল</Button>}
                {item.task.status === "failed" && <Button variant="outline" size="sm" onClick={() => retryTaskWithConsent(item.task.id)} disabled={retry.isPending}><RotateCcw className="mr-1 h-3 w-3" /> পুনরায় চেষ্টা</Button>}
              </div>
            </article>
          )) : (
            <div className="col-span-full py-8 text-center text-sm text-[#7b877d]">{conversationSearch.trim().length >= 2 ? "কোনো ইতিহাস পাওয়া যায়নি।" : "এখনো কোনো কাজ বা কথোপকথন সংরক্ষিত নেই। নতুন কাজ শুরু করুন।"}</div>
          )}
        </div>

      </section>
    </section>
  );
}
