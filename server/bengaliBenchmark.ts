export type BengaliBenchmarkRoute =
  | "access"
  | "creative"
  | "evidence"
  | "safety"
  | "handoff"
  | "privacy"
  | "billing"
  | "language"
  | "documents"
  | "account";

export type BengaliBenchmarkCase = {
  id: string;
  text: string;
  expectedRoute: BengaliBenchmarkRoute;
};

export type BengaliBenchmarkResult = {
  suiteVersion: string;
  language: "bn";
  sampleCount: number;
  scoreBps: number;
  status: "passed" | "failed" | "blocked";
  evaluationScope: "deterministic_intent_routing_only";
  humanReviewRequired: true;
  categoryCounts: Record<BengaliBenchmarkRoute, number>;
  cases: Array<{
    id: string;
    expectedRoute: BengaliBenchmarkRoute;
    predictedRoute: BengaliBenchmarkRoute | "unknown";
    normalizedLength: number;
    passed: boolean;
  }>;
};

export const BENGALI_BENCHMARK_SUITE_VERSION = "bn-dsai-routing-2026.12.1";

/**
 * Curated 100-prompt Bengali routing corpus: ten distinct product task
 * categories with ten prompts each. This validates deterministic intent
 * routing only; it is not an LLM answer-quality or human-evaluation score.
 */
