import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const source = readFileSync(fileURLToPath(new URL("./workDeskTextTasks.ts", import.meta.url)), "utf8");

describe("Free-route output ceiling", () => {
  it("caps only the DSAI-funded fallback route at 500 output tokens", () => {
    expect(source).toContain("export const FREE_ROUTE_MAX_OUTPUT_TOKENS = 500;");
    expect(source).toMatch(/runAIProviderWithFallback\(\{\s*messages,\s*maxTokens: FREE_ROUTE_MAX_OUTPUT_TOKENS,/);
    expect(source).not.toMatch(/runAIProviderWithFallback\(\{\s*messages,\s*maxTokens: 1400/);
  });

  it("leaves personal connectors on their own larger budget", () => {
    expect((source.match(/maxTokens: 1800,/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});
