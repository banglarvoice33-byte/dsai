import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AI_HUB_BYOK_CONNECTOR_MAP,
  AI_HUB_CONNECTOR_SETUP_IDS,
  WORKDESK_APPROVED_BYOK_PROVIDER_IDS,
  isAiHubConnectorSetupAvailable,
} from "./aiHubCapabilities";

const serverSource = readFileSync(new URL("../server/userConnectors.ts", import.meta.url), "utf8");
const serverProviders = [...serverSource.match(/USER_CONNECTOR_PROVIDERS = \[([^\]]*)\]/)![1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
const workDeskEnabled = new Set(
  [...serverSource.matchAll(/id: "([a-z0-9-]+)",[\s\S]*?workDeskEnabled: (true|false)/g)]
    .filter(m => m[2] === "true")
    .map(m => m[1]),
);

describe("AI Hub connector setup capability", () => {
  it("maps every setup id to a server provider that is enabled for Work Desk", () => {
    expect([...AI_HUB_CONNECTOR_SETUP_IDS]).toEqual([...WORKDESK_APPROVED_BYOK_PROVIDER_IDS]);
    for (const hubId of AI_HUB_CONNECTOR_SETUP_IDS) {
      const serverId = AI_HUB_BYOK_CONNECTOR_MAP[hubId];
      expect(serverProviders, hubId).toContain(serverId);
      expect(workDeskEnabled.has(serverId), hubId).toBe(true);
    }
  });

  it.each(["openrouter", "gemini"])(
    "exposes Work Desk setup for approved provider %s",
    providerId => expect(isAiHubConnectorSetupAvailable(providerId)).toBe(true),
  );

  it.each(["openai", "openai-platform", "claude", "groq", "xai", "unknown-provider"])(
    "does not expose Work Desk setup for %s",
    providerId => expect(isAiHubConnectorSetupAvailable(providerId)).toBe(false),
  );
});
