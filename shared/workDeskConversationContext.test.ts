import { describe, expect, it } from "vitest";
import { buildWorkDeskConversationContext } from "./workDeskConversationContext";

describe("buildWorkDeskConversationContext", () => {
  it("keeps completed turns in chronological order and excludes incomplete turns", () => {
    const messages = buildWorkDeskConversationContext([
      { prompt: "প্রথম প্রশ্ন", result_text: "প্রথম উত্তর" },
      { prompt: "অসম্পূর্ণ প্রশ্ন", result_text: "" },
      { prompt: "দ্বিতীয় প্রশ্ন", result_text: "দ্বিতীয় উত্তর" },
    ]);
    expect(messages).toEqual([
      { role: "user", content: "প্রথম প্রশ্ন" },
      { role: "assistant", content: "প্রথম উত্তর" },
      { role: "user", content: "দ্বিতীয় প্রশ্ন" },
      { role: "assistant", content: "দ্বিতীয় উত্তর" },
    ]);
  });

  it("bounds both the number of turns and total context characters", () => {
    const turns = Array.from({ length: 8 }, (_, index) => ({
      prompt: `question-${index}-${"p".repeat(1_000)}`,
      result_text: `answer-${index}-${"a".repeat(1_000)}`,
    }));
    const messages = buildWorkDeskConversationContext(turns, 2_000, 2);
    expect(messages).toHaveLength(4);
    expect(messages.reduce((sum, message) => sum + message.content.length, 0)).toBeLessThanOrEqual(2_000);
    expect(messages[0].content).toContain("question-6");
    expect(messages[2].content).toContain("question-7");
  });

  it("fails closed on invalid limits and returns no context for a zero budget", () => {
    expect(buildWorkDeskConversationContext([{ prompt: "q", result_text: "a" }], 0)).toEqual([]);
    expect(buildWorkDeskConversationContext([{ prompt: "q", result_text: "a" }], Number.NaN)).toEqual([
      { role: "user", content: "q" },
      { role: "assistant", content: "a" },
    ]);
  });
});