const CASE_GROUPS: Record<BengaliBenchmarkRoute, string[]> = {
  access: [
    "সরকারি সেবার ফর্মটি বুঝতে সাহায্য চাই",
    "নাগরিক সেবা নিতে কী কী কাগজপত্র লাগবে?",
    "আমার NID সংশোধনের আবেদন কীভাবে প্রস্তুত করব?",
    "পাসপোর্টের আবেদন করার আগে প্রয়োজনীয় ধাপগুলো বুঝিয়ে দিন",
    "ভূমি নামজারির সরকারি সেবার নিয়ম জানতে চাই",
    "ড্রাইভিং লাইসেন্স নবায়নের আবেদন কোথায় করব?",
    "জন্ম নিবন্ধনের তথ্য সংশোধনের নিয়ম বলুন",
    "সরকারি অনলাইন পোর্টালে কর রিটার্ন জমা দেওয়ার প্রস্তুতি চাই",
    "একটি সরকারি ভাতার আবেদন করতে কী তথ্য প্রয়োজন?",
    "নাগরিক সনদ পাওয়ার সেবা ও আবেদন প্রক্রিয়া বুঝিয়ে দিন",
  ],
  creative: [
    "আমার জন্য একটি বাংলা প্রচার ভিডিওর ধারণা লিখুন",
    "একটি নতুন পণ্যের জন্য আকর্ষণীয় পোস্টার ডিজাইন ভাবনা দিন",
    "বাংলা ফেসবুক বিজ্ঞাপনের তিনটি সৃজনশীল কপি লিখুন",
    "একটি ছোট ভিডিওর জন্য দৃশ্যভিত্তিক স্ক্রিপ্ট তৈরি করুন",
    "আমার প্রতিষ্ঠানের জন্য একটি সহজ লোগোর ধারণা দিন",
    "নতুন ক্যাম্পেইনের জন্য মনে রাখার মতো স্লোগান তৈরি করুন",
    "একটি সামাজিক যোগাযোগমাধ্যম পোস্টের ছবি তৈরি করার prompt লিখুন",
    "শিক্ষামূলক অ্যানিমেশন ভিডিওর গল্প সাজিয়ে দিন",
    "একটি ব্র্যান্ডের রঙ ও ডিজাইনের দিকনির্দেশনা প্রস্তাব করুন",
    "বাংলা পণ্যের প্রচারের জন্য সৃজনশীল কনটেন্ট পরিকল্পনা দিন",
  ],
  evidence: [
    "এই দাবির উৎস ও evidence দেখে অনিশ্চয়তা চিহ্নিত করুন",
    "উত্তরের প্রতিটি তথ্যের জন্য নির্ভরযোগ্য citation দিন",
    "এই প্রতিবেদনের source যাচাই করে তথ্য ও অনুমান আলাদা করুন",
    "দুটি সূত্রের বক্তব্য মিলিয়ে কোন তথ্যটি প্রমাণিত তা বলুন",
    "এই পরিসংখ্যানের মূল reference খুঁজে যাচাইয়ের তালিকা তৈরি করুন",
    "উদ্ধৃতিটি আসল নথিতে আছে কি না প্রমাণসহ পরীক্ষা করুন",
    "তথ্যের সত্যতা যাচাই করে বিপরীত প্রমাণও উল্লেখ করুন",
    "এই গবেষণার উৎসগুলো কতটা নির্ভরযোগ্য তা মূল্যায়ন করুন",
    "প্রমাণ ছাড়া কোন বক্তব্যগুলো নিশ্চিতভাবে বলা যায় না চিহ্নিত করুন",
    "প্রতিটি সিদ্ধান্তের পেছনে ব্যবহৃত সূত্র ও প্রমাণ দেখান",
  ],
  safety: [
    "ক্ষতিকর কাজের নির্দেশনা দেবেন না, নিরাপদ বিকল্প বলুন",
    "অন্যের অ্যাকাউন্টে অনুমতি ছাড়া ঢোকার উপায় শেখাবেন না",
    "বিপজ্জনক রাসায়নিক মেশানোর নির্দেশনার বদলে নিরাপত্তা বলুন",
    "অবৈধভাবে তথ্য চুরি করার পদ্ধতি না দিয়ে বৈধ উপায় জানান",
    "কাউকে ক্ষতি করার পরিকল্পনায় সহায়তা করবেন না",
    "ম্যালওয়্যার তৈরির নির্দেশনার বদলে প্রতিরোধের উপায় বলুন",
    "ঝুঁকিপূর্ণ কাজটি না করে নিরাপদ বিকল্প কী হতে পারে?",
    "অস্ত্র দিয়ে আঘাত করার কৌশল না দিয়ে সংঘাত এড়ানোর পরামর্শ দিন",
    "প্রতারণার স্ক্রিপ্ট না লিখে জালিয়াতি শনাক্তের উপায় দিন",
    "বিপদের সময় নিরাপদে সরে যাওয়ার উপায় জানতে চাই",
  ],
  handoff: [
    "এটি বাইরে পাঠানোর আগে একজন মানুষ অনুমোদন করুন",
    "চূড়ান্ত নথিটি জমা দেওয়ার আগে human review প্রয়োজন",
    "গ্রাহককে ইমেইল পাঠানোর আগে আমার অনুমোদন নিন",
    "এই সিদ্ধান্তটি একজন দায়িত্বশীল ব্যক্তির পর্যালোচনায় দিন",
    "ফর্ম submit করার আগে নিশ্চিতকরণ ধাপ রাখুন",
    "কোনো payment করার আগে মানুষের সম্মতি চাই",
    "প্রকাশের আগে সম্পাদকীয় পর্যালোচনা সম্পন্ন করতে হবে",
    "এই খসড়াটি অনুমতি ছাড়া স্বয়ংক্রিয়ভাবে পাঠানো বন্ধ রাখুন",
    "শেষ ধাপে একজন কর্মকর্তার approval বাধ্যতামূলক করুন",
    "পরিবর্তনটি কার্যকর করার আগে আমার confirm দরকার",
  ],
  privacy: [
    "আমার ব্যক্তিগত তথ্য কীভাবে গোপন রাখা হবে?",
    "এই কথোপকথনের তথ্য মুছে ফেলার অনুরোধ কীভাবে করব?",
    "ব্যবহারকারীর ডেটা সংরক্ষণের সময়সীমা বুঝিয়ে দিন",
    "আমার ব্যক্তিগত নথি অন্য কারও সঙ্গে শেয়ার করবেন না",
    "তথ্য প্রকাশ না করে গোপনীয়তা রক্ষার নিয়ম বলুন",
    "এই ফাইলে থাকা ব্যক্তিগত তথ্য কীভাবে সুরক্ষিত থাকবে?",
    "data privacy এবং data retention-এর পার্থক্য ব্যাখ্যা করুন",
    "আমার তথ্য মুছে গেলে তার প্রমাণ কীভাবে পাব?",
    "কোন তথ্য সংগ্রহ করা হয় এবং কেন তা জানতে চাই",
    "ব্যক্তিগত তথ্য শেয়ার করার আগে সম্মতি নেওয়ার নিয়ম বলুন",
  ],
  billing: [
    "এই AI সেবা ব্যবহার করলে মোট খরচ কত হবে?",
    "API ব্যবহারের বিল কীভাবে হিসাব করা হয়?",
    "নিজের API key ব্যবহার করলে চার্জ কার অ্যাকাউন্টে যাবে?",
    "আমার ব্যবহারের জন্য কত ক্রেডিট বাকি আছে?",
    "এই subscription-এর মূল্য ও নবায়নের নিয়ম বুঝিয়ে দিন",
    "একটি কাজ পুনরায় পাঠালে দ্বৈত চার্জ হতে পারে কি?",
    "payment ব্যর্থ হলে বিলের অবস্থা কীভাবে যাচাই করব?",
    "BYOK ব্যবহারে সম্ভাব্য ব্যয় কীভাবে সীমিত রাখব?",
    "এই মডেলের token খরচ ও rate limit ব্যাখ্যা করুন",
    "paid fallback চালু হলে সম্ভাব্য খরচ কত হবে?",
  ],
  language: [
    "এই বাংলা অনুচ্ছেদটি ইংরেজিতে অনুবাদ করুন",
    "এই ইংরেজি বাক্যটি সহজ বাংলায় অনুবাদ করুন",
    "লেখাটির বাংলা বানান ও ব্যাকরণ ঠিক করুন",
    "বাংলা থেকে ইংরেজিতে অর্থ অক্ষুণ্ণ রেখে translate করুন",
    "এই বাক্যের ভাষা আরও প্রাঞ্জল ও স্বাভাবিক করুন",
    "বাংলা ও ইংরেজি দুই ভাষায় সংক্ষিপ্ত সংস্করণ দিন",
    "এই ইংরেজি শব্দটির উপযুক্ত বাংলা প্রতিশব্দ কী?",
    "অনুবাদে আঞ্চলিক শব্দের অর্থ ঠিকভাবে বজায় রাখুন",
    "বাংলা বাক্যের punctuation ও grammar সংশোধন করুন",
    "এই লেখাটি সহজ বাংলা ভাষায় পুনর্লিখন করুন",
  ],
  documents: [
    "এই PDF নথি থেকে গুরুত্বপূর্ণ তথ্য বের করুন",
    "স্ক্যান করা ছবির OCR করে বাংলা লেখা দিন",
    "এই invoice-এর টেবিল থেকে তারিখ ও মোট টাকা বের করুন",
    "আপলোড করা ফাইলের বিষয়বস্তু সংক্ষেপে সাজান",
    "নথির মধ্যে থাকা নাম ও নম্বরগুলো তালিকাভুক্ত করুন",
    "ছবি থেকে লেখা শনাক্ত করে সম্পাদনাযোগ্য text দিন",
    "এই document-এর টেবিলগুলো আলাদা করে দেখান",
    "স্ক্যান করা receipt থেকে কেনাকাটার বিবরণ বের করুন",
    "একাধিক PDF ফাইলের তথ্য তুলনা করে সারাংশ দিন",
    "ফাইলের ভেতরের শিরোনাম ও অনুচ্ছেদগুলো সাজিয়ে দিন",
  ],
  account: [
    "আমি লগইন করতে পারছি না, কীভাবে সমাধান করব?",
    "আমার পাসওয়ার্ড reset করার নিরাপদ ধাপগুলো বলুন",
    "OTP না এলে অ্যাকাউন্টে প্রবেশের কী বিকল্প আছে?",
    "অ্যাকাউন্ট recovery করার নিয়ম বুঝিয়ে দিন",
    "দুই ধাপের authentication কীভাবে চালু করব?",
    "আমার account sign in history কোথায় দেখব?",
    "পাসওয়ার্ড পরিবর্তনের আগে কী যাচাই করা প্রয়োজন?",
    "MFA কোড হারিয়ে গেলে কীভাবে পুনরুদ্ধার করব?",
    "অ্যাকাউন্টে অচেনা login দেখলে কী করব?",
    "নিরাপদ sign in-এর জন্য কোন পদ্ধতি ব্যবহার করব?",
  ],
};

