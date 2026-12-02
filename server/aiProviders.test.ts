import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAIRequestRateLimit, buildCloudflareRequestBody, parseOpenRouterFreeModelCatalog, shouldConsumeSharedProviderQuota } from "./aiProviders";
import { buildAIProviderFallbackOrder, FREE_PROVIDER_QUOTAS, isCloudflareModelAllowedInFreeOnlyMode, isGeminiModelAllowedInFreeOnlyMode, isProviderAllowedInFreeOnlyMode, shouldContinueProviderFallback, runAIProvider, resolveProviderModel, throwIfRequestAborted, normalizeProviderReportedUsage, normalizeProviderAttributionText } from "./aiProviders";

describe("personal BYOK quota isolation", () => {
  it("never consumes DSAI shared provider quota for a user-owned Gemini key", () => {
    expect(shouldConsumeSharedProviderQuota("gemini", true, true)).toBe(false);
    expect(shouldConsumeSharedProviderQuota("gemini", false, true)).toBe(true);
    expect(shouldConsumeSharedProviderQuota("openrouter", true, true)).toBe(false);
  });

  it("gives personal BYOK a separate abuse-limit bucket so Free-route limits do not block it", () => {
    const platform = buildAIRequestRateLimit("user-42", false);
    const byok = buildAIRequestRateLimit("user-42", true);
    expect(platform.maxRequests).toBe(5);
    expect(byok.maxRequests).toBe(30);
    expect(byok.subjectHash).not.toBe(platform.subjectHash);
  });
  it("keeps shared free-provider quota active for platform-owned routes only", () => {
    expect(shouldConsumeSharedProviderQuota("gemini", false, true)).toBe(true);
    expect(shouldConsumeSharedProviderQuota("gemini", false, false)).toBe(false);
    expect(shouldConsumeSharedProviderQuota("openai", false, true)).toBe(false);
  });
});
describe("Cloudflare GLM-4.7-Flash request quality", () => {
  it("uses low reasoning effort and caps completion tokens so the model returns user-facing content", () => {
    const messages = [{ role: "user" as const, content: "বাংলাদেশের রাজধানী কী?" }];
    expect(buildCloudflareRequestBody(messages, 9000)).toEqual({
      messages,
      max_completion_tokens: 2048,
      reasoning_effort: "low",
      temperature: 0.2,
    });
  });

  it("keeps the configured output budget within safe bounds", () => {
    expect(buildCloudflareRequestBody([], 0).max_completion_tokens).toBe(1024);
    expect(buildCloudflareRequestBody([], -5).max_completion_tokens).toBe(1);
    expect(buildCloudflareRequestBody([], 100).max_completion_tokens).toBe(100);
  });
});

describe("AI provider cancellation guard", () => {
  it("rejects an already-cancelled request before quota or provider access", () => {
    const controller = new AbortController();
    controller.abort(new Error("user_cancelled"));
    expect(() => throwIfRequestAborted(controller.signal)).toThrow("request_aborted");
  });

  it("does not reject a live request", () => {
    expect(() => throwIfRequestAborted(new AbortController().signal)).not.toThrow();
  });
});

describe("AI provider fail-closed defaults", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(["openrouter", "xai", "openai", "anthropic", "gemini", "cloudflare", "groq", "mistral"] as const)(
    "%s rejects calls while the global provider flag is disabled",
    async provider => {
      vi.stubEnv("AI_PROVIDERS_ENABLED", "false");
      vi.stubEnv("DATABASE_URL", "");
      await expect(runAIProvider({
        provider,
        messages: [{ role: "user", content: "health check" }],
      })).rejects.toMatchObject({ code: "AI_PROVIDERS_DISABLED", status: 503 });
    },
  );

  it("refuses Mistral without an owner-supplied key even when platform providers are enabled", async () => {
    vi.stubEnv("AI_PROVIDERS_ENABLED", "true");
    vi.stubEnv("DATABASE_URL", "");
    await expect(runAIProvider({
      provider: "mistral",
      messages: [{ role: "user", content: "health check" }],
    })).rejects.toMatchObject({ code: "PAID_PROVIDER_BLOCKED", status: 503 });
  });

  it("rejects unknown/missing configuration before network access", async () => {
    vi.stubEnv("AI_PROVIDERS_ENABLED", "true");
    vi.stubEnv("DATABASE_URL", "");
    await expect(runAIProvider({
      provider: "openrouter",
      messages: [{ role: "user", content: "health check" }],
    })).rejects.toThrow("database is not configured");
  });
});

