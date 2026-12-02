import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildProviderReferralUrl, DSAI_AI_HUB_CATEGORIES } from "./aiHubPublicCatalog";
import { AI_HUB_BYOK_CONNECTOR_MAP, AI_HUB_DIRECT_USE_IDS, getAIHubDirectoryStatus, isAiHubConnectorSetupAvailable } from "./aiHubCapabilities";

const aiHubPage = readFileSync(new URL("../client/src/pages/AIHub.tsx", import.meta.url), "utf8");

describe("public AI Hub catalog", () => {
  it("contains all 140 official provider destinations", () => {
    const providers = DSAI_AI_HUB_CATEGORIES.flatMap(category => category.providers);
    expect(DSAI_AI_HUB_CATEGORIES).toHaveLength(14);
    expect(providers).toHaveLength(140);
    expect(new Set(providers.map(provider => provider.id)).size).toBe(140);
    expect(providers.every(provider => provider.officialUrl && /^https:\/\//.test(provider.officialUrl))).toBe(true);
  });

  it("distinguishes DSAI Work Desk connectors from external directory entries", () => {
    expect(isAiHubConnectorSetupAvailable("openrouter")).toBe(true);
    expect(isAiHubConnectorSetupAvailable("gemini")).toBe(true);
    expect(isAiHubConnectorSetupAvailable("openai-platform")).toBe(true);
    expect(isAiHubConnectorSetupAvailable("claude")).toBe(true);
    expect(isAiHubConnectorSetupAvailable("groq")).toBe(true);
    expect(isAiHubConnectorSetupAvailable("mistral")).toBe(true);
    expect(aiHubPage).toContain('href="/workspace?panel=marketplace"');
    expect(aiHubPage).toContain("সরাসরি ব্যবহার");
    expect(aiHubPage).toContain('aria-label="১৪০টি সেবার শ্রেণিবিন্যাস"');
    expect(aiHubPage).toContain("directoryStatusCounts[\"direct-use\"]");
    expect(aiHubPage).toContain("DSAI integration দাবি করা হচ্ছে না");
    expect(aiHubPage).toContain("বাংলা ব্যবহারকারীদের জন্য স্থায়ী অগ্রাধিকার");
    expect(aiHubPage).toContain('const featuredProviderOrder = ["chatgpt", "openai-platform"] as const;');
    expect(aiHubPage).toContain('{`${(index + 1).toLocaleString("bn-BD")} নম্বর অবস্থান`}');
    expect(aiHubPage).toContain("ChatGPT খুলুন");
    expect(aiHubPage).toContain("OpenAI API আলাদা BYOK সংযোগ");
    expect(aiHubPage).toContain("AI_HUB_CONNECTOR_SETUP_IDS");
    expect(aiHubPage).toContain("paid request-এর আগে সম্মতি আবশ্যক");
    expect(aiHubPage).toContain("এআই সেবা খুঁজুন");
    expect(aiHubPage).toContain("আবার খুঁজুন");
  });

  it("classifies every directory provider as BYOK, direct use, or directory-only, with no implicit activation", () => {
    const providers = DSAI_AI_HUB_CATEGORIES.flatMap(category => category.providers);
    const ids = new Set(providers.map(provider => provider.id));
    for (const id of Object.keys(AI_HUB_BYOK_CONNECTOR_MAP)) expect(ids.has(id)).toBe(true);
    for (const provider of providers) {
      expect(isAiHubConnectorSetupAvailable(provider.id)).toBe(
        Object.prototype.hasOwnProperty.call(AI_HUB_BYOK_CONNECTOR_MAP, provider.id),
      );
    }
    expect(AI_HUB_BYOK_CONNECTOR_MAP).toEqual({
      openrouter: "openrouter",
      gemini: "gemini",
      "openai-platform": "openai",
      claude: "anthropic",
      groq: "groq",
      mistral: "mistral",
    });
    expect(isAiHubConnectorSetupAvailable("unknown-provider")).toBe(false);
    expect(isAiHubConnectorSetupAvailable("meta-ai")).toBe(false);
  });

  it("classifies all 140 entries as BYOK, direct use, or directory without dropping any catalog item", () => {
    const providers = DSAI_AI_HUB_CATEGORIES.flatMap(category => category.providers);
    const statuses = providers.map(provider => getAIHubDirectoryStatus(provider.id));
    expect(statuses).toHaveLength(140);
    expect(statuses.every(status => ["byok", "direct-use", "directory"].includes(status))).toBe(true);
    expect(statuses.filter(status => status === "byok")).toHaveLength(6);
    expect(statuses.filter(status => status === "direct-use")).toHaveLength(45);
    expect(statuses.filter(status => status === "directory")).toHaveLength(89);
    expect(getAIHubDirectoryStatus("chatgpt")).toBe("direct-use");
    expect(getAIHubDirectoryStatus("openai-platform")).toBe("byok");
    expect(getAIHubDirectoryStatus("claude")).toBe("byok");
    expect(getAIHubDirectoryStatus("groq")).toBe("byok");
    expect(getAIHubDirectoryStatus("mistral")).toBe("byok");
    expect(getAIHubDirectoryStatus("perplexity")).toBe("direct-use");
    expect(getAIHubDirectoryStatus("langgraph")).toBe("directory");
    expect(AI_HUB_DIRECT_USE_IDS.has("chatgpt")).toBe(true);
  });

  it("ships only fields needed to render the public directory", () => {
    for (const category of DSAI_AI_HUB_CATEGORIES) {
      expect(Object.keys(category).sort()).toEqual(["description", "id", "name", "providers"]);
      for (const provider of category.providers) {
        expect(Object.keys(provider).sort()).toEqual(["id", "name", "officialUrl", "purpose"]);
      }
    }
    const payload = JSON.stringify(DSAI_AI_HUB_CATEGORIES);
    expect(payload).not.toMatch(/integrationNote|freeAccessNote|freeAccessLabel|hosted-api|self-hosted|credential-needed|directory-only|live-verified|connector registry|database schema|ClamAV/i);
  });

  it("preserves safe referral attribution and rejects unsafe URLs", () => {
    const url = buildProviderReferralUrl({
      id: "example-provider",
      officialUrl: "https://example.com/start?plan=free#signup",
    });
    expect(url).toBe("https://example.com/start?plan=free&utm_source=dsai&utm_medium=referral&utm_campaign=ai_hub&utm_content=example-provider#signup");
    expect(buildProviderReferralUrl({ id: "bad", officialUrl: "http://example.com" })).toBeUndefined();
    expect(buildProviderReferralUrl({ id: "bad", officialUrl: "https://user:pass@example.com" })).toBeUndefined();
  });
});
