import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { createRequestId } from "@/lib/requestId";
import { buildWorkspaceUrl, parseWorkspaceView, type WorkspaceView } from "@/lib/workspaceView";
import { Loader2, MessageSquare, Clock3, FileText, Compass, ImagePlus, CreditCard, BookOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import WorkDeskTextPanel from "@/components/WorkDeskTextPanel";
import WorkDeskMarketplace from "@/components/WorkDeskMarketplace";
import WorkDeskTopBar, { type TopBarItem } from "@/components/WorkDeskTopBar";
import ContractAcknowledgmentPanel from "@/components/ContractAcknowledgmentPanel";
import { buildGovernmentServiceGuidance, type GovernmentService } from "@/data/governmentServices";

const topBarItems: TopBarItem[] = [
  { id: "history", label: "ইতিহাস", href: "#workdesk-history", icon: Clock3 },
  { id: "documents", label: "নথি", href: "/documents", icon: FileText },
  { id: "ai-hub", label: "AI Hub", href: "/ai-hub", icon: Compass },
  { id: "lead", label: "লিড", href: "/lead-composer", icon: MessageSquare },
  { id: "creative", label: "সৃজনশীল", href: "/creative-studio", icon: ImagePlus },
  { id: "plans", label: "প্ল্যান", href: "/plans", icon: CreditCard },
  { id: "learn", label: "সহায়তা", href: "/learn", icon: BookOpen },
];

export default function Workspace() {
  const { user, loading } = useAuth();
  const [skillPrompt, setSkillPrompt] = useState<{ id: string; prompt: string } | null>(null);
  const [newChatRequestId, setNewChatRequestId] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Chat is the default view; services, tools and connections open on request (menu or ?view=tools).
  const [view, setViewState] = useState<WorkspaceView>(() => parseWorkspaceView(window.location.search));
  // The view lives in the URL, so refresh, Back and shared links show the same page.
  const setView = (next: WorkspaceView) => {
    if (next === view) return;
    setViewState(next);
    window.history.pushState(null, "", buildWorkspaceUrl(window.location.href, next));
  };
  useEffect(() => {
    const onPopState = () => setViewState(parseWorkspaceView(window.location.search));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const saveGovernmentService = trpc.access.create.useMutation({
    onSuccess: () => toast.success("সরকারি সেবাটি কাজের তালিকায় সংরক্ষিত হয়েছে।"),
    onError: () => toast.error("সেবাটি সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"),
  });

  if (loading) return <main className="grid min-h-screen place-items-center bg-[#f7f8f6] text-[#1d3028]" role="status">
    <span className="inline-flex items-center gap-3 text-sm"><Loader2 className="h-5 w-5 animate-spin" /> Work Desk প্রস্তুত হচ্ছে…</span>
  </main>;
  if (!user || user.loginMethod === "supabase-anonymous") return null;

  const useSkill = (prompt: string) => {
    setSkillPrompt({ id: createRequestId(), prompt });
    setView("chat");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const useGovernmentService = (service: GovernmentService) => useSkill([
    buildGovernmentServiceGuidance(service),
    "আমার দেওয়া তথ্য ও নথির ভিত্তিতে এই সেবার প্রস্তুতি, প্রয়োজনীয় কাগজপত্র এবং পরবর্তী ধাপ সাজিয়ে দিন।",
    "কোনো সরকারি ফর্ম জমা, OTP, payment, tender bid বা approval সম্পন্ন হয়েছে বলে দাবি করবেন না।",
  ].join("\n\n"));

  const startNewTask = () => {
    setView("chat");
    setSkillPrompt(null);
    setHistoryOpen(false);
    setNewChatRequestId(id => id + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return <main className="min-h-screen bg-[#f7f8f6] text-[#1d3028]">
    <WorkDeskTopBar label="Work Desk navigation" items={topBarItems} onNewTask={startNewTask} onOpenHistory={() => { setView("chat"); setHistoryOpen(true); }} />
    <div className="mx-auto min-w-0 max-w-4xl space-y-6 px-4 py-4 sm:px-6 lg:py-7">
        {view === "chat" ? (
        <WorkDeskTextPanel skillPrompt={skillPrompt} historyOpen={historyOpen} onHistoryOpenChange={setHistoryOpen} newChatRequestId={newChatRequestId} onNewChatRequestHandled={setNewChatRequestId} initialShowFiles={window.location.pathname === "/documents" || new URLSearchParams(window.location.search).get("panel") === "files"} onOpenTools={() => setView("tools")} />
        ) : (<>
        <button type="button" onClick={() => setView("chat")} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#dce6dd] bg-white px-4 text-sm font-semibold text-[#315342]">← চ্যাটে ফিরুন</button>
        <section id="workdesk-tools" aria-label="কাজের সেবা ও টুল" className="scroll-mt-20 border-t border-[#e0e7e0] pt-5">
          <WorkDeskMarketplace
            isAdmin={user.role === "admin"}
            onUseSkill={useSkill}
            onUseGovernmentService={useGovernmentService}
            onSaveGovernmentService={(service: GovernmentService) => saveGovernmentService.mutate({
              title: service.title,
              workflow: service.workflow,
              language: "bn",
              riskLevel: "medium",
              notes: [
                "সরকারি পোর্টাল: " + service.officialUrl,
                "দপ্তর: " + service.agency,
                "প্রয়োজনীয় প্রস্তুতি:",
                ...service.preparation.map((item, index) => (index + 1) + ". " + item),
                "গুরুত্বপূর্ণ সীমা: " + service.boundary,
              ].join("\n"),
            })}
          />
        </section>
        <details className="rounded-2xl border border-[#e1e8e1] bg-white px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-[#42594b]">নথি গ্রহণের প্রমাণ</summary>
          <div className="pt-4"><ContractAcknowledgmentPanel /></div>
        </details>
        </>)}
      </div>
  </main>;
}
