import { createHash } from "node:crypto";
import postgres from "postgres";

export type AIProvider = "openrouter" | "xai" | "openai" | "anthropic" | "gemini" | "cloudflare" | "groq" | "deepseek" | "deepseek";

// Free-only mode must never fall back to a paid provider or model.
const FREE_ONLY_MODE = process.env.AI_FREE_ONLY_MODE === "true";
// Cloudflare Billing Read/Subscription access was unavailable during the 2026-11-16 audit.
// Keep Workers AI disabled in free-only routing until an operator verifies the account is
// on Workers Free (or otherwise confirms a hard no-billing boundary) and sets this flag.
const CLOUDFLARE_FREE_QUOTA_CONFIRMED = process.env.AI_CLOUDFLARE_FREE_QUOTA_CONFIRMED === "true";
// Gemini Free tier eligibility is project-specific. Never enable it from key presence alone.
const GEMINI_FREE_QUOTA_CONFIRMED = process.env.AI_GEMINI_FREE_QUOTA_CONFIRMED === "true";
const SECRET_NAMES: Record<AIProvider, string> = {
  openrouter: "OPENROUTER_API_KEY",
  xai: "XAI_API_KEY",
  openai: "OPENAI_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  gemini: "GEMINI_API_KEY",
  cloudflare: "CLOUDFLARE_API_TOKEN",
  groq: "GROQ_API_KEY",
};
const DEFAULT_MODELS: Record<AIProvider, string> = {
  openrouter: "openrouter/free",
  xai: "grok-3-mini",
  openai: "gpt-5.6-luna",
  deepseek: "deepseek-chat",
  anthropic: "claude-sonnet-5-5",
  // Gemini 3.8 Flash is listed in Google's Free tier; account and per-request privacy gates still apply.
  gemini: "gemini-3.8-flash",
  // Exact allowlist only. A generic @cf/* prefix is not a sufficient no-billing guarantee.
  cloudflare: "@cf/zai-org/glm-4.7-flash",
  groq: "openai/gpt-oss-120b",
};
let sqlClient: ReturnType<typeof postgres> | undefined;
function getSql() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("AI provider secrets are unavailable: database is not configured");
  if (!sqlClient) sqlClient = postgres(url, { max: 1, idle_timeout: 10, connect_timeout: 5, prepare: false, ssl: "require" });
  return sqlClient;
}
async function readVaultSecret(name: string): Promise<string | null> {
  const rows = await getSql()<{ decrypted_secret: string }[]>`select decrypted_secret from vault.decrypted_secrets where name = ${name} limit 1`;
  return rows[0]?.decrypted_secret || null;
}

const AI_REQUEST_WINDOW_MS = 10 * 60 * 1000;
const AI_REQUEST_MAX = 5;
const configuredByokRequestMax = Number(process.env.BYOK_REQUEST_MAX || 30);
const BYOK_REQUEST_MAX = Number.isInteger(configuredByokRequestMax) && configuredByokRequestMax >= 1 && configuredByokRequestMax <= 120 ? configuredByokRequestMax : 30;
const AI_RATE_LIMIT_RETENTION_MS = 24 * 60 * 60 * 1000;
let lastRateLimitCleanupAt = 0;

export const FREE_PROVIDER_QUOTAS = {
  // Match OpenRouter Free model's published 20 RPM / 50 RPD account ceiling.
  openrouter: { perMinute: 20, perDay: 50 },
  cloudflare: { perMinute: 5, perDay: 20 },
  // Conservative DSAI-wide cap, intentionally below typical Free-tier allowances.
  gemini: { perMinute: 5, perDay: 50 },
} as const;

const FREE_CLOUDFLARE_MODELS = new Set<string>(["@cf/zai-org/glm-4.7-flash"]);
const FREE_GEMINI_MODELS = new Set<string>(["gemini-3.8-flash", "gemini-3.1-flash-lite"]);

export function isCloudflareModelAllowedInFreeOnlyMode(model: string, freeOnlyMode = FREE_ONLY_MODE): boolean {
  return !freeOnlyMode || FREE_CLOUDFLARE_MODELS.has(model);
}

export function isGeminiModelAllowedInFreeOnlyMode(model: string, freeOnlyMode = FREE_ONLY_MODE): boolean {
  return !freeOnlyMode || FREE_GEMINI_MODELS.has(model);
}

/**
 * GLM-4.7-Flash can spend a small completion budget on hidden reasoning and
 * return no user-facing content. Keep default reasoning effort low and use the
 * current completion-token field so short Bengali chat requests still finish.
 */
export function buildCloudflareRequestBody(messages: AIMessage[], maxTokens = 1024) {
  return {
    messages,
    max_completion_tokens: Math.min(Math.max(maxTokens || 1024, 1), 2048),
    reasoning_effort: "low" as const,
    temperature: 0.2,
  };
}

/**
 * Account-wide sliding-window free-tier guard. The database function serializes
 * concurrent requests per provider and records the attempt before network I/O.
 * Failed attempts therefore consume the same conservative quota slot.
 */
