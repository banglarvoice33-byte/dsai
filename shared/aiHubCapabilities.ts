/**
 * Only providers with a verified owner-scoped credential lifecycle and Work Desk
 * execution path may be advertised as BYOK-connectable in the public directory.
 * Catalog providers absent from this allowlist remain official-site directory entries.
 * Keep these aliases aligned with USER_CONNECTOR_PROVIDERS and workDeskEnabled.
 */
export const AI_HUB_BYOK_CONNECTOR_MAP = {
  openrouter: "openrouter",
  gemini: "gemini",
  "openai-platform": "openai",
  claude: "anthropic",
} as const;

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
