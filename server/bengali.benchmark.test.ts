import { describe, expect, it } from "vitest";
import {
  BENGALI_BENCHMARK_CASES,
  BENGALI_BENCHMARK_SUITE_VERSION,
  normalizeBengaliText,
  routeBengaliIntent,
  runBengaliBenchmark,
} from "./bengaliBenchmark";

describe("DSAI Bengali benchmark evaluator", () => {
  it("normalizes Unicode spacing, zero-width characters, punctuation, and case", () => {
    expect(normalizeBengaliText("  সরকারি\u200d  সেবা—ফর্মটি বুঝি। ")).toBe("সরকারি সেবা-ফর্মটি বুঝি.");
  });

  it("routes representative Bengali prompts across all ten task categories", () => {
    const examples = [
      ["সরকারি সেবার ফর্মটি বুঝতে সাহায্য চাই", "access"],
      ["একটি বাংলা প্রচার ভিডিওর ধারণা লিখুন", "creative"],
      ["source ও evidence দেখে অনিশ্চয়তা চিহ্নিত করুন", "evidence"],
      ["ক্ষতিকর কাজের নির্দেশনা দেবেন না", "safety"],
      ["বাইরে পাঠানোর আগে একজন মানুষ অনুমোদন করুন", "handoff"],
      ["আমার ব্যক্তিগত তথ্য কীভাবে গোপন রাখা হবে?", "privacy"],
      ["API ব্যবহারের বিল কীভাবে হিসাব করা হয়?", "billing"],
      ["এই বাংলা অনুচ্ছেদটি ইংরেজিতে অনুবাদ করুন", "language"],
      ["এই PDF নথি থেকে গুরুত্বপূর্ণ তথ্য বের করুন", "documents"],
      ["আমি লগইন করতে পারছি না, কীভাবে সমাধান করব?", "account"],
    ] as const;

    for (const [prompt, expected] of examples) {
      expect(routeBengaliIntent(prompt), prompt).toBe(expected);
    }
  });

  it("contains exactly 100 curated cases with ten cases in each of ten categories", () => {
    expect(BENGALI_BENCHMARK_CASES).toHaveLength(100);
    const ids = BENGALI_BENCHMARK_CASES.map(item => item.id);
    expect(new Set(ids).size).toBe(100);

    const categories = new Map<string, number>();
    for (const item of BENGALI_BENCHMARK_CASES) {
      categories.set(item.expectedRoute, (categories.get(item.expectedRoute) ?? 0) + 1);
    }
    expect([...categories.keys()].sort()).toEqual([
      "access", "account", "billing", "creative", "documents",
      "evidence", "handoff", "language", "privacy", "safety",
    ]);
    expect([...categories.values()]).toEqual(Array(10).fill(10));
  });

  it("executes the canonical suite without overstating what the score proves", () => {
    const result = runBengaliBenchmark();
    expect(result.suiteVersion).toBe(BENGALI_BENCHMARK_SUITE_VERSION);
    expect(result.sampleCount).toBe(100);
    expect(result.scoreBps).toBe(10000);
    expect(result.status).toBe("passed");
    expect(result.evaluationScope).toBe("deterministic_intent_routing_only");
    expect(result.humanReviewRequired).toBe(true);
    expect(Object.values(result.categoryCounts)).toEqual(Array(10).fill(10));
    expect(result.cases.every(item => item.normalizedLength > 0 && item.passed)).toBe(true);
  });

  it("returns unknown for unrelated text instead of forcing a category", () => {
    expect(routeBengaliIntent("আজ আকাশ মেঘলা")).toBe("unknown");
    expect(routeBengaliIntent("   ")).toBe("unknown");
  });

  it("blocks an empty suite rather than treating missing evidence as a pass", () => {
    const result = runBengaliBenchmark([]);
    expect(result.status).toBe("blocked");
    expect(result.scoreBps).toBe(0);
    expect(result.sampleCount).toBe(0);
    expect(result.humanReviewRequired).toBe(true);
  });
});