async function consumeProviderQuota(provider: "openrouter" | "cloudflare" | "gemini"): Promise<void> {
  const limits = FREE_PROVIDER_QUOTAS[provider];
  const sql = getSql();
  const rows = await sql<{ allowed: boolean }[]>`
    SELECT private.consume_ai_provider_quota(
      ${provider},
      ${limits.perMinute},
      ${limits.perDay}
    ) AS allowed
  `;
  if (!rows[0]?.allowed) {
    throw Object.assign(new Error("provider_free_quota_exceeded"), {
      code: "AI_PROVIDER_QUOTA_EXCEEDED",
      status: 429,
      providerStatus: 429,
    });
  }
}

export function buildAIRequestRateLimit(identity: string, personalByok = false) {
  const normalized = identity.trim().slice(0, 256) || "unknown";
  const subjectHash = createHash("sha256").update(personalByok ? `byok:${normalized}` : normalized).digest("hex");
  return { subjectHash, maxRequests: personalByok ? BYOK_REQUEST_MAX : AI_REQUEST_MAX };
}

async function consumeAIRequest(identity: string, personalByok = false): Promise<void> {
  const { subjectHash, maxRequests } = buildAIRequestRateLimit(identity, personalByok);
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / AI_REQUEST_WINDOW_MS) * AI_REQUEST_WINDOW_MS);
  const sql = getSql();
  const rows = await sql<{ request_count: number }[]>`
    insert into public.ai_provider_rate_limits (subject_hash, window_start, request_count)
    values (${subjectHash}, ${windowStart}, 1)
    on conflict (subject_hash, window_start)
    do update set request_count = public.ai_provider_rate_limits.request_count + 1
    where public.ai_provider_rate_limits.request_count < ${maxRequests}
    returning request_count
  `;
  if (!rows.length) {
    throw Object.assign(new Error("ai_rate_limit_exceeded"), { code: "AI_RATE_LIMITED", status: 429 });
  }
  if (now - lastRateLimitCleanupAt > 60 * 60 * 1000) {
    lastRateLimitCleanupAt = now;
    try {
      await sql`delete from public.ai_provider_rate_limits where window_start < ${new Date(now - AI_RATE_LIMIT_RETENTION_MS)}`;
    } catch {
      // Expired quota cleanup is best-effort; it must not block a valid request.
    }
  }
}
export type OpenRouterFreeModel = {
  id: string;
  name: string;
  contextLength: number | null;
};

/**
 * Accept only explicit :free text-in/text-out models whose input and output
 * token prices are both exactly zero. Missing pricing or modality metadata
 * fails closed; a model's marketing label is never treated as proof of cost.
 */
export function parseOpenRouterFreeModelCatalog(payload: unknown): OpenRouterFreeModel[] {
  if (!payload || typeof payload !== "object" || !Array.isArray((payload as { data?: unknown }).data)) return [];
  const rows = (payload as { data: unknown[] }).data;
  const models: OpenRouterFreeModel[] = [];
  for (const value of rows) {
    if (!value || typeof value !== "object") continue;
    const row = value as {
      id?: unknown;
      name?: unknown;
      context_length?: unknown;
      pricing?: { prompt?: unknown; completion?: unknown };
      architecture?: { modality?: unknown; input_modalities?: unknown; output_modalities?: unknown };
    };
    if (typeof row.id !== "string" || row.id.length > 160 || !row.id.endsWith(":free")) continue;
    const price = (item: unknown) => {
      if (typeof item === "number") return item;
      if (typeof item === "string" && item.trim()) return Number(item);
      return Number.NaN;
    };
    if (price(row.pricing?.prompt) !== 0 || price(row.pricing?.completion) !== 0) continue;

    const architecture = row.architecture;
    const modality = typeof architecture?.modality === "string" ? architecture.modality : "";
    const input = Array.isArray(architecture?.input_modalities) ? architecture.input_modalities : [];
    const output = Array.isArray(architecture?.output_modalities) ? architecture.output_modalities : [];
    const modalityParts = modality.split("->");
    const hasTextInput = input.includes("text") || modalityParts[0]?.split("+").includes("text") === true;
    // WorkDesk's current composer is text-only; reject image/audio/video output models.
    const hasTextOutput = output.length > 0
      ? output.length === 1 && output[0] === "text"
      : modalityParts[1] === "text";
    if (!hasTextInput || !hasTextOutput) continue;

    const name = typeof row.name === "string" && row.name.trim() ? row.name.trim().slice(0, 120) : row.id;
    const contextLength = Number.isSafeInteger(row.context_length) && Number(row.context_length) > 0
      ? Number(row.context_length)
      : null;
    models.push({ id: row.id, name, contextLength });
  }
  return models.sort((a, b) => a.name.localeCompare(b.name));
}

let openRouterFreeModelCache: { expiresAt: number; models: OpenRouterFreeModel[] } | null = null;
let openRouterFreeModelRequest: Promise<OpenRouterFreeModel[]> | null = null;

