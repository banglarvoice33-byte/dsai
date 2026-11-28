import { describe, expect, it } from "vitest";
import { buildCapabilitySnapshot } from "./capabilityRegistry";
import { appRouter } from "./routers";

const emptyProviders = {
  openrouter: { configured: false, enabled: false, model: "openrouter/free" },
  gemini: { configured: false, enabled: false, model: "gemini-3.8-flash" },
};

describe("fail-closed capability registry", () => {
  it("never reports a capability as active from configuration alone", () => {
    const result = buildCapabilitySnapshot({
      DSAI_IMAGE_PROVIDER: "example",
      DSAI_IMAGE_ADAPTER_ENABLED: "true",
    }, emptyProviders);
    const image = result.find(item => item.id === "image_generation");
    expect(image).toMatchObject({
      state: "configured_unverified",
      missingConfiguration: 0,
      reason: "configuration_present_runtime_acceptance_required",
    });
    expect(result.map(item => item.state)).not.toContain("active");
  });

  it("distinguishes absent configuration from partially configured capabilities", () => {
    const result = buildCapabilitySnapshot({
      DSAI_IMAGE_PROVIDER: "example",
      DSAI_IMAGE_ADAPTER_ENABLED: "false",
    }, emptyProviders);
    expect(result.find(item => item.id === "document_rag")?.state).toBe("not_configured");
    expect(result.find(item => item.id === "image_generation")).toMatchObject({
      state: "blocked",
      missingConfiguration: 1,
      reason: "partial_configuration",
    });
  });

  it("requires reference-image support separately from ordinary image generation", () => {
    const result = buildCapabilitySnapshot({
      DSAI_IMAGE_PROVIDER: "example",
      DSAI_IMAGE_ADAPTER_ENABLED: "true",
    }, emptyProviders);
    expect(result.find(item => item.id === "image_generation")?.state).toBe("configured_unverified");
    expect(result.find(item => item.id === "reference_image_editing")?.state).toBe("blocked");
  });

  it("requires every document RAG dependency before reporting configured", () => {
    const partial = buildCapabilitySnapshot({
      DSAI_EMBEDDING_PROVIDER: "bge-m3",
      DSAI_DOCUMENT_INGESTION_ENABLED: "true",
      DSAI_VECTOR_SEARCH_ENABLED: "false",
    }, emptyProviders);
    expect(partial.find(item => item.id === "document_rag")).toMatchObject({
      state: "blocked",
      missingConfiguration: 1,
    });
    const ready = buildCapabilitySnapshot({
      DSAI_EMBEDDING_PROVIDER: "bge-m3",
      DSAI_DOCUMENT_INGESTION_ENABLED: "true",
      DSAI_VECTOR_SEARCH_ENABLED: "true",
    }, emptyProviders);
    expect(ready.find(item => item.id === "document_rag")?.state).toBe("configured_unverified");
  });

  it("requires merchant and webhook verification configuration for payments", () => {
    const result = buildCapabilitySnapshot({
      DSAI_PAYMENT_PROVIDER: "approved-gateway",
      DSAI_PAYMENTS_ENABLED: "true",
      DSAI_PAYMENT_WEBHOOK_VERIFICATION_ENABLED: "false",
    }, emptyProviders);
    expect(result.find(item => item.id === "bangladesh_payments")).toMatchObject({
      state: "blocked",
      missingConfiguration: 1,
    });
  });

  it("requires an actually enabled provider and still labels it unverified", () => {
    const providers = {
      ...emptyProviders,
      openrouter: { configured: true, enabled: true, model: "openrouter/free" },
    };
    const result = buildCapabilitySnapshot({ AI_PROVIDERS_ENABLED: "true" }, providers);
    expect(result.find(item => item.id === "multi_model_chat")).toMatchObject({
      state: "configured_unverified",
      missingConfiguration: 0,
    });
  });

  it("fails closed when a stale provider snapshot says enabled but the global flag is off", () => {
    const providers = {
      ...emptyProviders,
      openrouter: { configured: true, enabled: true, model: "openrouter/free" },
    };
    const result = buildCapabilitySnapshot({ AI_PROVIDERS_ENABLED: "false" }, providers);
    expect(result.find(item => item.id === "multi_model_chat")).toMatchObject({
      state: "blocked",
      missingConfiguration: 1,
      reason: "provider_feature_flag_disabled",
    });
  });

  it("does not expose provider secrets or model metadata in the capability snapshot", () => {
    const result = buildCapabilitySnapshot({}, emptyProviders);
    expect(JSON.stringify(result)).not.toContain("API_KEY");
    expect(JSON.stringify(result)).not.toContain("openrouter/free");
  });
});

describe("capability snapshot authorization", () => {
  it("rejects unauthenticated callers before reading capability configuration", async () => {
    const caller = appRouter.createCaller({ req: {} as any, res: {} as any, user: null });
    await expect(caller.capabilities.snapshot()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
