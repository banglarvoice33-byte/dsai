/**
 * Only providers with a verified owner-scoped credential lifecycle and Work Desk
 * execution path may be advertised as BYOK-connectable in the public directory.
 * Catalog providers absent from this allowlist remain official-site directory entries.
 * Keep these aliases aligned with USER_CONNECTOR_PROVIDERS and workDeskEnabled.
 */
export const WORKDESK_APPROVED_BYOK_PROVIDER_IDS = ["openrouter", "gemini"] as const;
export type WorkDeskApprovedByokProviderId = (typeof WORKDESK_APPROVED_BYOK_PROVIDER_IDS)[number];

export const AI_HUB_BYOK_CONNECTOR_MAP: Record<WorkDeskApprovedByokProviderId, WorkDeskApprovedByokProviderId> = {
  openrouter: "openrouter",
  gemini: "gemini",
};

export type AIHubByokProviderId = keyof typeof AI_HUB_BYOK_CONNECTOR_MAP;
export const AI_HUB_CONNECTOR_SETUP_IDS = Object.keys(AI_HUB_BYOK_CONNECTOR_MAP) as AIHubByokProviderId[];

export function getAIHubByokConnectorProvider(providerId: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(AI_HUB_BYOK_CONNECTOR_MAP, providerId)
    ? AI_HUB_BYOK_CONNECTOR_MAP[providerId as AIHubByokProviderId]
    : undefined;
}

export function isAiHubConnectorSetupAvailable(providerId: string): boolean {
  return getAIHubByokConnectorProvider(providerId) !== undefined;
}

/**
 * Consumer-facing products that users can open and use directly on the provider's
 * own site/app. This is intentionally separate from API/BYOK eligibility.
 * Developer APIs, SDKs, infrastructure and self-hosted frameworks remain Directory.
 */
export const AI_HUB_DIRECT_USE_IDS = new Set<string>([
  "chatgpt", "kimi", "deepseek", "meta-ai", "qwen-chat", "agnes-ai", "doubao",
  "genspark", "manus", "canva", "adobe-firefly", "microsoft-designer",
  "gemini-image", "ideogram", "recraft", "leonardo", "veo", "runway", "kling",
  "luma", "pika", "hailuo", "pixverse", "magichour", "google-vids",
  "elevenlabs", "fish-audio", "suno", "udio", "mureka", "bolt-new", "lovable",
  "replit", "v0", "copilot", "cursor", "windsurf", "notebooklm", "gamma",
  "felo", "perplexity", "you", "duckduckgo", "zapier", "make",
]);

export type AIHubDirectoryStatus = "byok" | "direct-use" | "directory";

export function getAIHubDirectoryStatus(providerId: string): AIHubDirectoryStatus {
  if (isAiHubConnectorSetupAvailable(providerId)) return "byok";
  if (AI_HUB_DIRECT_USE_IDS.has(providerId)) return "direct-use";
  return "directory";
}