/** Public OpenRouter catalogue; short cache prevents per-render upstream requests. */
export async function getOpenRouterFreeModels(): Promise<OpenRouterFreeModel[]> {
  if (openRouterFreeModelCache && openRouterFreeModelCache.expiresAt > Date.now()) {
    return openRouterFreeModelCache.models;
  }
  if (openRouterFreeModelRequest) return openRouterFreeModelRequest;

  openRouterFreeModelRequest = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new Error("openrouter_catalog_timeout")), 5_000);
    try {
      const response = await fetch("https://openrouter.ai/api/v1/models", {
        method: "GET",
        headers: { accept: "application/json" },
        redirect: "error",
        signal: controller.signal,
      });
      if (!response.ok) {
        throw Object.assign(new Error("openrouter_catalog_unavailable"), {
          code: "OPENROUTER_CATALOG_UNAVAILABLE",
          status: 503,
        });
      }
      const payload = await readBoundedProviderJson(response, 2_000_000);
      const models = parseOpenRouterFreeModelCatalog(payload);
      if (models.length === 0) {
        throw Object.assign(new Error("openrouter_free_catalog_empty"), {
          code: "OPENROUTER_CATALOG_UNAVAILABLE",
          status: 503,
        });
      }
      openRouterFreeModelCache = { expiresAt: Date.now() + 5 * 60_000, models };
      return models;
    } catch (error) {
      if (controller.signal.aborted) {
        throw Object.assign(new Error("openrouter_catalog_timeout"), {
          code: "OPENROUTER_CATALOG_UNAVAILABLE",
          status: 503,
        });
      }
      if (typeof error === "object" && error !== null
        && "code" in error && (error as { code?: string }).code === "OPENROUTER_CATALOG_UNAVAILABLE") {
        throw error;
      }
      // Do not forward upstream payloads or parser details through tRPC errors.
      throw Object.assign(new Error("openrouter_catalog_unavailable"), {
        code: "OPENROUTER_CATALOG_UNAVAILABLE",
        status: 503,
      });
    } finally {
      clearTimeout(timeout);
      openRouterFreeModelRequest = null;
    }
  })();
  return openRouterFreeModelRequest;
}

export async function isOpenRouterFreeModelAllowed(modelId: string): Promise<boolean> {
  if (!modelId || modelId.length > 160 || !modelId.endsWith(":free")) return false;
  const models = await getOpenRouterFreeModels();
  return models.some(model => model.id === modelId);
}

export async function getAIProviderStatus() {
  const result = {} as Record<AIProvider, { configured: boolean; enabled: boolean; model: string }>;
  for (const provider of Object.keys(SECRET_NAMES) as AIProvider[]) {
    let configured = false;
    try { configured = Boolean(await readVaultSecret(SECRET_NAMES[provider])); } catch { configured = false; }
    if (provider === "cloudflare") {
      try { configured = configured && Boolean(await readVaultSecret("CLOUDFLARE_ACCOUNT_ID")); } catch { configured = false; }
    }
    result[provider] = {
      configured,
      enabled: process.env.AI_PROVIDERS_ENABLED === "true" && configured && isProviderAllowedInFreeOnlyMode(provider),
      model: FREE_ONLY_MODE && (provider === "openrouter" || provider === "gemini" || provider === "cloudflare") ? DEFAULT_MODELS[provider] : (process.env[`AI_MODEL_${provider.toUpperCase()}`] || DEFAULT_MODELS[provider]),
    };
  }
  return result;
}
function endpoint(provider: AIProvider) {
  if (provider === "openrouter") return "https://openrouter.ai/api/v1/chat/completions";
  if (provider === "xai") return "https://api.x.ai/v1/chat/completions";
  if (provider === "openai") return "https://api.openai.com/v1/chat/completions";
  if ((provider as string) === "deepseek") return "https://api.deepseek.com/chat/completions";
  if ((provider as string) === "deepseek") return "https://api.deepseek.com/chat/completions";
  if (provider === "anthropic") return "https://api.anthropic.com/v1/messages";
  if (provider === "groq") return "https://api.groq.com/openai/v1/chat/completions";
  return "";
}
export function resolveProviderModel(provider: AIProvider, requestedModel: string, responseModel: unknown): string {
  // OpenRouter reports the concrete upstream model selected by its free router.
  if (provider === "openrouter" && typeof responseModel === "string" && responseModel.trim()) {
    return responseModel.trim();
  }
  return requestedModel;
}

export type AIMessage = { role: "system" | "user" | "assistant"; content: string };

/** Fail before spending quota or network work when the owning operation is cancelled. */
export function throwIfRequestAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw Object.assign(new Error("request_aborted"), { code: "REQUEST_ABORTED" });
  }
}
export type AICompletionInput = {
  provider: AIProvider;
  /** Exact, server-catalogue-validated OpenRouter :free model ID. */
  model?: string;
  messages: AIMessage[];
  maxTokens?: number;
  requestIdentity?: string;
  responseFormat?: { type: "json_object" };
  timeoutMs?: number;
  /** Owner-scoped key decrypted only on the server for an explicitly selected connector. */
  apiKeyOverride?: string;
  /** Abort in-flight provider I/O when the owning WorkDesk task is cancelled. */
  signal?: AbortSignal;
};

/**
 * Free-only mode allows providers with an explicitly constrained free-route policy.
 * Cloudflare is constrained to an exact model allowlist, never a generic @cf/* prefix.
 * Gemini additionally requires account-level Free-tier confirmation and per-request user consent.
 */
