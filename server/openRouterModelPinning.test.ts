import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildOpenRouterModelAttempts } from "./aiProviders";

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

  it("is wired only into the DSAI-funded OpenRouter fallback lane", () => {
    expect(source).toContain("buildOpenRouterModelAttempts(process.env.FREE_ROUTE_OPENROUTER_MODELS)");
    expect(source).toContain('provider === "openrouter" && !input.model');
    expect(source).toContain("if (input.signal?.aborted) throw attemptError;");
  });
});
