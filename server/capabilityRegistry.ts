import { getAIProviderStatus } from "./aiProviders";

export type CapabilityState = "not_configured" | "blocked" | "configured_unverified";

export type CapabilitySnapshotItem = {
  id: string;
  state: CapabilityState;
  missingConfiguration: number;
  reason: string;
  activationRequires: string[];
};

type ProviderState = { configured: boolean; enabled: boolean; model: string };
type ProviderMap = Partial<Record<"openrouter" | "xai" | "openai" | "gemini" | "cloudflare", ProviderState>>;
type CapabilityEnvironment = Record<string, string | undefined>;

const definitions = [
  {
    id: "multi_model_chat",
    required: ["AI_PROVIDERS_ENABLED"],
    activationRequires: ["provider health check", "live model catalogue", "authenticated execution E2E"],
  },
  {
    id: "image_generation",
    required: ["DSAI_IMAGE_PROVIDER", "DSAI_IMAGE_ADAPTER_ENABLED"],
    activationRequires: ["server-side provider adapter", "image output validation", "private asset persistence", "authenticated E2E"],
  },
  {
    id: "reference_image_editing",
    required: ["DSAI_IMAGE_PROVIDER", "DSAI_IMAGE_REFERENCE_INPUT", "DSAI_IMAGE_ADAPTER_ENABLED"],
    activationRequires: ["reference-capable model", "owner-scoped source asset", "image-to-image E2E"],
  },
  {
    id: "document_ocr",
    required: ["DSAI_OCR_ENGINE", "DSAI_OCR_ADAPTER_ENABLED"],
    activationRequires: ["real OCR worker", "Bengali and mixed-script corpus tests", "page mapping E2E"],
  },
  {
    id: "document_rag",
    required: ["DSAI_EMBEDDING_PROVIDER", "DSAI_DOCUMENT_INGESTION_ENABLED", "DSAI_VECTOR_SEARCH_ENABLED"],
    activationRequires: ["durable ingestion worker", "verified multilingual embeddings", "page-aware citations", "cross-user isolation E2E"],
  },
  {
    id: "motion_graphics",
    required: ["DSAI_MOTION_RENDERER", "DSAI_MOTION_WORKER_ENABLED"],
    activationRequires: ["server-owned render worker", "MP4 encoding", "persisted job lifecycle", "download/playback E2E"],
  },
  {
    id: "ai_video_generation",
    required: ["DSAI_VIDEO_PROVIDER", "DSAI_VIDEO_WORKER_ENABLED"],
    activationRequires: ["real video-generation provider", "verified pricing/quota", "job polling/webhook", "output persistence E2E"],
  },
  {
    id: "credit_wallet",
    required: ["DSAI_WALLET_ENABLED", "DSAI_WALLET_LEDGER_READY"],
    activationRequires: ["atomic immutable ledger", "credit reservation/settlement", "concurrency and reconciliation tests"],
  },
  {
    id: "bangladesh_payments",
    required: ["DSAI_PAYMENT_PROVIDER", "DSAI_PAYMENTS_ENABLED", "DSAI_PAYMENT_WEBHOOK_VERIFICATION_ENABLED"],
    activationRequires: ["approved merchant account", "server-verified signed webhook/IPN", "idempotency/refund/reconciliation E2E"],
  },
] as const;

/**
 * Configuration is necessary but never sufficient to claim a capability is active.
 * This registry deliberately has no "active" state: only a real runtime verifier
 * plus authenticated acceptance evidence may promote a capability in a later change.
 */
export function buildCapabilitySnapshot(
  env: CapabilityEnvironment,
  providers: ProviderMap,
): CapabilitySnapshotItem[] {
  return definitions.map(definition => {
    if (definition.id === "multi_model_chat") {
      const configuredProviders = Object.values(providers).filter((provider): provider is ProviderState => Boolean(provider?.configured));
      const enabledProviders = configuredProviders.filter(provider => provider.enabled);
      const featureEnabled = env.AI_PROVIDERS_ENABLED?.trim() === "true";

      // Check the feature flag here as well as in getAIProviderStatus(). This keeps
      // the pure registry fail-closed even when called with stale or mocked provider data.
      if (!featureEnabled) {
        return {
          id: definition.id,
          state: configuredProviders.length > 0 ? "blocked" : "not_configured",
          missingConfiguration: 1,
          reason: "provider_feature_flag_disabled",
          activationRequires: [...definition.activationRequires],
        };
      }
      if (enabledProviders.length > 0) {
        return {
          id: definition.id,
          state: "configured_unverified",
          missingConfiguration: 0,
          reason: "provider_configured_runtime_acceptance_required",
          activationRequires: [...definition.activationRequires],
        };
      }
      return {
        id: definition.id,
        state: configuredProviders.length > 0 ? "blocked" : "not_configured",
        missingConfiguration: configuredProviders.length > 0 ? 1 : 2,
        reason: configuredProviders.length > 0 ? "provider_disabled_by_policy_or_feature_flag" : "no_provider_credentials_configured",
        activationRequires: [...definition.activationRequires],
      };
    }

    const missing = definition.required.filter(name => {
      const value = env[name]?.trim();
      const isBooleanSwitch = name.endsWith("_ENABLED") || name.endsWith("_READY")
        || name.endsWith("_INPUT") || name.endsWith("_SEARCH")
        || name.endsWith("_VERIFICATION_ENABLED");
      return !value || (isBooleanSwitch && value !== "true");
    });
    const state: CapabilityState = missing.length === definition.required.length
      ? "not_configured"
      : missing.length > 0
        ? "blocked"
        : "configured_unverified";
    return {
      id: definition.id,
      state,
      missingConfiguration: missing.length,
      reason: state === "not_configured"
        ? "configuration_missing"
        : state === "blocked"
          ? "partial_configuration"
          : "configuration_present_runtime_acceptance_required",
      activationRequires: [...definition.activationRequires],
    };
  });
}

/** Server-owned status endpoint; secret values are never returned to the caller. */
export async function getCapabilitySnapshot(): Promise<CapabilitySnapshotItem[]> {
  const providers = await getAIProviderStatus();
  return buildCapabilitySnapshot(process.env, providers);
}