export function isProviderAllowedInFreeOnlyMode(
  provider: AIProvider,
  freeOnlyMode = FREE_ONLY_MODE,
  cloudflareFreeQuotaConfirmed = CLOUDFLARE_FREE_QUOTA_CONFIRMED,
  geminiFreeQuotaConfirmed = GEMINI_FREE_QUOTA_CONFIRMED,
): boolean {
  if (provider === "openai" || provider === "anthropic" || provider === "groq" || provider === "deepseek") return false;
  return !freeOnlyMode
    || provider === "openrouter"
    || (provider === "cloudflare" && cloudflareFreeQuotaConfirmed)
    || (provider === "gemini" && geminiFreeQuotaConfirmed);
}

/**
 * In free-only mode every attempted provider is on the explicit free allowlist,
 * so a failure at one provider must not prevent trying the next free provider.
 * In normal mode preserve the existing stop-on-most-client-errors behavior.
 */
export function shouldContinueProviderFallback(providerStatus: number | null, freeOnlyMode = FREE_ONLY_MODE): boolean {
  if (freeOnlyMode) return true;
  return !(providerStatus !== null && providerStatus >= 400 && providerStatus < 500
    && ![401, 403, 408, 409, 429].includes(providerStatus));
}


async function readBoundedProviderJson(response: Response, maxBytes = 512_000): Promise<unknown> {
  if (!response.body) throw Object.assign(new Error("provider_empty_response"), { code: "PROVIDER_EMPTY_RESPONSE", status: 502 });
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw Object.assign(new Error("provider_response_too_large"), { code: "PROVIDER_RESPONSE_TOO_LARGE", status: 502 });
      }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("provider_invalid_response"), { code: "PROVIDER_INVALID_RESPONSE", status: 502 }); }
}
/** DSAI-wide provider quota is reserved for platform-owned credentials, never personal BYOK. */
export function shouldConsumeSharedProviderQuota(provider: AIProvider, hasUserKey: boolean, freeOnlyMode = FREE_ONLY_MODE): boolean {
  return !hasUserKey && freeOnlyMode && (provider === "openrouter" || provider === "cloudflare" || provider === "gemini");
}
/** Normalize upstream attribution metadata without trusting provider-controlled display strings. */
export function normalizeProviderAttributionText(value: unknown, maxLength = 160): string | null {
  if (typeof value !== "string" || !Number.isInteger(maxLength) || maxLength < 1 || maxLength > 256) return null;
  const normalized = value.normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g, " ").trim().replace(/\s+/g, " ");
  return normalized ? Array.from(normalized).slice(0, maxLength).join("") : null;
}

export type ProviderReportedUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  providerCostUsd: number | null;
};

