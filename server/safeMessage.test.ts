import { describe, expect, it } from "vitest";
import { isSafeUserMessage, redactSecrets } from "../shared/publicError";

describe("isSafeUserMessage", () => {
  it.each([
    ["কাজটি আবার শুরু করা যায়নি।", true],
    ["এক মিনিটে সর্বোচ্চ ৫ বার connector connect/test করা যাবে।", true],
    ["ai_provider_fallback_failed:openai:boom", false],
    ["Something went wrong", false],
    ["কাজটি ব্যর্থ। provider_outcome_requires_reconciliation", false],
    ["", false],
  ] as const)("%s -> %s", (message, expected) => {
    expect(isSafeUserMessage(message)).toBe(expected);
  });
  it("rejects non-strings and overlong text", () => {
    expect(isSafeUserMessage(null)).toBe(false);
    expect(isSafeUserMessage("ক".repeat(241))).toBe(false);
  });
});

describe("redactSecrets", () => {
  it("masks key-like tokens and bearer headers", () => {
    const out = redactSecrets("bad key sk-abcdef1234567890 and Authorization: Bearer abc.def-123");
    expect(out).not.toMatch(/abcdef1234567890|abc\.def-123/);
    expect(out).toContain("[redacted]");
  });
});