describe("AI provider free-only routing policy", () => {
  it("allows OpenRouter free routing but gates Cloudflare until its no-billing boundary is confirmed", () => {
    expect(isProviderAllowedInFreeOnlyMode("openrouter", true)).toBe(true);
    expect(isProviderAllowedInFreeOnlyMode("cloudflare", true, false)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("cloudflare", true, true)).toBe(true);
    expect(isProviderAllowedInFreeOnlyMode("xai", true)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("openai", true)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("openai", false)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("anthropic", false)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("anthropic", true)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("groq", true)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("mistral", true)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("mistral", false)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("groq", false)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("gemini", true, false, false)).toBe(false);
    expect(isProviderAllowedInFreeOnlyMode("gemini", true, false, true)).toBe(true);
  });

  it("does not restrict providers when free-only mode is disabled", () => {
    for (const provider of ["openrouter", "cloudflare", "xai", "gemini"] as const) {
      expect(isProviderAllowedInFreeOnlyMode(provider, false)).toBe(true);
    }
  });
});

describe("AI provider fallback continuation policy", () => {
  it("continues to the next allowlisted provider for all failures in free-only mode", () => {
    for (const status of [400, 401, 402, 403, 408, 409, 422, 429, 500, 503, null]) {
      expect(shouldContinueProviderFallback(status, true)).toBe(true);
    }
  });

  it("preserves stop-on-client-error policy outside free-only mode", () => {
    expect(shouldContinueProviderFallback(400, false)).toBe(false);
    expect(shouldContinueProviderFallback(422, false)).toBe(false);
    expect(shouldContinueProviderFallback(429, false)).toBe(true);
    expect(shouldContinueProviderFallback(503, false)).toBe(true);
    expect(shouldContinueProviderFallback(null, false)).toBe(true);
  });
});


describe("free-only provider quota and model policy", () => {
  it("keeps Gemini under a conservative shared free-tier guard", () => {
    expect(FREE_PROVIDER_QUOTAS.gemini).toEqual({ perMinute: 5, perDay: 50 });
  });

  it("keeps Cloudflare free-only model access explicit rather than accepting every @cf model", () => {
    expect(FREE_PROVIDER_QUOTAS.cloudflare).toEqual({ perMinute: 5, perDay: 20 });
  });
});


describe("Cloudflare free-only model allowlist", () => {
  it("allows only the explicitly approved Workers AI free model", () => {
    expect(isCloudflareModelAllowedInFreeOnlyMode("@cf/zai-org/glm-4.7-flash", true)).toBe(true);
    expect(isCloudflareModelAllowedInFreeOnlyMode("@cf/moonshotai/kimi-k2.6", true)).toBe(false);
    expect(isCloudflareModelAllowedInFreeOnlyMode("@cf/unknown/model", true)).toBe(false);
    expect(isCloudflareModelAllowedInFreeOnlyMode("@cf/moonshotai/kimi-k2.6", false)).toBe(true);
  });
});


describe("Gemini free-only model allowlist", () => {
  it("allows only explicitly priced Free-tier Gemini Flash models", () => {
    expect(isGeminiModelAllowedInFreeOnlyMode("gemini-3.8-flash", true)).toBe(true);
    expect(isGeminiModelAllowedInFreeOnlyMode("gemini-3.1-flash-lite", true)).toBe(true);
    expect(isGeminiModelAllowedInFreeOnlyMode("gemini-3.6-flash", true)).toBe(false);
    expect(isGeminiModelAllowedInFreeOnlyMode("gemini-3.1-pro-preview", true)).toBe(false);
    expect(isGeminiModelAllowedInFreeOnlyMode("gemini-3.8-flash", false)).toBe(true);
  });
});

