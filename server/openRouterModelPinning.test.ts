import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildOpenRouterModelAttempts, shouldRetryOpenRouterModelAttempt } from "./aiProviders";

const source = readFileSync(fileURLToPath(new URL("./aiProviders.ts", import.meta.url)), "utf8");

describe("OpenRouter free-route model pinning", () => {
  it("falls back to the account router when nothing is configured", () => {
    expect(buildOpenRouterModelAttempts(undefined)).toEqual([undefined]);
    expect(buildOpenRouterModelAttempts("")).toEqual([undefined]);
  });

  it("keeps at most two valid unique :free ids and always ends with the default router", () => {
    expect(buildOpenRouterModelAttempts("a/b:free, c/d:free,e/f:free")).toEqual(["a/b:free", "c/d:free", undefined]);
    expect(buildOpenRouterModelAttempts("a/b:free,a/b:free,~r/f-latest:free")).toEqual(["a/b:free", "~r/f-latest:free", undefined]);
  });

  it("ignores paid, malformed and overlong values", () => {
    expect(buildOpenRouterModelAttempts('openrouter/free,x y:free,"; drop:free,gpt-5')).toEqual([undefined]);
    expect(buildOpenRouterModelAttempts(`${"x".repeat(200)}:free`)).toEqual([undefined]);
  });

  it("retries only model-scoped and transient upstream failures", () => {
    expect(shouldRetryOpenRouterModelAttempt({ code: "MODEL_NOT_ALLOWED", status: 400 })).toBe(true);
    for (const status of [404, 408, 429, 500, 502, 503]) {
      expect(shouldRetryOpenRouterModelAttempt({ code: "PROVIDER_REQUEST_FAILED", providerStatus: status })).toBe(true);
    }
    for (const status of [400, 401, 402, 403]) {
      expect(shouldRetryOpenRouterModelAttempt({ code: "PROVIDER_REQUEST_FAILED", providerStatus: status })).toBe(false);
    }
    expect(shouldRetryOpenRouterModelAttempt({ code: "AI_PROVIDER_QUOTA_EXCEEDED", providerStatus: 429 })).toBe(false);
    expect(shouldRetryOpenRouterModelAttempt({ code: "PROVIDER_TIMEOUT" })).toBe(false);
    expect(shouldRetryOpenRouterModelAttempt(new Error("network failure"))).toBe(false);
  });

  it("is wired only into the DSAI-funded OpenRouter fallback lane", () => {
    expect(source).toContain("buildOpenRouterModelAttempts(process.env.FREE_ROUTE_OPENROUTER_MODELS)");
    expect(source).toContain('provider === "openrouter" && !input.model');
    expect(source).toContain("shouldRetryOpenRouterModelAttempt(attemptError)");
    expect(source).toContain("skipProviderQuota: providerQuotaReserved");
    expect(source).toContain("if (input.signal?.aborted || !shouldRetryOpenRouterModelAttempt(attemptError)) throw attemptError;");
  });
});
