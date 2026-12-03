import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { createRequestId } from "@/lib/requestId";
import { buildWorkspaceUrl, parseWorkspaceView, type WorkspaceView } from "@/lib/workspaceView";
import { Loader2, MessageSquare, Clock3, FileText, Compass, ImagePlus, CreditCard, BookOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import WorkDeskTextPanel from "@/components/WorkDeskTextPanel";
import WorkDeskMarketplace from "@/components/WorkDeskMarketplace";
import ContractAcknowledgmentPanel from "@/components/ContractAcknowledgmentPanel";
import { buildGovernmentServiceGuidance, type GovernmentService } from "@/data/governmentServices";

export default function Workspace() {
  const { user, loading } = useAuth();
  const [skillPrompt, setSkillPrompt] = useState<{ id: string; prompt: string } | null>(null);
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

  return <main className="min-h-screen bg-[#f7f8f6] text-[#1d3028]">
    <header className="sticky top-0 z-40 hidden border-b border-[#e2e8e2] bg-white/95 backdrop-blur md:block">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/workspace" className="inline-flex items-center gap-2 font-semibold tracking-tight">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#176b4b] text-sm font-bold text-white">D</span>
          <span>DSAI <span className="font-normal text-[#728078]">/ Work Desk</span></span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex lg:hidden" aria-label="প্রধান সেবা">
          <Link href="/ai-hub" className="rounded-full px-3 py-2 text-xs font-semibold text-[#52675a] hover:bg-[#f1f5f1] hover:text-[#176b4b]">AI Hub</Link>
          <Link href="/creative-studio" className="hidden rounded-full px-3 py-2 text-xs font-semibold text-[#52675a] hover:bg-[#f1f5f1] hover:text-[#176b4b] sm:inline-flex">Creative Studio</Link>
          <Link href="/plans" className="rounded-full px-3 py-2 text-xs font-semibold text-[#52675a] hover:bg-[#f1f5f1] hover:text-[#176b4b]">ব্যবহারসীমা</Link>
        </nav>
      </div>
    </header>

    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 sm:px-6 lg:grid-cols-[224px_minmax(0,1fr)] lg:py-7">
      <aside className="sticky top-20 hidden h-[calc(100dvh-6rem)] flex-col rounded-3xl border border-[#e1e8e1] bg-white p-3 shadow-[0_8px_28px_rgba(22,55,38,.035)] lg:flex" aria-label="Work Desk navigation">
        <div className="px-3 pb-3 pt-2">
          <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#849187]">আপনার কর্মক্ষেত্র</p>
          <p className="mt-1 text-sm font-semibold text-[#263c30]">এক জায়গায় সব কাজ</p>
        </div>
        <nav className="space-y-1" aria-label="কাজের নেভিগেশন">
          <a href="#workdesk-title" className="flex min-h-11 items-center gap-3 rounded-xl bg-[#eaf4ee] px-3 text-sm font-semibold text-[#176b4b]" aria-current="page">
            <MessageSquare className="h-4 w-4" aria-hidden="true" /> নতুন কাজ
          </a>
          <a href="#workdesk-history" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-[#52675b] transition hover:bg-[#f5f8f5] hover:text-[#176b4b]">
            <Clock3 className="h-4 w-4" aria-hidden="true" /> সাম্প্রতিক কাজ
          </a>
          <Link href="/documents" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-[#52675b] transition hover:bg-[#f5f8f5] hover:text-[#176b4b]">
            <FileText className="h-4 w-4" aria-hidden="true" /> নথি
          </Link>
          <Link href="/ai-hub" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-[#52675b] transition hover:bg-[#f5f8f5] hover:text-[#176b4b]">
            <Compass className="h-4 w-4" aria-hidden="true" /> AI সেবা খুঁজুন
          </Link>
          <Link href="/creative-studio" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-[#52675b] transition hover:bg-[#f5f8f5] hover:text-[#176b4b]">
            <ImagePlus className="h-4 w-4" aria-hidden="true" /> ছবি ও সৃজনশীল কাজ
          </Link>
          <Link href="/plans" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-[#52675b] transition hover:bg-[#f5f8f5] hover:text-[#176b4b]">
            <CreditCard className="h-4 w-4" aria-hidden="true" /> ব্যবহার ও পরিকল্পনা
          </Link>
        </nav>
        <div className="mt-auto rounded-2xl bg-[#f5f8f5] p-3">
          <BookOpen className="h-4 w-4 text-[#176b4b]" aria-hidden="true" />
          <p className="mt-2 text-xs font-semibold text-[#344b3c]">সহায়তা ও নির্দেশিকা</p>
          <p className="mt-1 text-xs leading-5 text-[#718078]">কোনো সেবা কীভাবে ব্যবহার করবেন তা জানুন।</p>
          <Link href="/learn" className="mt-2 inline-flex min-h-9 items-center text-xs font-semibold text-[#176b4b] hover:underline">ব্যবহার নির্দেশিকা দেখুন</Link>
        </div>
      </aside>

      <div className="min-w-0 space-y-6">
        {view === "chat" ? (
        <WorkDeskTextPanel skillPrompt={skillPrompt} initialShowFiles={window.location.pathname === "/documents" || new URLSearchParams(window.location.search).get("panel") === "files"} onOpenTools={() => setView("tools")} />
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
    </div>
  </main>;
}