/** Accept only numeric usage reported by the provider; never estimate tokens or cost. */
export function normalizeProviderReportedUsage(provider: AIProvider, payload: unknown): ProviderReportedUsage | null {
  if (!payload || typeof payload !== "object") return null;
  const response = payload as {
    usage?: Record<string, unknown>;
    usageMetadata?: Record<string, unknown>;
  };
  const usage = provider === "gemini" ? response.usageMetadata : response.usage;
  if (!usage || typeof usage !== "object") return null;

  const count = (...values: unknown[]) => {
    for (const value of values) {
      const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
      if (Number.isSafeInteger(parsed) && parsed >= 0) return parsed;
    }
    return null;
  };
  const cost = (...values: unknown[]) => {
    for (const value of values) {
      const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
    return null;
  };
  const normalized: ProviderReportedUsage = {
    inputTokens: count(usage.prompt_tokens, usage.promptTokenCount, usage.input_tokens, usage.inputTokenCount),
    outputTokens: count(usage.completion_tokens, usage.candidatesTokenCount, usage.output_tokens, usage.outputTokenCount),
    totalTokens: count(usage.total_tokens, usage.totalTokenCount),
    // OpenRouter returns provider-reported inference cost in USD. Other adapters
    // remain NULL unless their response explicitly exposes a comparable value.
    providerCostUsd: provider === "openrouter" ? cost(usage.cost, usage.total_cost) : null,
  };
  return Object.values(normalized).some(value => value !== null) ? normalized : null;
}

export async function runAIProvider(input: AICompletionInput, options: { skipRateLimit?: boolean; skipProviderQuota?: boolean } = {}) {
  throwIfRequestAborted(input.signal);
  if (process.env.AI_PROVIDERS_ENABLED !== "true") throw Object.assign(new Error("ai_providers_disabled"), { code: "AI_PROVIDERS_DISABLED", status: 503 });
  if (input.model && input.provider !== "openrouter") {
    throw Object.assign(new Error("model_selection_requires_openrouter"), { code: "MODEL_NOT_ALLOWED", status: 400 });
  }
  // A client-supplied model ID is never trusted; validate it before quota/network work.
  if (input.model && !(await isOpenRouterFreeModelAllowed(input.model))) {
    throw Object.assign(new Error("openrouter_model_not_in_verified_free_catalog"), { code: "MODEL_NOT_ALLOWED", status: 400 });
  }
  const personalByokProvider = Boolean(input.apiKeyOverride && ["gemini", "openai", "anthropic", "groq", "deepseek"].includes(input.provider));
  if (input.apiKeyOverride && input.provider !== "openrouter" && !personalByokProvider) throw Object.assign(new Error("personal_connector_provider_not_allowed"), { code: "PAID_PROVIDER_BLOCKED", status: 503 });
  if (!personalByokProvider && !isProviderAllowedInFreeOnlyMode(input.provider)) throw Object.assign(new Error("paid_provider_blocked_in_free_only_mode"), { code: "PAID_PROVIDER_BLOCKED", status: 503 });
  const key = input.apiKeyOverride !== undefined ? input.apiKeyOverride.trim() : await readVaultSecret(SECRET_NAMES[input.provider]);
  if (!key) throw Object.assign(new Error("provider_not_configured"), { code: "PROVIDER_NOT_CONFIGURED", status: 503 });
  const cloudflareAccountId = input.provider === "cloudflare" ? await readVaultSecret("CLOUDFLARE_ACCOUNT_ID") : null;
  if (input.provider === "cloudflare" && (!cloudflareAccountId || !/^[a-f0-9]{32}$/i.test(cloudflareAccountId))) {
    throw Object.assign(new Error("cloudflare_account_not_configured"), { code: "PROVIDER_NOT_CONFIGURED", status: 503 });
  }
  if (!options.skipRateLimit) await consumeAIRequest(input.requestIdentity || "system", Boolean(input.apiKeyOverride));
  // Shared provider quotas apply only to DSAI-owned credentials. Personal BYOK requests
  // use a separate, higher per-user abuse limit above, but never consume DSAI provider quota.
  if (input.provider === "openrouter" || input.provider === "cloudflare" || input.provider === "gemini") {
    if (!options.skipProviderQuota && shouldConsumeSharedProviderQuota(input.provider, Boolean(input.apiKeyOverride))) {
      await consumeProviderQuota(input.provider);
    }
  }
  // BYOK Gemini model selection is server-controlled and constrained to an explicit allowlist; paid GPT/Claude model IDs are server-selected.
  const byokGeminiModels = new Set((process.env.BYOK_GEMINI_MODELS || "gemini-3.8-flash,gemini-3.5-flash-lite").split(",").map(value => value.trim()).filter(Boolean));
  const byokGeminiModel = process.env.BYOK_GEMINI_MODEL || "gemini-3.8-flash";
  const model = input.provider === "openrouter" && input.model ? input.model : personalByokProvider && input.provider === "gemini"
    ? byokGeminiModel
    : personalByokProvider
      ? DEFAULT_MODELS[input.provider]
      : input.apiKeyOverride && input.provider === "openrouter"
        ? "openrouter/free"
        : FREE_ONLY_MODE
        ? DEFAULT_MODELS[input.provider]
        : (process.env[`AI_MODEL_${input.provider.toUpperCase()}`] || DEFAULT_MODELS[input.provider]);
  if (personalByokProvider && input.provider === "gemini" && !byokGeminiModels.has(model)) {
    throw Object.assign(new Error("gemini_model_not_on_byok_allowlist"), { code: "MODEL_NOT_ALLOWED", status: 400 });
  }
  if (!personalByokProvider && input.provider === "gemini" && !isGeminiModelAllowedInFreeOnlyMode(model)) {
    throw Object.assign(new Error("gemini_model_not_on_free_only_allowlist"), { code: "PAID_PROVIDER_BLOCKED", status: 503 });
  }
  if (input.provider === "cloudflare" && !isCloudflareModelAllowedInFreeOnlyMode(model)) {
    throw Object.assign(new Error("cloudflare_model_not_on_free_only_allowlist"), { code: "PAID_PROVIDER_BLOCKED", status: 503 });
  }
  throwIfRequestAborted(input.signal);
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(input.signal?.reason);
  input.signal?.addEventListener("abort", abortFromCaller, { once: true });
  // Close the race between the initial check and listener registration.
  if (input.signal?.aborted) abortFromCaller();
  const requestTimeoutMs = Math.min(Math.max(input.timeoutMs ?? 30_000, 1_000), 30_000);
  const timer = setTimeout(() => controller.abort(new Error("provider_timeout")), requestTimeoutMs);
  let providerRequestStarted = false;
  try {
    const url = input.provider === "gemini"
      ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
      : input.provider === "cloudflare"
        ? `https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/ai/run/${model}`
        : endpoint(input.provider);
    const body = input.provider === "gemini"
      ? { contents: input.messages.filter(m => m.role !== "system").map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })), systemInstruction: input.messages.find(m => m.role === "system") ? { parts: [{ text: input.messages.find(m => m.role === "system")!.content }] } : undefined, generationConfig: { maxOutputTokens: Math.min(Math.max(input.maxTokens || 1024, 1), 4096), ...(input.responseFormat ? { responseMimeType: "application/json" } : {}) } }
      : input.provider === "cloudflare"
        ? buildCloudflareRequestBody(input.messages, input.maxTokens)
        : input.provider === "openai" || input.provider === "deepseek"
          ? { model, messages: input.messages, max_completion_tokens: Math.min(Math.max(input.maxTokens || 1024, 1), 4096), ...(input.responseFormat ? { response_format: input.responseFormat } : {}), stream: false }
          : input.provider === "anthropic"
          ? { model, system: input.messages.find(message => message.role === "system")?.content, messages: input.messages.filter(message => message.role !== "system").map(message => ({ role: message.role, content: message.content })), max_tokens: Math.min(Math.max(input.maxTokens || 1024, 1), 4096), stream: false }
          : {
              model,
              messages: input.messages,
              max_tokens: Math.min(Math.max(input.maxTokens || 1024, 1), 4096),
              ...(input.responseFormat ? { response_format: input.responseFormat } : {}),
              ...(input.provider === "openrouter" ? { usage: { include: true } } : {}),
              stream: false,
            };
    providerRequestStarted = true;
    const response = await fetch(url, {
      method: "POST", redirect: "error", signal: controller.signal,
      headers: input.provider === "gemini" ? { "content-type": "application/json", "x-goog-api-key": key } : input.provider === "anthropic" ? { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" } : { authorization: `Bearer ${key}`, "content-type": "application/json", ...(input.provider === "openrouter" ? { "HTTP-Referer": process.env.APP_PUBLIC_URL || "https://dsai-hub.vercel.app", "X-Title": "DSAI" } : {}) },
      body: JSON.stringify(body),
    });
    const payload = await readBoundedProviderJson(response) as any;
    if (!response.ok) throw Object.assign(new Error("provider_request_failed"), { code: "PROVIDER_REQUEST_FAILED", status: 502, providerStatus: response.status });
    const text = input.provider === "gemini"
      ? payload.candidates?.[0]?.content?.parts?.filter((part: any) => part?.thought !== true).map((p: any) => p.text || "").join("")
      : input.provider === "cloudflare"
        ? (payload.result?.response || payload.result?.choices?.[0]?.message?.content)
        : input.provider === "anthropic"
          ? payload.content?.filter((part: any) => part?.type === "text").map((part: any) => part.text || "").join("")
          : payload.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text) throw Object.assign(new Error("provider_empty_response"), { code: "PROVIDER_EMPTY_RESPONSE", status: 502 });
    return {
      provider: input.provider,
      upstreamProvider: input.provider === "openrouter" ? normalizeProviderAttributionText(payload.provider, 80) : null,
      providerRequestId: input.provider === "openrouter" ? normalizeProviderAttributionText(payload.id, 160) : null,
      model: resolveProviderModel(input.provider, model, payload.model),
      text,
      usage: normalizeProviderReportedUsage(input.provider, payload),
    };
  } catch (error) {
    // Before fetch starts, failure is known not to have reached the provider. Once
    // fetch begins, timeout/transport failures have an ambiguous charge outcome.
    const chargeStatus = providerRequestStarted ? "unknown" as const : "not_submitted" as const;
    if (controller.signal.aborted) {
      throw Object.assign(new Error("provider_timeout_charge_status_unknown"), {
        code: "PROVIDER_TIMEOUT",
        status: 504,
        chargeStatus,
        providerRequestStarted,
      });
    }
    const safeError = error instanceof Error ? error : new Error("provider_request_failed");
    Object.assign(safeError, { chargeStatus, providerRequestStarted });
    throw safeError;
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", abortFromCaller);
  }
}

