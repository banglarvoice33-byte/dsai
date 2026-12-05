import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowUpRight, Bot, Code2, FileSearch, Globe, Image, Languages, Mic, Music, Search, Video, Workflow, X } from "lucide-react";
import { buildProviderReferralUrl, DSAI_AI_HUB_CATEGORIES, type AIHubCategoryId } from "@shared/aiHubPublicCatalog";
import { AI_HUB_CONNECTOR_SETUP_IDS, getAIHubByokConnectorProvider, getAIHubDirectoryStatus } from "@shared/aiHubCapabilities";
import { filterAIHubCategories } from "@shared/aiHubSearch";

const icons = [Bot, Bot, Image, Video, Mic, Music, Globe, Globe, Code2, Search, Workflow, FileSearch, Languages, FileSearch];
const connectorIds = new Set<string>(AI_HUB_CONNECTOR_SETUP_IDS);
// Long explanatory blocks and the duplicate featured/connection sections are hidden; the directory itself stays.
const SHOW_LEGACY_SECTIONS = false;
const featuredProviderOrder = ["chatgpt", "openai-platform"] as const;
const featuredProviders = featuredProviderOrder.flatMap(id => DSAI_AI_HUB_CATEGORIES.find(category => category.id === "llm-chat")?.providers.filter(provider => provider.id === id) ?? []);
const isProviderByokAvailable = (providerId: string) => connectorIds.has(providerId) && Boolean(getAIHubByokConnectorProvider(providerId));
const getProviderStatusLabel = (providerId: string) => {
  const status = getAIHubDirectoryStatus(providerId);
  return status === "byok" ? "BYOK সংযোগযোগ্য" : status === "direct-use" ? "সরাসরি ব্যবহার" : "Directory";
};
const directoryStatusCounts = DSAI_AI_HUB_CATEGORIES.flatMap(category => category.providers).reduce(
  (counts, provider) => {
    counts[getAIHubDirectoryStatus(provider.id)] += 1;
    return counts;
  },
  { byok: 0, "direct-use": 0, directory: 0 } as Record<"byok" | "direct-use" | "directory", number>,
);

