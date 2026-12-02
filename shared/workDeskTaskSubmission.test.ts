import { describe, expect, it } from "vitest";
import { resolveWorkDeskTaskSubmission } from "./workDeskTaskSubmission";

describe("WorkDesk BYOK task idempotency", () => {
  it("preserves the same idempotency key for an unchanged consented Gemini request", () => {
    const first = resolveWorkDeskTaskSubmission(null, { prompt: "Explain this", language: "en", provider: "gemini", providerConsent: true }, () => "idempotency-key-0001");
    const second = resolveWorkDeskTaskSubmission(first, { prompt: "Explain this", language: "en", provider: "gemini", providerConsent: true }, () => "idempotency-key-0002");
    expect(second.idempotencyKey).toBe(first.idempotencyKey);
  });
  it("creates a new idempotency key when Gemini billing consent changes", () => {
    const first = resolveWorkDeskTaskSubmission(null, { prompt: "Explain this", language: "en", provider: "gemini", providerConsent: false }, () => "idempotency-key-0001");
    const second = resolveWorkDeskTaskSubmission(first, { prompt: "Explain this", language: "en", provider: "gemini", providerConsent: true }, () => "idempotency-key-0002");
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey);
    expect(second.providerConsent).toBe(true);
  });

  it.each(["openai", "anthropic", "groq", "mistral"] as const)("requires a fresh idempotency identity when %s billing consent is withdrawn", provider => {
    const first = resolveWorkDeskTaskSubmission(null, {
      prompt: "Draft a report", language: "en", provider, providerConsent: true,
    }, () => "paid-consent-request-0001");
    const second = resolveWorkDeskTaskSubmission(first, {
      prompt: "Draft a report", language: "en", provider, providerConsent: false,
    }, () => "paid-consent-request-0002");
    expect(first.providerConsent).toBe(true);
    expect(second.providerConsent).toBeUndefined();
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey);
  });

  it("does not reuse a Groq task idempotency key when age confirmation changes", () => {
    const first = resolveWorkDeskTaskSubmission(null, {
      prompt: "Explain this", language: "en", provider: "groq", providerConsent: true, ageConfirmed: false,
    }, () => "age-consent-request-0001");
    const second = resolveWorkDeskTaskSubmission(first, {
      prompt: "Explain this", language: "en", provider: "groq", providerConsent: true, ageConfirmed: true,
    }, () => "age-consent-request-0002");
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey);
    expect(second.ageConfirmed).toBe(true);
  });

  it("creates a new idempotency key when the selected model changes", () => {
    const first = resolveWorkDeskTaskSubmission(null, {
      prompt: "Explain this", language: "en", requestedModel: "google/gemma-4-flash:free",
    }, () => "idempotency-key-0001");
    const second = resolveWorkDeskTaskSubmission(first, {
      prompt: "Explain this", language: "en", requestedModel: "deepseek/deepseek-r1:free",
    }, () => "idempotency-key-0002");
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey);
    expect(second.requestedModel).toBe("deepseek/deepseek-r1:free");
  });
  it("does not reuse a Gemini idempotency key for a different provider", () => {
    const first = resolveWorkDeskTaskSubmission(null, { prompt: "Explain this", language: "en", provider: "gemini", providerConsent: true }, () => "idempotency-key-0001");
    const second = resolveWorkDeskTaskSubmission(first, { prompt: "Explain this", language: "en", provider: "openrouter" }, () => "idempotency-key-0002");
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey);
  });
});

  it("reuses an idempotency key only within the same conversation", () => {
    const first = resolveWorkDeskTaskSubmission(null, {
      prompt: "Continue", language: "bn", conversationId: "11111111-1111-4111-8111-111111111111",
    }, () => "idempotency-key-0001");
    const sameConversation = resolveWorkDeskTaskSubmission(first, {
      prompt: "Continue", language: "bn", conversationId: "11111111-1111-4111-8111-111111111111",
    }, () => "idempotency-key-0002");
    const differentConversation = resolveWorkDeskTaskSubmission(first, {
      prompt: "Continue", language: "bn", conversationId: "22222222-2222-4222-8222-222222222222",
    }, () => "idempotency-key-0003");
    expect(sameConversation.idempotencyKey).toBe(first.idempotencyKey);
    expect(differentConversation.idempotencyKey).not.toBe(first.idempotencyKey);
  });