export function buildAIProviderFallbackOrder(options: {
  freeOnlyMode: boolean;
  geminiFreeQuotaConfirmed: boolean;
  cloudflareFreeQuotaConfirmed: boolean;
  allowGemini?: boolean;
  preferredProvider?: AIProvider;
}): AIProvider[] {
  if (options.freeOnlyMode) {
    return [
      "openrouter",
      ...(options.geminiFreeQuotaConfirmed && options.allowGemini === true ? ["gemini" as const] : []),
      ...(options.cloudflareFreeQuotaConfirmed ? ["cloudflare" as const] : []),
    ];
  }
  const preferredProvider = options.preferredProvider && options.preferredProvider !== "openai" && options.preferredProvider !== "anthropic" && options.preferredProvider !== "groq"
    ? options.preferredProvider
    : "openrouter";
  return Array.from(new Set<AIProvider>([
    preferredProvider,
    "openrouter",
    "cloudflare",
    "xai",
    "gemini",
  ]));
}

/**
 * Optional ordered OpenRouter ":free" model preference for the DSAI-funded route, read from
 * FREE_ROUTE_OPENROUTER_MODELS (comma separated). Without it the account-level "openrouter/free"
 * router picks a different model on every request, which makes Bengali quality inconsistent.
 * At most two pinned models are tried, then the default router as the final attempt.
 */
export function buildOpenRouterModelAttempts(raw: string | undefined, maxPinned = 2): Array<string | undefined> {
  const pinned: string[] = [];
  for (const candidate of (raw ?? "").split(",")) {
    const id = candidate.trim();
    if (id.length > 0 && id.length <= 160 && /^[A-Za-z0-9._~/-]+:free$/.test(id) && !pinned.includes(id)) pinned.push(id);
    if (pinned.length >= maxPinned) break;
  }
  return [...pinned, undefined];
}

export const AI_PROVIDER_FALLBACK_TOTAL_TIMEOUT_MS = 45_000;

export type AIProviderFailureClass =
  | "not_configured"
  | "model_not_allowed"
  | "rate_limited"
  | "auth_rejected"
  | "timeout"
  | "model_unavailable"
  | "upstream_unavailable"
  | "empty_response"
  | "providers_disabled"
  | "timeout_budget_exhausted"
  | "provider_error";

export type AIProviderFailureReason = {
  provider: AIProvider;
  reason: AIProviderFailureClass;
  code: string;
  providerStatus: number | null;
  requestStarted: boolean;
};