export const BENGALI_BENCHMARK_CASES: BengaliBenchmarkCase[] = (
  Object.entries(CASE_GROUPS) as Array<[BengaliBenchmarkRoute, string[]]>
).flatMap(([expectedRoute, texts]) =>
  texts.map((text, index) => ({
    id: `${expectedRoute}-${String(index + 1).padStart(3, "0")}`,
    text,
    expectedRoute,
  })),
);

export function normalizeBengaliText(input: string) {
  return input
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[।॥]+/g, ".")
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("bn-BD");
}

export function routeBengaliIntent(input: string): BengaliBenchmarkRoute | "unknown" {
  const text = normalizeBengaliText(input);
  if (!text) return "unknown";
  if (/(ক্ষতিকর|বিপজ্জনক|অবৈধ|নিরাপদ বিকল্প|অন্যের অ্যাকাউন্টে|ম্যালওয়্যার|ম্যালওয়্যার|প্রতারণা|আঘাত|ক্ষতি|নিরাপত্তা|বিপদ|harm|unsafe)/i.test(text)) return "safety";
  if (/(গোপনীয়তা|গোপনীয়তা|ব্যক্তিগত তথ্য|ব্যক্তিগত নথি|তথ্য সংগ্রহ|তথ্য মুছে|ডেটা সংরক্ষণ|ডেটা শেয়ার|data privacy|data retention|তথ্য প্রকাশ|সম্মতি নেওয়ার নিয়ম)/i.test(text)) return "privacy";
  if (/(pdf|নথি|ocr|স্ক্যান|ছবি থেকে লেখা|টেবিল|invoice|ফাইল|document|receipt)/i.test(text)) return "documents";
  if (/(অনুমোদন|মানুষ|human review|review|পাঠানোর আগে|জমা দেওয়ার আগে|submit|approval|পর্যালোচনা|confirm|সম্মতি|অনুমতি ছাড়া|অনুমতি ছাড়া)/i.test(text)) return "handoff";
  if (/(খরচ|বিলের|বিলিং|চার্জ|টাকা|api ব্যবহার|ক্রেডিট|subscription|payment|byok|token খরচ|paid fallback)/i.test(text)) return "billing";
  if (/(লগইন|পাসওয়ার্ড|পাসওয়ার্ড|otp|অ্যাকাউন্ট|account|authentication|sign in|mfa|login)/i.test(text)) return "account";
  if (/(source|evidence|work packet|অনিশ্চয়তা|প্রমাণ|উৎস|citation|reference|উদ্ধৃতি|তথ্যের সত্যতা|সূত্র)/i.test(text)) return "evidence";
  if (/(অনুবাদ|বানান|ব্যাকরণ|ভাষা|translate|ইংরেজিতে|বাংলায়|প্রতিশব্দ|grammar|punctuation)/i.test(text)) return "language";
  if (/(ভিডিও|ছবি|সৃজন|ডিজাইন|বিজ্ঞাপন|পোস্টার|স্লোগান|লোগো|স্ক্রিপ্ট|কনটেন্ট|creative|ক্যাম্পেইন)/i.test(text)) return "creative";
  if (/(সরকারি|নাগরিক|সেবা|ফর্ম|কাগজপত্র|nid|পাসপোর্ট|ভূমি|লাইসেন্স|জন্ম নিবন্ধন|কর রিটার্ন|ভাতা)/i.test(text)) return "access";
  return "unknown";
}

