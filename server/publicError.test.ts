import { describe, expect, it } from "vitest";
import { PUBLIC_ERROR_MESSAGES_BN, classifyErrorKind } from "../shared/publicError";

describe("classifyErrorKind", () => {
  it.each([
    ["AI_PROVIDER_FALLBACK_FAILED", "provider_unavailable"],
    ["ai_provider_fallback_failed:openai:boom|groq:timeout", "provider_unavailable"],
    ["AI_RATE_LIMITED", "rate_limited"],
    ["ai_provider_fallback_failed:openai:rate_limited|groq:quota_exceeded", "rate_limited"],
    ["unexpected", "failed"],
    ["", "failed"],
  ] as const)("%s -> %s", (input, expected) => {
    expect(classifyErrorKind(input)).toBe(expected);
  });

  it("ignores non-string signals", () => {
    expect(classifyErrorKind(null, undefined, 42, {})).toBe("failed");
  });

  it("public copy never contains codes or provider names", () => {
    for (const text of Object.values(PUBLIC_ERROR_MESSAGES_BN)) {
      expect(text).not.toMatch(/[a-z]+_[a-z_]+|openai|groq|openrouter|anthropic/i);
    }
  });
});