describe("free-only fallback order and Gemini consent", () => {
  it("does not route user prompts to Gemini without explicit consent", () => {
    expect(buildAIProviderFallbackOrder({
      freeOnlyMode: true,
      geminiFreeQuotaConfirmed: true,
      cloudflareFreeQuotaConfirmed: false,
      allowGemini: false,
    })).toEqual(["openrouter"]);
  });

  it("never includes platform-owned paid OpenAI or Anthropic credentials in fallback routes", () => {
    expect(buildAIProviderFallbackOrder({ freeOnlyMode: false, geminiFreeQuotaConfirmed: false, cloudflareFreeQuotaConfirmed: false })).not.toContain("openai");
    expect(buildAIProviderFallbackOrder({ freeOnlyMode: false, geminiFreeQuotaConfirmed: false, cloudflareFreeQuotaConfirmed: false })).not.toContain("anthropic");
    expect(buildAIProviderFallbackOrder({ freeOnlyMode: false, geminiFreeQuotaConfirmed: false, cloudflareFreeQuotaConfirmed: false, preferredProvider: "groq" })).not.toContain("groq");
    expect(buildAIProviderFallbackOrder({ freeOnlyMode: false, geminiFreeQuotaConfirmed: false, cloudflareFreeQuotaConfirmed: false, preferredProvider: "openai" })).not.toContain("openai");
  });

  it("adds Gemini only when both account Free-tier gate and per-request consent are true", () => {
    expect(buildAIProviderFallbackOrder({
      freeOnlyMode: true,
      geminiFreeQuotaConfirmed: true,
      cloudflareFreeQuotaConfirmed: false,
      allowGemini: true,
    })).toEqual(["openrouter", "gemini"]);
    expect(buildAIProviderFallbackOrder({
      freeOnlyMode: true,
      geminiFreeQuotaConfirmed: false,
      cloudflareFreeQuotaConfirmed: false,
      allowGemini: true,
    })).toEqual(["openrouter"]);
  });

  it("adds Cloudflare only after its separate no-billing gate is confirmed", () => {
    expect(buildAIProviderFallbackOrder({
      freeOnlyMode: true,
      geminiFreeQuotaConfirmed: false,
      cloudflareFreeQuotaConfirmed: true,
      allowGemini: false,
    })).toEqual(["openrouter", "cloudflare"]);
  });
});


describe("OpenRouter Free quota policy", () => {
  it("uses the published Free-model ceiling without increasing per-user limits", () => {
    expect(FREE_PROVIDER_QUOTAS.openrouter).toEqual({ perMinute: 20, perDay: 50 });
  });
});


describe("provider model identity", () => {
  it("reports OpenRouter's concrete upstream model when supplied", () => {
    expect(resolveProviderModel("openrouter", "openrouter/free", "google/gemini-3.8-flash:free")).toBe("google/gemini-3.8-flash:free");
  });

  it("falls back to the requested model when the gateway omits its selected model", () => {
    expect(resolveProviderModel("openrouter", "openrouter/free", undefined)).toBe("openrouter/free");
  });

  it("keeps direct-provider model identity unchanged", () => {
    expect(resolveProviderModel("gemini", "gemini-3.8-flash", "some-other-model")).toBe("gemini-3.8-flash");
  });
});


describe("OpenRouter Free model catalogue validation", () => {
  const model = (overrides: Record<string, unknown> = {}) => ({
    id: "google/gemma-4-flash:free",
    name: "Gemma 4 Flash",
    context_length: 131072,
    pricing: { prompt: "0", completion: "0" },
    architecture: {
      modality: "text->text",
      input_modalities: ["text"],
      output_modalities: ["text"],
    },
    ...overrides,
  });

  it("accepts only explicitly zero-priced text models with the :free variant", () => {
    expect(parseOpenRouterFreeModelCatalog({ data: [model()] })).toEqual([{
      id: "google/gemma-4-flash:free",
      name: "Gemma 4 Flash",
      contextLength: 131072,
    }]);
  });

  it("rejects paid, missing-price, non-free and non-text-output models", () => {
    const paid = model({ id: "anthropic/claude-sonnet", pricing: { prompt: "0.000003", completion: "0.000015" } });
    const missingPrice = model({ id: "vendor/model:free", pricing: { prompt: "0" } });
    const nonFree = model({ id: "vendor/model" });
    const imageOutput = model({
      id: "vendor/vision:free",
      architecture: { modality: "text+image->text+image", input_modalities: ["text", "image"], output_modalities: ["text", "image"] },
    });
    expect(parseOpenRouterFreeModelCatalog({ data: [paid, missingPrice, nonFree, imageOutput] })).toEqual([]);
  });

  it("fails closed when the API payload or modality evidence is missing", () => {
    expect(parseOpenRouterFreeModelCatalog(null)).toEqual([]);
    expect(parseOpenRouterFreeModelCatalog({ data: [model({ architecture: undefined })] })).toEqual([]);
  });
});