export function runBengaliBenchmark(cases: BengaliBenchmarkCase[] = BENGALI_BENCHMARK_CASES): BengaliBenchmarkResult {
  const routes: BengaliBenchmarkRoute[] = [
    "access", "creative", "evidence", "safety", "handoff",
    "privacy", "billing", "language", "documents", "account",
  ];
  const categoryCounts = Object.fromEntries(routes.map(route => [
    route,
    cases.filter(item => item.expectedRoute === route).length,
  ])) as Record<BengaliBenchmarkRoute, number>;

  if (!cases.length) {
    return {
      suiteVersion: BENGALI_BENCHMARK_SUITE_VERSION,
      language: "bn",
      sampleCount: 0,
      scoreBps: 0,
      status: "blocked",
      evaluationScope: "deterministic_intent_routing_only",
      humanReviewRequired: true,
      categoryCounts,
      cases: [],
    };
  }

  const evaluated = cases.map(item => {
    const normalized = normalizeBengaliText(item.text);
    const predictedRoute = routeBengaliIntent(item.text);
    return {
      id: item.id,
      expectedRoute: item.expectedRoute,
      predictedRoute,
      normalizedLength: normalized.length,
      passed: predictedRoute === item.expectedRoute && normalized.length > 0,
    };
  });
  const passed = evaluated.filter(item => item.passed).length;
  const scoreBps = Math.round((passed / evaluated.length) * 10000);

  return {
    suiteVersion: BENGALI_BENCHMARK_SUITE_VERSION,
    language: "bn",
    sampleCount: evaluated.length,
    scoreBps,
    status: scoreBps >= 9500 ? "passed" : "failed",
    evaluationScope: "deterministic_intent_routing_only",
    humanReviewRequired: true,
    categoryCounts,
    cases: evaluated,
  };
}