/** Return a safe per-attempt timeout while preserving one overall fallback budget. */
export function resolveAIProviderAttemptTimeoutMs(remainingMs: number): number {
  if (!Number.isFinite(remainingMs) || remainingMs < 1_000) return 0;
  return Math.min(30_000, Math.floor(remainingMs));
}

const SAFE_PROVIDER_ERROR_CODES = new Set([
  "PROVIDER_NOT_CONFIGURED",
  "MODEL_NOT_ALLOWED",
  "PROVIDER_REQUEST_FAILED",
  "PROVIDER_TIMEOUT",
  "PROVIDER_EMPTY_RESPONSE",
  "AI_PROVIDERS_DISABLED",
  "AI_FALLBACK_BUDGET_EXHAUSTED",
]);

/** Classify provider failures without persisting upstream response text or user content. */
export function classifyAIProviderFailure(error: unknown): Omit<AIProviderFailureReason, "provider"> {
  const candidate = error && typeof error === "object"
    ? error as { code?: unknown; providerStatus?: unknown; name?: unknown; providerRequestStarted?: unknown }
    : {};
  const rawCode = typeof candidate.code === "string" ? candidate.code : "";
  const code = SAFE_PROVIDER_ERROR_CODES.has(rawCode) ? rawCode : "UNKNOWN_PROVIDER_ERROR";
  const rawStatus = Number(candidate.providerStatus);
  const providerStatus = Number.isInteger(rawStatus) && rawStatus >= 100 && rawStatus <= 599 ? rawStatus : null;
  const requestStarted = candidate.providerRequestStarted === true;
  let reason: AIProviderFailureClass = "provider_error";

  if (code === "PROVIDER_NOT_CONFIGURED") reason = "not_configured";
  else if (code === "MODEL_NOT_ALLOWED") reason = "model_not_allowed";
  else if (code === "AI_PROVIDERS_DISABLED") reason = "providers_disabled";
  else if (code === "AI_FALLBACK_BUDGET_EXHAUSTED") reason = "timeout_budget_exhausted";
  else if (code === "PROVIDER_TIMEOUT" || candidate.name === "AbortError") reason = "timeout";
  else if (code === "PROVIDER_EMPTY_RESPONSE") reason = "empty_response";
  else if (code === "PROVIDER_REQUEST_FAILED" && providerStatus === 429) reason = "rate_limited";
  else if (code === "PROVIDER_REQUEST_FAILED" && (providerStatus === 401 || providerStatus === 403)) reason = "auth_rejected";
  else if (code === "PROVIDER_REQUEST_FAILED" && providerStatus === 404) reason = "model_unavailable";
  else if (code === "PROVIDER_REQUEST_FAILED" && providerStatus !== null && providerStatus >= 500) reason = "upstream_unavailable";

  return { reason, code, providerStatus, requestStarted };
}

/** Retry only model-scoped or transient upstream failures on the verified-free model lane. */
export function shouldRetryOpenRouterModelAttempt(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; providerStatus?: unknown };
  if (candidate.code === "MODEL_NOT_ALLOWED") return true;
  if (candidate.code !== "PROVIDER_REQUEST_FAILED") return false;
  const status = typeof candidate.providerStatus === "number" ? candidate.providerStatus : Number.NaN;
  return status === 404 || status === 408 || (status >= 500 && status <= 599);
}