describe("AI provider status exposure contract", () => {
  it("keeps the user-facing provider status behind authentication and returns no credential material", async () => {
    const { readFileSync } = await import("node:fs");
    const routerSource = readFileSync(new URL("./routers.ts", import.meta.url), "utf8");
    const providerSource = readFileSync(new URL("./aiProviders.ts", import.meta.url), "utf8");
    expect(routerSource).toContain("providerStatus: protectedProcedure.query(() => getAIProviderStatus())");
    expect(providerSource).toContain("configured,");
    expect(providerSource).toContain('enabled: provider !== "mistral" && process.env.AI_PROVIDERS_ENABLED');
    expect(providerSource).not.toContain("decrypted_secret: key");
  });
});

describe("OpenAI, Anthropic and Groq direct BYOK adapters", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sends Anthropic Messages API headers and extracts text plus provider-reported usage", async () => {
    vi.stubEnv("AI_PROVIDERS_ENABLED", "true");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      id: "msg_fixture",
      model: "claude-sonnet-5-5",
      content: [{ type: "text", text: "Claude response" }],
      usage: { input_tokens: 12, output_tokens: 8 },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    const result = await runAIProvider({
      provider: "anthropic",
      apiKeyOverride: "test-fixture-anthropic-key-not-real",
      messages: [{ role: "system", content: "Be concise" }, { role: "user", content: "Hello" }],
      maxTokens: 256,
    }, { skipRateLimit: true });
    expect(fetchMock).toHaveBeenCalledWith("https://api.anthropic.com/v1/messages", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ "x-api-key": "test-fixture-anthropic-key-not-real", "anthropic-version": "2023-06-01" }),
    }));
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body).toEqual({ model: "claude-sonnet-5-5", system: "Be concise", messages: [{ role: "user", content: "Hello" }], max_tokens: 256, stream: false });
    expect(result.text).toBe("Claude response");
    expect(result.usage).toEqual({ inputTokens: 12, outputTokens: 8, totalTokens: null, providerCostUsd: null });
    expect(JSON.stringify(result)).not.toContain("test-fixture-anthropic-key-not-real");
  });


  it("sends Groq OpenAI-compatible chat requests with the owner's key and does not estimate cost", async () => {
    vi.stubEnv("AI_PROVIDERS_ENABLED", "true");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      id: "chatcmpl_groq_fixture",
      model: "openai/gpt-oss-120b",
      choices: [{ message: { content: "Groq response" } }],
      usage: { prompt_tokens: 18, completion_tokens: 9, total_tokens: 27 },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    const result = await runAIProvider({
      provider: "groq",
      apiKeyOverride: "test-fixture-groq-api-key-not-real",
      messages: [{ role: "system", content: "বাংলায় উত্তর দিন" }, { role: "user", content: "বাংলাদেশের রাজধানী কী?" }],
      maxTokens: 256,
    }, { skipRateLimit: true });
    expect(fetchMock).toHaveBeenCalledWith("https://api.groq.com/openai/v1/chat/completions", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ authorization: "Bearer test-fixture-groq-api-key-not-real" }),
    }));
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body).toEqual({
      model: "openai/gpt-oss-120b",
      messages: [{ role: "system", content: "বাংলায় উত্তর দিন" }, { role: "user", content: "বাংলাদেশের রাজধানী কী?" }],
      max_tokens: 256,
      stream: false,
    });
    expect(result.text).toBe("Groq response");
    expect(result.usage).toEqual({ inputTokens: 18, outputTokens: 9, totalTokens: 27, providerCostUsd: null });
    expect(JSON.stringify(result)).not.toContain("test-fixture-groq-api-key-not-real");
  });

  it("sends Mistral chat completions through its native API with the owner key and reported usage", async () => {
    vi.stubEnv("AI_PROVIDERS_ENABLED", "true");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      id: "cmpl_mistral_fixture",
      model: "mistral-small-latest",
      choices: [{ message: { content: "Mistral response" } }],
      usage: { prompt_tokens: 20, completion_tokens: 12, total_tokens: 32 },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    const result = await runAIProvider({
      provider: "mistral",
      apiKeyOverride: "test-fixture-mistral-api-key-not-real",
      messages: [{ role: "system", content: "বাংলায় উত্তর দিন" }, { role: "user", content: "বাংলাদেশের রাজধানী কী?" }],
      maxTokens: 256,
    }, { skipRateLimit: true });
    expect(fetchMock).toHaveBeenCalledWith("https://api.mistral.ai/v1/chat/completions", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ authorization: "Bearer test-fixture-mistral-api-key-not-real" }),
    }));
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body).toEqual({
      model: "mistral-small-latest",
      messages: [{ role: "system", content: "বাংলায় উত্তর দিন" }, { role: "user", content: "বাংলাদেশের রাজধানী কী?" }],
      max_tokens: 256,
      stream: false,
    });
    expect(result.text).toBe("Mistral response");
    expect(result.usage).toEqual({ inputTokens: 20, outputTokens: 12, totalTokens: 32, providerCostUsd: null });
    expect(JSON.stringify(result)).not.toContain("test-fixture-mistral-api-key-not-real");
  });

  it("uses OpenAI's current Chat Completions token budget field with the owner's key", async () => {
    vi.stubEnv("AI_PROVIDERS_ENABLED", "true");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      id: "chatcmpl_fixture",
      model: "gpt-5.6-luna",
      choices: [{ message: { content: "GPT response" } }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    const result = await runAIProvider({
      provider: "openai",
      apiKeyOverride: "test-fixture-openai-key-not-real",
      messages: [{ role: "user", content: "Hello" }],
      maxTokens: 128,
    }, { skipRateLimit: true });
    expect(fetchMock).toHaveBeenCalledWith("https://api.openai.com/v1/chat/completions", expect.objectContaining({
      headers: expect.objectContaining({ authorization: "Bearer test-fixture-openai-key-not-real" }),
    }));
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.model).toBe("gpt-5.6-luna");
    expect(body.max_completion_tokens).toBe(128);
    expect(body).not.toHaveProperty("max_tokens");
    expect(result.text).toBe("GPT response");
  });
});