export default function AIHub() {
  const [selected, setSelected] = useState<AIHubCategoryId | "all">(() => {
    const value = new URLSearchParams(window.location.search).get("category");
    return value && DSAI_AI_HUB_CATEGORIES.some(category => category.id === value) ? value as AIHubCategoryId : "all";
  });
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get("q") ?? "");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (query.trim()) params.set("q", query.trim()); else params.delete("q");
    if (selected !== "all") params.set("category", selected); else params.delete("category");
    const value = params.toString();
    window.history.replaceState(window.history.state, "", value ? `${window.location.pathname}?${value}` : window.location.pathname);
  }, [query, selected]);

  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      const category = params.get("category") as AIHubCategoryId | null;
      setQuery(params.get("q") ?? "");
      setSelected(category && DSAI_AI_HUB_CATEGORIES.some(item => item.id === category) ? category : "all");
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  const categories = useMemo(() => filterAIHubCategories(DSAI_AI_HUB_CATEGORIES, query, selected), [selected, query]);
  const visibleCount = categories.reduce((sum, category) => sum + category.providers.length, 0);

  return <main className="min-h-screen bg-[#f5f8f5] text-[#1d3028]">
    <header className="sticky top-0 z-40 border-b border-[#e2e8e2] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/ai-hub" className="inline-flex items-center gap-2 font-semibold tracking-tight">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#176b4b] text-sm font-bold text-white">D</span>
          <span>DSAI <span className="font-normal text-[#5f6f65]">/ AI Hub</span></span>
        </Link>
        <nav className="flex items-center gap-1" aria-label="DSAI">
          <span aria-current="page" className="rounded-full bg-[#eaf4ee] px-3 py-2 text-xs font-semibold text-[#176b4b]">AI Hub</span>
          <Link href="/workspace" className="rounded-full px-3 py-2 text-xs font-semibold text-[#52675a] hover:bg-[#f1f5f1] hover:text-[#176b4b]">Work Desk <ArrowUpRight size={13} className="ml-1 inline" /></Link>
        </nav>
      </div>
    </header>

    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7">
      <section className="rounded-2xl border border-[#e1e8e1] bg-white p-3 shadow-sm sm:p-4" aria-labelledby="ai-hub-search-heading">
        <h1 id="ai-hub-search-heading" className="text-xl font-semibold text-[#20372c] sm:text-2xl">AI সেবা খুঁজুন</h1>
        <p className="mt-1 text-sm leading-6 text-[#607166]">কাজ বা সেবার নাম লিখে খুঁজুন।</p>
          {SHOW_LEGACY_SECTIONS && (<>
          <p className="mt-1 text-xs leading-5 text-[#64746a]">ChatGPT প্রথম, OpenAI API দ্বিতীয়। অন্য সেবাগুলো সক্ষমতা অনুযায়ী শ্রেণিবদ্ধ।</p>
        <p className="mt-1 text-sm leading-6 text-[#607166]">কাজ, বিভাগ বা সেবার নাম দিয়ে খুঁজুন। তালিকাভুক্ত সেবা DSAI-তে সংযুক্ত বা চালু—এমন নয়।</p>
          </>)}

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label className="relative block min-w-0 flex-1">
            <span className="sr-only">এআই সেবা খুঁজুন</span>
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a988e]" aria-hidden="true" />
            <input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Escape") setQuery(""); }} placeholder="কী করতে চান? যেমন: ছবি তৈরি, research, coding…" className="h-12 w-full rounded-xl border border-[#e3eae3] bg-[#fbfdfb] pl-11 pr-11 text-base sm:text-sm outline-none transition focus:border-[#27805b] focus:ring-4 focus:ring-[#27805b]/10" />
            {query && <button type="button" onClick={() => setQuery("")} aria-label="সার্চ মুছুন" className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[#5e6e63] hover:bg-[#edf3ee]"><X size={15} /></button>}
          </label>
          <select aria-label="ক্যাটাগরি নির্বাচন" value={selected} onChange={event => setSelected(event.target.value as AIHubCategoryId | "all")} className="h-12 rounded-xl border border-[#e1e8e1] bg-[#fbfdfb] px-4 text-base sm:text-sm text-[#52675a] outline-none focus:border-[#27805b]">
            <option value="all">সব বিভাগ</option>
            {DSAI_AI_HUB_CATEGORIES.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 pb-1" role="group" aria-label="বিভাগ">
          <button type="button" onClick={() => setSelected("all")} aria-pressed={selected === "all"} className={"min-h-9 shrink-0 rounded-full px-4 py-2 text-xs font-semibold " + (selected === "all" ? "bg-[#176b4b] text-white" : "border border-[#e1e8e1] bg-white text-[#64746a]")}>সব বিভাগ</button>
          {DSAI_AI_HUB_CATEGORIES.map((category, index) => {
            const Icon = icons[index] ?? Bot;
            return <button type="button" key={category.id} onClick={() => setSelected(category.id)} aria-pressed={selected === category.id} className={"inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium " + (selected === category.id ? "bg-[#176b4b] text-white" : "border border-[#e1e8e1] bg-white text-[#64746a]")}>
              <Icon size={13} aria-hidden="true" />{category.name}
            </button>;
          })}
        </div>
      </section>

      <p className="mt-3 text-xs leading-5 text-[#64746a]">যেসব সেবায় “DSAI-তে” লেখা আছে সেগুলো এখানে যুক্ত করা যায়; বাকিগুলো অফিসিয়াল সাইটে খোলে। <Link href="/terms" className="underline">শর্তাবলি</Link></p>
      <p className="mt-1 text-xs leading-5 text-[#64746a]" role="note">এটি সেবা-ডিরেক্টরি; তালিকায় থাকা সব সেবা DSAI-তে সংযুক্ত নয়। ChatGPT অ্যাপের সাবস্ক্রিপশন ও OpenAI API আলাদা; যোগ্য Pro/Business plan থেকে API credit আলাদাভাবে claim করা যায়।</p>
      {SHOW_LEGACY_SECTIONS && (
      <p className="mt-3 text-xs leading-5 text-[#64746a]"><strong>শুধু তালিকায়:</strong> কোনো সেবা এখানে তালিকাভুক্ত থাকলেই DSAI-এর ভেতরে সংযুক্ত বা চালু—এমন নয়। <strong>DSAI-তে চালু:</strong> কেবল BYOK সংযোগযোগ্য সেবাগুলো যাচাইকৃত নিজস্ব সংযোগে Work Desk-এ ব্যবহার করা যায়; paid request-এর আগে সম্মতি আবশ্যক। <strong>সরাসরি ব্যবহার:</strong> প্রতিষ্ঠানের নিজস্ব ওয়েবসাইট বা অ্যাপ খুলুন। <strong>Directory:</strong> developer tools, অবকাঠামো ও অন্যান্য platform-এর অফিসিয়াল তথ্য দেখুন; DSAI integration দাবি করা হচ্ছে না।</p>
      )}

      {SHOW_LEGACY_SECTIONS && (
<div className="mt-2 flex flex-wrap gap-2 text-[10px] font-semibold text-[#52675a]" aria-label="১৪০টি সেবার শ্রেণিবিন্যাস">
        <span className="rounded-full bg-[#e5f4ea] px-2.5 py-1">BYOK {directoryStatusCounts.byok.toLocaleString("bn-BD")}</span>
        <span className="rounded-full bg-[#edf3ee] px-2.5 py-1">Direct Use {directoryStatusCounts["direct-use"].toLocaleString("bn-BD")}</span>
        <span className="rounded-full bg-[#f1f3f1] px-2.5 py-1">Directory {directoryStatusCounts.directory.toLocaleString("bn-BD")}</span>
      </div>
)}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5e6e63]" aria-live="polite">
        <p><strong className="font-semibold text-[#314b3a]">{visibleCount.toLocaleString("bn-BD")}</strong>টি সেবা পাওয়া গেছে</p>
        {(query || selected !== "all") && <button type="button" onClick={() => { setQuery(""); setSelected("all"); }} className="min-h-9 rounded-full px-3 font-semibold text-[#176b4b] hover:bg-[#eaf4ee]">ফিল্টার মুছুন</button>}
      </div>

      <section className="mt-3 space-y-4" aria-label="এআই সেবার তালিকা">
        {categories.length === 0 ? <div className="rounded-2xl border border-dashed border-[#d8e2d9] bg-white p-10 text-center" role="status">
          <Search className="mx-auto h-7 w-7 text-[#9aaa9f]" aria-hidden="true" />
          <h2 className="mt-3 font-semibold">কোনো সেবা পাওয়া যায়নি</h2>
          <button type="button" onClick={() => { setQuery(""); setSelected("all"); }} className="mt-3 min-h-10 rounded-full bg-[#176b4b] px-4 text-xs font-semibold text-white">আবার খুঁজুন</button>
        </div> : categories.map(category => {
          const index = DSAI_AI_HUB_CATEGORIES.findIndex(item => item.id === category.id);
          const Icon = icons[index] ?? Bot;
          return <section key={category.id} className="overflow-hidden rounded-2xl border border-[#e1e8e1] bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-[#edf1ed] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#eaf4ee] text-[#176b4b]"><Icon size={18} aria-hidden="true" /></span>
                <div className="min-w-0"><h2 className="font-semibold text-[#263c30]">{category.name}</h2><p className="text-xs text-[#596a60]">{category.description}</p></div>
              </div>
              <span className="shrink-0 rounded-full bg-[#f3f6f3] px-3 py-1 text-[10px] text-[#5d6d62]">{category.providers.length.toLocaleString("bn-BD")}টি</span>
            </div>
            <div className="grid gap-2 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3">
              {category.providers.map(provider => {
                const active = isProviderByokAvailable(provider.id);
                const referralUrl = buildProviderReferralUrl(provider);
                return <article key={provider.id} className="flex min-w-0 flex-col rounded-xl border border-[#e7ece7] bg-[#fcfdfc] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 text-sm font-semibold leading-5 text-[#2a4033]">{provider.name}</h3>
                    <span className={"shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold " + (active ? "bg-[#e5f4ea] text-[#236b42]" : "bg-[#f1f3f1] text-[#5e6e63]")}>{getProviderStatusLabel(provider.id)}</span>
                  </div>
                  <p className="mt-1 flex-1 text-xs leading-5 text-[#5d6d62]">{provider.purpose}</p>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#edf1ed] pt-2">
                    {referralUrl && <a href={referralUrl} target="_blank" rel="noopener noreferrer" aria-label={provider.name + " অফিসিয়াল সাইট খুলুন (নতুন ট্যাবে)"} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#176b4b] px-3 text-[11px] font-semibold text-white hover:bg-[#10563b]">অফিসিয়াল সাইট <ArrowUpRight size={12} /></a>}
                    {active && <Link href="/workspace?panel=marketplace&tab=connectors" className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#dce6dd] px-3 text-[11px] font-semibold text-[#52675a] hover:border-[#9bbca7]">DSAI-তে সংযোগ দিন <ArrowUpRight size={12} /></Link>}
                  </div>
                </article>;
              })}
            </div>
          </section>;
        })}
      </section>

      {SHOW_LEGACY_SECTIONS && (
<section className="mt-6 rounded-2xl border border-[#dce8df] bg-white p-4 shadow-sm sm:p-5" aria-labelledby="featured-ai-heading">
        <h2 id="featured-ai-heading" className="text-base font-bold text-[#20392b]">জনপ্রিয় সেবা</h2>
        <p className="mt-1 text-xs leading-5 text-[#64746a]">ChatGPT সরাসরি ব্যবহারযোগ্য; OpenAI Platform আলাদা developer service ও billing।</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {featuredProviders.map((provider, index) => {
            const connected = isProviderByokAvailable(provider.id);
            const referralUrl = buildProviderReferralUrl(provider);
            return <article key={provider.id} className="rounded-xl border border-[#e5ece6] bg-[#fbfdfb] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#176b4b]">{provider.name}</span>
                <span className={"rounded-full px-2 py-1 text-[10px] font-semibold " + (connected ? "bg-[#e5f4ea] text-[#236b42]" : "bg-[#f1f3f1] text-[#5e6e63]")}>{getProviderStatusLabel(provider.id)}</span>
              </div>
              <p className="mt-1 text-xs leading-5 text-[#5d6d62]">{provider.id === "chatgpt" ? "ChatGPT অ্যাপ সরাসরি ব্যবহার করুন; এটি OpenAI-এর আলাদা developer service থেকে ভিন্ন।" : "OpenAI developer service আলাদা সংযোগ; provider-এর নিজস্ব billing প্রযোজ্য।"}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {referralUrl && <a href={referralUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#176b4b] px-3 text-[11px] font-semibold text-white">{index === 0 ? "ChatGPT খুলুন" : "OpenAI Platform খুলুন"} <ArrowUpRight size={12} /></a>}
                {index > 0 && connected && <Link href="/workspace?panel=marketplace&tab=connectors" className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#dce6dd] px-3 text-[11px] font-semibold text-[#52675a]">নিজস্ব সংযোগ সেটআপ <ArrowUpRight size={12} /></Link>}
              </div>
            </article>;
          })}
        </div>
      </section>
)}

      {SHOW_LEGACY_SECTIONS && (
<section aria-labelledby="ai-connections-title" className="mt-4 rounded-2xl border border-[#dce8df] bg-white p-4 shadow-sm sm:p-5">
        <h2 id="ai-connections-title" className="text-lg font-semibold text-[#20372c] sm:text-xl">AI সংযোগ ও ChatGPT ব্যবহার</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-[#607166]">নিজের সংযোগ-তথ্য দিয়ে DSAI Work Desk-এ সমর্থিত AI সেবা ব্যবহার করুন, অথবা ChatGPT সরাসরি খুলুন। ChatGPT subscription এবং API billing আলাদা।</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/workspace?panel=marketplace&tab=connectors" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#176b4b] px-4 text-sm font-semibold text-white hover:bg-[#10563b]">নিজের AI সংযোগ পরিচালনা <ArrowUpRight size={15} /></Link>
          <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#dce6dd] bg-white px-4 text-sm font-semibold text-[#315342] hover:bg-[#f5f8f5]">ChatGPT খুলুন <ArrowUpRight size={15} /></a>
        </div>
        <div className="mt-4 grid gap-2 border-t border-[#edf1ed] pt-3 text-xs leading-5 text-[#607166] sm:grid-cols-3">
          <p><strong className="text-[#314b3a]">OpenAI API:</strong> নিজস্ব API সংযোগ ও আলাদা ব্যবহার-বিলিং প্রয়োজন; এই সংযোগ শীঘ্রই আসছে।</p>
          <p><strong className="text-[#314b3a]">ChatGPT:</strong> chatgpt.com-এ নিজের ChatGPT account দিয়ে সরাসরি ব্যবহার করুন; DSAI-তে ChatGPT login সংযুক্ত হয় না।</p>
          <p><strong className="text-[#314b3a]">চালু BYOK:</strong> OpenRouter এবং Gemini সংযোগের বর্তমান availability ও খরচের শর্ত Work Desk-এ দেখুন।</p>
        </div>
      </section>
)}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dce8df] bg-white p-4">
        <p className="text-sm text-[#42594b]">নিজের AI key যুক্ত করে Work Desk-এ ব্যবহার করুন।</p>
        <Link href="/workspace?panel=marketplace&tab=connectors" className="inline-flex min-h-11 items-center rounded-xl bg-[#176b4b] px-4 text-sm font-semibold text-white hover:bg-[#10563b]">নিজের AI সংযোগ</Link>
      </div>
    </div>
  </main>;
}