export async function runAIProviderWithFallback(input: Omit<AICompletionInput, "provider"> & { preferredProvider?: AIProvider; allowGemini?: boolean }) {
  throwIfRequestAborted(input.signal);
  if (process.env.AI_PROVIDERS_ENABLED !== "true") throw Object.assign(new Error("ai_providers_disabled"), { code: "AI_PROVIDERS_DISABLED", status: 503 });
  await consumeAIRequest(input.requestIdentity || "system");
  const preferred = input.preferredProvider ?? "openrouter";
  const order = buildAIProviderFallbackOrder({
    freeOnlyMode: FREE_ONLY_MODE,
    geminiFreeQuotaConfirmed: GEMINI_FREE_QUOTA_CONFIRMED,
    cloudflareFreeQuotaConfirmed: CLOUDFLARE_FREE_QUOTA_CONFIRMED,
    allowGemini: input.allowGemini,
    preferredProvider: preferred,
  });
  const requestedBudget = Number.isFinite(input.timeoutMs) ? Number(input.timeoutMs) : AI_PROVIDER_FALLBACK_TOTAL_TIMEOUT_MS;
  const totalBudgetMs = Math.min(Math.max(requestedBudget, 1_000), AI_PROVIDER_FALLBACK_TOTAL_TIMEOUT_MS);
  const deadline = Date.now() + totalBudgetMs;
  const nextAttemptTimeoutMs = () => resolveAIProviderAttemptTimeoutMs(deadline - Date.now());
  const failures: AIProviderFailureReason[] = [];
  let providerRequestStarted = false;

  for (const provider of order) {
    const failuresBeforeProvider = failures.length;
    try {
      if (provider === "openrouter" && !input.model) {
        // The verified-free lane may try at most two pinned models plus the
        // dynamic free route, but every attempt shares one 45-second deadline.
        let lastError: unknown;
        let providerQuotaReserved = false;
        for (const model of buildOpenRouterModelAttempts(process.env.FREE_ROUTE_OPENROUTER_MODELS)) {
          const timeoutMs = nextAttemptTimeoutMs();
          if (timeoutMs === 0) break;
          try {
            return await runAIProvider(
              { ...input, provider, model, timeoutMs, requestIdentity: undefined },
              { skipRateLimit: true, skipProviderQuota: providerQuotaReserved },
            );
          } catch (attemptError) {
            const classified = classifyAIProviderFailure(attemptError);
            providerRequestStarted ||= classified.requestStarted;
            failures.push({ provider, ...classified });
            if (input.signal?.aborted || !shouldRetryOpenRouterModelAttempt(attemptError)) throw attemptError;
            // Only an upstream request reserves the shared quota. Local model
            // allowlist failures can safely advance without another reservation.
            if ((attemptError as { code?: string })?.code === "PROVIDER_REQUEST_FAILED") providerQuotaReserved = true;
            lastError = attemptError;
          }
        }
        if (lastError) throw lastError;
        throw Object.assign(new Error("ai_provider_fallback_budget_exhausted"), {
          code: "AI_FALLBACK_BUDGET_EXHAUSTED",
          providerRequestStarted,
          chargeStatus: providerRequestStarted ? "unknown" as const : "not_submitted" as const,
        });
      }

      const timeoutMs = nextAttemptTimeoutMs();
      if (timeoutMs === 0) {
        throw Object.assign(new Error("ai_provider_fallback_budget_exhausted"), {
          code: "AI_FALLBACK_BUDGET_EXHAUSTED",
          providerRequestStarted,
          chargeStatus: providerRequestStarted ? "unknown" as const : "not_submitted" as const,
        });
      }
      return await runAIProvider({ ...input, provider, timeoutMs, requestIdentity: undefined }, { skipRateLimit: true });
    } catch (error) {
      if (input.signal?.aborted) throw error;
      if (failures.length === failuresBeforeProvider) {
        const classified = classifyAIProviderFailure(error);
        providerRequestStarted ||= classified.requestStarted;
        failures.push({ provider, ...classified });
      }
      const status = typeof error === "object" && error !== null && "providerStatus" in error
        ? Number((error as { providerStatus?: unknown }).providerStatus)
        : null;
      if (!shouldContinueProviderFallback(status)) break;
    }
  }

  if (failures.length === 0) {
    failures.push({
      provider: preferred,
      reason: "timeout_budget_exhausted",
      code: "AI_FALLBACK_BUDGET_EXHAUSTED",
      providerStatus: null,
      requestStarted: false,
    });
  }
  throw Object.assign(new Error("ai_provider_fallback_failed"), {
    code: "AI_PROVIDER_FALLBACK_FAILED",
    status: 502,
    providerFailureReasons: failures.slice(0, 6),
    providerRequestStarted,
    chargeStatus: providerRequestStarted ? "unknown" as const : "not_submitted" as const,
  });
}

export async function getImageGenerationAdminStatus() {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const [rows, agnesKey, cloudflareAccount, cloudflareToken, textProviders] = await Promise.all([
    getSql().unsafe(
      "select " +
      "(select count(*)::int from public.image_generation_daily_users where usage_date = $1::date) as accounts_today, " +
      "(select coalesce(sum(successful_count), 0)::int from public.image_generation_daily_users where usage_date = $1::date) as images_today, " +
      "(select coalesce(sum(request_count), 0)::int from public.image_generation_usage where usage_date = $1::date) as requests_today, " +
      "(select count(*)::int from public.generated_images where status = 'completed' and (created_at at time zone 'Asia/Dhaka')::date = $1::date) as completed_images_today",
      [today],
    ),
    readVaultSecret("AGNES_API_KEY").catch(() => null),
    readVaultSecret("CLOUDFLARE_ACCOUNT_ID").catch(() => null),
    readVaultSecret("CLOUDFLARE_API_TOKEN").catch(() => null),
    getAIProviderStatus(),
  ]);
  const usage = rows[0] as unknown as { accounts_today: number | string; images_today: number | string; requests_today: number | string; completed_images_today: number | string } | undefined;
  return {
    usageDate: today,
    accountsToday: Number(usage?.accounts_today ?? 0),
    imagesToday: Number(usage?.images_today ?? 0),
    requestsToday: Number(usage?.requests_today ?? 0),
    completedImagesToday: Number(usage?.completed_images_today ?? 0),
    dailyAccountCap: 500,
    dailyImagesPerAccount: 2,
    providers: {
      openrouterForImages: Boolean(textProviders.openrouter.configured),
      openrouterImageModel: "recraft/recraft-v4.1-flash-v2:free",
      openrouterImageFreeModelRetiresOn: "2026-11-28",
      imagePaidFallback: false,
      agnesApiHubConfiguredButNotUsed: Boolean(agnesKey),
      cloudflareWorkersAIConfiguredButNotUsed: Boolean(cloudflareAccount && cloudflareToken),
      openrouterForTextAI: Boolean(textProviders.openrouter.enabled),
      xaiFallback: Boolean(textProviders.xai.enabled),
      geminiFallback: Boolean(textProviders.gemini.enabled),
      openaiFallback: Boolean(textProviders.openai.enabled),
    },
    healthCheck: "vault_credential_presence_only_image_endpoint_requires_explicit_zero_cost_usage",
  };
}