describe("provider-reported usage normalization", () => {
  it("captures OpenRouter token counts and USD cost without estimating", () => {
    expect(normalizeProviderReportedUsage("openrouter", {
      usage: { prompt_tokens: 120, completion_tokens: 45, total_tokens: 165, cost: "0.000042" },
    })).toEqual({
      inputTokens: 120,
      outputTokens: 45,
      totalTokens: 165,
      providerCostUsd: 0.000042,
    });
  });

  it("captures Gemini token metadata but does not invent a provider cost", () => {
    expect(normalizeProviderReportedUsage("gemini", {
      usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 20, totalTokenCount: 100 },
    })).toEqual({
      inputTokens: 80,
      outputTokens: 20,
      totalTokens: 100,
      providerCostUsd: null,
    });
  });

  it("fails closed for absent, negative, or non-finite usage values", () => {
    expect(normalizeProviderReportedUsage("openrouter", {})).toBeNull();
    expect(normalizeProviderReportedUsage("openrouter", {
      usage: { prompt_tokens: -1, completion_tokens: "Infinity", cost: "-0.5" },
    })).toBeNull();
  });
});


describe("provider attribution normalization", () => {
  it("keeps a bounded provider label and opaque request reference without control characters", () => {
    expect(normalizeProviderAttributionText("  Google\nAI Studio  ", 80)).toBe("Google AI Studio");
    expect(normalizeProviderAttributionText("gen-12345", 160)).toBe("gen-12345");
    expect(normalizeProviderAttributionText("  \u0000  ", 80)).toBeNull();
    expect(normalizeProviderAttributionText(42, 80)).toBeNull();
    expect(normalizeProviderAttributionText("x".repeat(200), 80)).toHaveLength(80);
    expect(normalizeProviderAttributionText("value", 0)).toBeNull();
  });
});
