import {
  getUserWorkDeskConnectorKey,
  type UserConnectorProvider,
} from "./userConnectors";

export const BYOK_WORKDESK_PROVIDERS = [
  "openrouter", "gemini", "openai", "anthropic", "groq", "deepseek",
] as const;

export type WorkDeskByokProvider = (typeof BYOK_WORKDESK_PROVIDERS)[number];

export async function getOptionalUserProviderKey(
  userId: number,
  provider: WorkDeskByokProvider,
): Promise<string | undefined> {
  try {
    return await getUserWorkDeskConnectorKey(userId, provider);
  } catch (error) {
    if ((error as any)?.code === "CONNECTOR_NOT_CONNECTED") return undefined;
    throw error;
  }
}
