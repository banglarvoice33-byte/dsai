import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
  decryptConnectorSecret,
  encryptConnectorSecret,
  USER_CONNECTOR_CATALOG,
  verifyConnectorCredential,
  connectUserConnector,
  testUserConnector,
  sanitizeConnectorAuditMetadata,
  assertConnectorAllowedByFreeOnlyPolicy,
  isConnectorAllowedByFreeOnlyPolicy,
  isConnectorAllowedForWorkDesk,
} from "./userConnectors";

const testKey = Buffer.alloc(32, 7);
const byokMigration = readFileSync(new URL("../supabase/migrations/20261202003000_dsai_openai_anthropic_byok.sql", import.meta.url), "utf8");
const mistralMigration = readFileSync(new URL("../supabase/migrations/20261202020000_dsai_mistral_byok.sql", import.meta.url), "utf8");

describe("user connector security", () => {
  it("whitelists connector audit metadata and drops credential-like fields", () => {
    expect(sanitizeConnectorAuditMetadata({
      ok: true,
      keyVersion: 2,
      reason: "CREDENTIAL_REJECTED",
      apiKey: "must-never-be-persisted",
      token: "must-never-be-persisted",
      password: "must-never-be-persisted",
    })).toEqual({ ok: true, keyVersion: 2, reason: "CREDENTIAL_REJECTED" });
    expect(sanitizeConnectorAuditMetadata({ reason: "key leaked", keyVersion: 99 })).toEqual({});
  });

  it("encrypts credentials with authenticated AES-256-GCM and decrypts them", () => {
    const encrypted = encryptConnectorSecret({ apiKey: "test-fixture-api-key-not-real" }, testKey);
    expect(encrypted.ciphertext).not.toContain("test-fixture-api-key-not-real");
    expect(decryptConnectorSecret(encrypted, testKey)).toEqual({ apiKey: "test-fixture-api-key-not-real" });
  });

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptConnectorSecret({ apiKey: "test-fixture-api-key-not-real" }, testKey);
    expect(() => decryptConnectorSecret({ ...encrypted, ciphertext: Buffer.from("tampered").toString("base64") }, testKey)).toThrow();
  });

  it("does not label paid APIs as free or allow them in WorkDesk free route", () => {
    const openrouter = USER_CONNECTOR_CATALOG.find(item => item.id === "openrouter");
    const openai = USER_CONNECTOR_CATALOG.find(item => item.id === "openai");
    expect(openrouter?.workDeskEnabled).toBe(true);
    expect(openai?.freeTier).toBe("paid");
    expect(openai?.workDeskEnabled).toBe(true);
    expect(USER_CONNECTOR_CATALOG.find(item => item.id === "anthropic")?.workDeskEnabled).toBe(true);
    expect(USER_CONNECTOR_CATALOG.find(item => item.id === "groq")?.workDeskEnabled).toBe(true);
    expect(USER_CONNECTOR_CATALOG.find(item => item.id === "mistral")?.freeTier).toBe("paid");
    expect(USER_CONNECTOR_CATALOG.find(item => item.id === "mistral")?.workDeskEnabled).toBe(true);
  });


  it("allows credential setup only for the explicit OpenRouter free route", () => {
    expect(isConnectorAllowedByFreeOnlyPolicy("openrouter")).toBe(true);
    for (const provider of ["gemini", "openai", "anthropic", "groq", "mistral", "xai"] as const) {
      expect(isConnectorAllowedByFreeOnlyPolicy(provider)).toBe(false);
      expect(() => assertConnectorAllowedByFreeOnlyPolicy(provider)).toThrowError(
        expect.objectContaining({ code: "PAID_PROVIDER_BLOCKED" }),
      );
    }
  });

  it("binds version-2 ciphertext to the exact user and provider while retaining legacy version-1 compatibility", () => {
    const owner = { userId: 42, provider: "gemini" as const };
    const encrypted = encryptConnectorSecret({ apiKey: "test-fixture-gemini-key-not-real" }, testKey, owner);
    expect(encrypted.version).toBe(2);
    expect(decryptConnectorSecret(encrypted, testKey, owner).apiKey).toBe("test-fixture-gemini-key-not-real");
    expect(() => decryptConnectorSecret(encrypted, testKey, { userId: 43, provider: "gemini" })).toThrow();
    expect(() => decryptConnectorSecret(encrypted, testKey, { userId: 42, provider: "openrouter" })).toThrow();
    const legacy = encryptConnectorSecret({ apiKey: "test-fixture-legacy-key-not-real" }, testKey);
    expect(legacy.version).toBe(1);
    expect(decryptConnectorSecret(legacy, testKey).apiKey).toBe("test-fixture-legacy-key-not-real");
  });

  it("stamps the active encryption key ID on new owner-bound envelopes", () => {
    vi.stubEnv("DSAI_CONNECTOR_ACTIVE_KEY_ID", "K2");
    const encrypted = encryptConnectorSecret({ apiKey: "test-fixture-rotated-key-not-real" }, testKey, { userId: 52, provider: "gemini" });
    expect(encrypted.keyId).toBe("K2");
    expect(decryptConnectorSecret(encrypted, testKey, { userId: 52, provider: "gemini" }).apiKey).toBe("test-fixture-rotated-key-not-real");
  });
  it("allows Gemini only as a WorkDesk BYOK connector, not as a DSAI free-provider connector", () => {
    expect(isConnectorAllowedByFreeOnlyPolicy("gemini")).toBe(false);
    expect(isConnectorAllowedForWorkDesk("gemini")).toBe(true);
    expect(isConnectorAllowedForWorkDesk("openrouter")).toBe(true);
    expect(isConnectorAllowedForWorkDesk("openai")).toBe(true);
    expect(isConnectorAllowedForWorkDesk("anthropic")).toBe(true);
    expect(isConnectorAllowedForWorkDesk("groq")).toBe(true);
    expect(isConnectorAllowedForWorkDesk("mistral")).toBe(true);
    expect(USER_CONNECTOR_CATALOG.find(item => item.id === "gemini")?.workDeskEnabled).toBe(true);
  });
  it("verifies Anthropic credentials with the Messages API key headers on a metadata-only endpoint", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    expect(await verifyConnectorCredential("anthropic", "test-fixture-anthropic-key-not-real")).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith("https://api.anthropic.com/v1/models", expect.objectContaining({ method: "GET", headers: expect.objectContaining({ "x-api-key": "test-fixture-anthropic-key-not-real", "anthropic-version": "2023-06-01" }) }));
    expect(fetchMock.mock.calls[0]?.[1]).not.toHaveProperty("body");
  });

  it("extends database allowlists and requires persisted consent for paid BYOK tasks", () => {
    expect(byokMigration).toContain("'openai', 'anthropic', 'groq'");
    expect(byokMigration).toContain("provider_consent_at IS NOT NULL");
    expect(byokMigration).toContain("provider_consent_at IS NULL");
    expect(mistralMigration).toContain("'mistral'");
    expect(mistralMigration).toContain("provider_consent_at IS NOT NULL");
  });


  it("verifies Groq credentials with a metadata-only models endpoint and bearer auth", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ object: "list", data: [] }), { status: 200 }));
    expect(await verifyConnectorCredential("groq", "test-fixture-groq-api-key-not-real")).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith("https://api.groq.com/openai/v1/models", expect.objectContaining({
      method: "GET",
      redirect: "error",
      headers: expect.objectContaining({ authorization: "Bearer test-fixture-groq-api-key-not-real" }),
    }));
    expect(fetchMock.mock.calls[0]?.[1]).not.toHaveProperty("body");
  });

  it("verifies Mistral credentials with a metadata-only models endpoint and bearer auth", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ object: "list", data: [] }), { status: 200 }));
    expect(await verifyConnectorCredential("mistral", "test-fixture-mistral-api-key-not-real")).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith("https://api.mistral.ai/v1/models", expect.objectContaining({
      method: "GET",
      redirect: "error",
      headers: expect.objectContaining({ authorization: "Bearer test-fixture-mistral-api-key-not-real" }),
    }));
    expect(fetchMock.mock.calls[0]?.[1]).not.toHaveProperty("body");
  });

  it("requires an 18+ attestation before Groq credential verification or API access", async () => {
    await expect(connectUserConnector(42, { provider: "groq", apiKey: "test-fixture-groq-api-key-not-real" }))
      .rejects.toMatchObject({ code: "AGE_CONFIRMATION_REQUIRED" });
    await expect(testUserConnector(42, "groq"))
      .rejects.toMatchObject({ code: "AGE_CONFIRMATION_REQUIRED" });
  });

  it("validates key format before contacting provider", async () => {
    const result = await verifyConnectorCredential("openrouter", "short");
    expect(result).toMatchObject({ ok: false, code: "INVALID_KEY_FORMAT" });
  });

  it("verifies Gemini credentials with a metadata-only GET and never sends a generation prompt", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    const result = await verifyConnectorCredential("gemini", "test-fixture-gemini-key-not-real");
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
      expect.objectContaining({ method: "GET", redirect: "error", headers: expect.objectContaining({ "x-goog-api-key": "test-fixture-gemini-key-not-real" }) }),
    );
    expect(fetchMock.mock.calls[0]?.[1]).not.toHaveProperty("body");
  });
  it("uses a non-generation metadata request and reports invalid credentials safely", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 401 }));
    const result = await verifyConnectorCredential("openrouter", "test-fixture-api-key-not-real");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://openrouter.ai/api/v1/key",
      expect.objectContaining({ method: "GET", redirect: "error" }),
    );
    expect(result).toMatchObject({ ok: false, code: "CREDENTIAL_REJECTED" });
    expect(JSON.stringify(result)).not.toContain("test-fixture-api-key-not-real");
  });
});

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
