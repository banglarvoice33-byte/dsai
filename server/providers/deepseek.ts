// server/providers/deepseek.ts
//
// DeepSeek exposes an OpenAI-compatible /chat/completions endpoint, so we
// reuse the OpenAI message shape and only swap the base URL + model IDs.
//
// Verified reference (2025):
//   POST https://api.deepseek.com/chat/completions
//   Authorization: Bearer <DEEPSEEK_API_KEY>
//   models: "deepseek-chat" (V3), "deepseek-reasoner" (R1)
//   balance: GET https://api.deepseek.com/user/balance

export const DEEPSEEK_API_BASE = "https://api.deepseek.com";
export const DEEPSEEK_DEFAULT_MODEL =
  process.env.BYOK_DEEPSEEK_MODEL?.trim() || "deepseek-chat";

const ALLOWED_DEEPSEEK_MODELS: ReadonlySet<string> = new Set([
  "deepseek-chat",
  "deepseek-reasoner",
]);

export type DeepSeekMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type DeepSeekCompletionInput = {
  apiKey: string;
  messages: DeepSeekMessage[];
  maxTokens?: number;
  model?: string;
  signal?: AbortSignal;
};

export type DeepSeekCompletion = {
  content: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
};

function assertAllowedModel(model: string): void {
  if (!ALLOWED_DEEPSEEK_MODELS.has(model)) {
    throw Object.assign(new Error("deepseek_model_not_allowed"), {
      code: "MODEL_NOT_ALLOWED",
      model,
    });
  }
}

/**
 * One-shot chat completion. No streaming, no retries — the caller owns
 * retry/abort policy. Timeouts are enforced by the caller's AbortSignal,
 * or default to 60s here.
 */
export async function callDeepSeekChatCompletion(
  input: DeepSeekCompletionInput,
): Promise<DeepSeekCompletion> {
  const model = input.model?.trim() || DEEPSEEK_DEFAULT_MODEL;
  assertAllowedModel(model);

  const signal =
    input.signal ?? AbortSignal.timeout(60_000);

  let response: Response;
  try {
    response = await fetch(`${DEEPSEEK_API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: input.messages,
        max_tokens: input.maxTokens ?? 1200,
        stream: false,
      }),
      signal,
    });
  } catch (error) {
    if ((error as { name?: string }).name === "TimeoutError") {
      throw Object.assign(new Error("provider_timeout"), {
        code: "PROVIDER_TIMEOUT",
      });
    }
    throw Object.assign(new Error("provider_network_failed"), {
      code: "PROVIDER_REQUEST_FAILED",
    });
  }

  if (!response.ok) {
    // Read the body without leaking it upward; only the status matters to
    // the caller. Upstream bodies can contain account identifiers.
    await response.text().catch(() => "");
    throw Object.assign(new Error("provider_rejected_request"), {
      code: "PROVIDER_REQUEST_FAILED",
      status: response.status,
    });
  }

  const payload = (await response.json().catch(() => null)) as
    | {
        choices?: Array<{ message?: { content?: string } }>;
        model?: string;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      }
    | null;

  const content = payload?.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw Object.assign(new Error("provider_empty_response"), {
      code: "PROVIDER_EMPTY_RESPONSE",
    });
  }

  return {
    content,
    model: payload?.model ?? model,
    usage: payload?.usage
      ? {
          promptTokens: payload.usage.prompt_tokens ?? 0,
          completionTokens: payload.usage.completion_tokens ?? 0,
          totalTokens: payload.usage.total_tokens ?? 0,
        }
      : undefined,
  };
}

/**
 * Used by verifyConnectorCredential() to prove a user pasted a *real* key
 * without making a billable chat call. DeepSeek returns the account balance
 * on this endpoint for an authenticated key.
 */
export async function verifyDeepSeekCredential(
  apiKey: string,
  signal?: AbortSignal,
): Promise<{ ok: true }> {
  const response = await fetch(`${DEEPSEEK_API_BASE}/user/balance`, {
    method: "GET",
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: signal ?? AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw Object.assign(new Error("deepseek_key_invalid"), {
      code: "CONNECTOR_INVALID",
      status: response.status,
    });
  }

  return { ok: true };
}
