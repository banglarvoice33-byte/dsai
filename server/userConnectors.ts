import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import postgres from "postgres";

export const USER_CONNECTOR_PROVIDERS = ["openrouter", "gemini", "openai", "anthropic", "groq", "xai", "deepseek",
] as const;
export type UserConnectorProvider = (typeof USER_CONNECTOR_PROVIDERS)[number] | "deepseek";

type ConnectorSecret = { apiKey: string };
type ConnectorDefinition = {
  id: UserConnectorProvider;
  name: string;
  description: string;
  docsUrl: string;
  freeTier: "free-route" | "account-dependent" | "paid";
  freeTierNote: string;
  workDeskEnabled: boolean;
};

export const USER_CONNECTOR_CATALOG: ConnectorDefinition[] = [
  {
    id: "openrouter",
    name: "OpenRouter",
    description: "একটি API key দিয়ে OpenRouter-এর free model route ব্যবহার করুন",
    docsUrl: "https://openrouter.ai/docs",
    freeTier: "free-route",
    freeTierNote: "openrouter/free route; model availability ও provider rate limits পরিবর্তন হতে পারে",
    workDeskEnabled: true,
  },
  {
    id: "gemini",
    name: "Google Gemini API",
    description: "Google AI Studio API key যাচাই ও সংরক্ষণ করুন",
    docsUrl: "https://ai.google.dev/gemini-api/docs",
    freeTier: "account-dependent",
    freeTierNote: "নিজের Google AI Studio project-এর quota ও billing প্রযোজ্য; generation-এর আগে প্রতিবার ব্যবহারকারীর খরচ-সম্মতি আবশ্যক",
    workDeskEnabled: true,
  },
  {
    id: "openai",
    name: "OpenAI API",
    description: "নিজের OpenAI API project সংযুক্ত করুন",
    docsUrl: "https://platform.openai.com/docs",
    freeTier: "paid",
    freeTierNote: "API usage billable হতে পারে; ChatGPT consumer plan API credit নয়",
    workDeskEnabled: true,
  },
  {
    id: "anthropic",
    name: "Anthropic Claude API",
    description: "নিজের Anthropic API key সংযুক্ত করুন",
    docsUrl: "https://docs.anthropic.com",
    freeTier: "paid",
    freeTierNote: "API usage আপনার Anthropic account-এ billable হতে পারে; DSAI কোনো API খরচ বহন করে না",
    workDeskEnabled: true,
  },
  {
    id: "xai",
    name: "xAI API",
    description: "নিজের xAI API key সংযুক্ত করুন",
    docsUrl: "https://docs.x.ai",
    freeTier: "paid",
    freeTierNote: "API usage billable হতে পারে; Free-only WorkDesk execution-এ ব্যবহার করা হয় না",
    workDeskEnabled: false,
  },
  {
    id: "groq",
    name: "Groq API",
    description: "নিজের Groq API key দিয়ে GroqCloud মডেল ব্যবহার করুন",
    docsUrl: "https://console.groq.com/docs",
    freeTier: "account-dependent",
    freeTierNote: "Groq Free tier-এর rate limit প্রযোজ্য; Developer tier ও অতিরিক্ত ব্যবহার billable হতে পারে। প্রতি paid request-এ আলাদা সম্মতি আবশ্যক। ১৮ বছরের কম বয়সীরা Groq Cloud Services ব্যবহার করতে পারবেন না।",
    workDeskEnabled: true,
  },
];

let sqlClient: ReturnType<typeof postgres> | undefined;
export function getSql() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("connector_database_unavailable");
  if (!sqlClient) {
    sqlClient = postgres(url, {
      max: 1,
      idle_timeout: 10,
      connect_timeout: 5,
      prepare: false,
      ssl: "require",
    });
  }
  return sqlClient;
}

export function activeEncryptionKeyId(): string {
  const keyId = process.env.DSAI_CONNECTOR_ACTIVE_KEY_ID || "legacy";
  if (!/^[a-zA-Z0-9_]{1,40}$/.test(keyId)) throw Object.assign(new Error("connector_encryption_not_configured"), { code: "CONNECTOR_ENCRYPTION_NOT_CONFIGURED" });
  return keyId;
}

export function getEncryptionKey(keyId = activeEncryptionKeyId()): Buffer {
  if (!/^[a-zA-Z0-9_]{1,40}$/.test(keyId)) throw Object.assign(new Error("connector_encryption_not_configured"), { code: "CONNECTOR_ENCRYPTION_NOT_CONFIGURED" });
  const variableName = keyId === "legacy" ? "DSAI_CONNECTOR_ENCRYPTION_KEY" : `DSAI_CONNECTOR_ENCRYPTION_KEY_${keyId}`;
  const encoded = process.env[variableName];
  if (!encoded || !/^[a-f0-9]{64}$/i.test(encoded)) throw Object.assign(new Error("connector_encryption_not_configured"), { code: "CONNECTOR_ENCRYPTION_NOT_CONFIGURED" });
  const key = Buffer.from(encoded, "hex");
  if (key.length !== 32) { key.fill(0); throw Object.assign(new Error("connector_encryption_not_configured"), { code: "CONNECTOR_ENCRYPTION_NOT_CONFIGURED" }); }
  return key;
}

export type UserConnectorAuditAction = "add" | "validate" | "rotate" | "disconnect" | "test";

export function sanitizeConnectorAuditMetadata(metadata: Record<string, unknown>): Record<string, string | number | boolean> {
  const safe: Record<string, string | number | boolean> = {};
  if (typeof metadata.ok === "boolean") safe.ok = metadata.ok;
  if (typeof metadata.keyVersion === "number" && Number.isInteger(metadata.keyVersion) && metadata.keyVersion >= 1 && metadata.keyVersion <= 10) {
    safe.keyVersion = metadata.keyVersion;
  }
  if (typeof metadata.reason === "string" && /^[A-Z0-9_]{1,80}$/.test(metadata.reason)) {
    safe.reason = metadata.reason;
  }
  return safe;
}

/**
 * Append-only audit trail for connector key lifecycle events.
 * Never receives or stores plaintext key material.
 */
export async function logConnectorAudit(
  userId: number,
  provider: UserConnectorProvider | null,
  action: UserConnectorAuditAction,
  metadata: Record<string, unknown> = {},
) {
  try {
    await getSql()`
      insert into private.user_connector_audit_log (user_id, provider, action, metadata, created_at)
      values (${userId}, ${provider}, ${action}, ${JSON.stringify(sanitizeConnectorAuditMetadata(metadata))}::jsonb, now())
    `;
  } catch (error) {
    // Audit must never break the user flow; surface via server logs only.
    console.error("connector audit write failed", error instanceof Error ? error.message : "unknown");
  }
}

export type ConnectorOwner = { userId: number; provider: UserConnectorProvider };
type EncryptedConnectorSecret = { ciphertext: string; nonce: string; authTag: string; version?: 1 | 2; keyId?: string };

function connectorAAD(owner: ConnectorOwner): Buffer {
  if (!Number.isSafeInteger(owner.userId) || owner.userId <= 0 || !USER_CONNECTOR_PROVIDERS.includes(owner.provider)) throw new Error("connector_owner_invalid");
  return Buffer.from(JSON.stringify(["dsai-user-connector", 2, owner.userId, owner.provider]));
}

export function encryptConnectorSecret(value: ConnectorSecret, key = getEncryptionKey(), owner?: ConnectorOwner) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  if (owner) cipher.setAAD(connectorAAD(owner));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return {
    ciphertext: ciphertext.toString("base64"),
    nonce: nonce.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    version: owner ? 2 as const : 1 as const,
    keyId: owner ? activeEncryptionKeyId() : "legacy",
  };
}

export function decryptConnectorSecret(
  encrypted: EncryptedConnectorSecret,
  key = getEncryptionKey(encrypted.keyId ?? "legacy"),
  owner?: ConnectorOwner,
): ConnectorSecret {
  const decode = (value: string) => { const bytes = Buffer.from(value, "base64"); if (bytes.toString("base64") !== value) throw new Error("connector_secret_invalid"); return bytes; };
  const nonce = decode(encrypted.nonce);
  const authTag = decode(encrypted.authTag);
  const ciphertext = decode(encrypted.ciphertext);
  if (nonce.length !== 12 || authTag.length !== 16 || ciphertext.length > 16_384) throw new Error("connector_secret_invalid");
  const version = encrypted.version ?? 1;
  if (version !== 1 && version !== 2) throw new Error("connector_secret_version_unsupported");
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  if (version === 2) { if (!owner) throw new Error("connector_owner_required"); decipher.setAAD(connectorAAD(owner)); }
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  let parsed: ConnectorSecret;
  try { parsed = JSON.parse(plaintext.toString("utf8")) as ConnectorSecret; }
  catch { throw new Error("connector_secret_invalid"); }
  finally { plaintext.fill(0); }
  if (typeof parsed.apiKey !== "string" || parsed.apiKey.length < 12 || parsed.apiKey.length > 4096) {
    throw new Error("connector_secret_invalid");
  }
  return parsed;
}

export async function consumeConnectorAttempt(userId: number) {
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / 60_000) * 60_000);
  const rows = await getSql().unsafe(
    "insert into private.user_connector_rate_limits (user_id, window_start, request_count) values ($1, $2, 1) " +
    "on conflict (user_id, window_start) do update set request_count = private.user_connector_rate_limits.request_count + 1 " +
    "where private.user_connector_rate_limits.request_count < 5 returning request_count",
    [userId, windowStart],
  );
  if (!rows.length) {
    throw Object.assign(new Error("এক মিনিটে সর্বোচ্চ ৫ বার connector connect/test করা যাবে।"), { code: "TOO_MANY_REQUESTS" });
  }
  // Opportunistic bounded retention; cleanup failure never blocks a valid request.
  if (now % (60 * 60 * 1000) < 60_000) {
    try { await getSql().unsafe("delete from private.user_connector_rate_limits where window_start < $1", [new Date(now - 24 * 60 * 60 * 1000)]); }
    catch { /* best-effort cleanup */ }
  }
}
function connectorEndpoint(provider: UserConnectorProvider) {
  if (provider === "deepseek") return "https://api.deepseek.com/user/balance";

  switch (provider) {
    case "openrouter": return "https://openrouter.ai/api/v1/key";
    case "gemini": return "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1";
    case "openai": return "https://api.openai.com/v1/models";
    case "anthropic": return "https://api.anthropic.com/v1/models";
    case "xai": return "https://api.x.ai/v1/models";
    case "groq": return "https://api.groq.com/openai/v1/models";
  }
}

/** Uses metadata-only GET endpoints; no prompt, generation or billable inference is sent. */
export async function verifyConnectorCredential(
  provider: UserConnectorProvider,
  apiKey: string,
): Promise<{ ok: true } | { ok: false; code: string; message: string }> {
  if (provider === "deepseek") {
    const { verifyDeepSeekCredential } = await import("./providers/deepseek");
    return verifyDeepSeekCredential(apiKey);
  }

  const key = apiKey.trim();
  if (key.length < 12 || key.length > 4096) {
    return { ok: false, code: "INVALID_KEY_FORMAT", message: "API key-এর দৈর্ঘ্য বা format সঠিক নয়।" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(connectorEndpoint(provider), {
      method: "GET",
      headers: provider === "gemini"
        ? { "x-goog-api-key": key, accept: "application/json" }
        : provider === "anthropic"
          ? { "x-api-key": key, "anthropic-version": "2023-06-01", accept: "application/json" }
          : { authorization: `Bearer ${key}`, accept: "application/json" },
      signal: controller.signal,
      redirect: "error",
      cache: "no-store",
    });
    if (response.ok) return { ok: true };
    if (response.status === 401 || response.status === 403) {
      return { ok: false, code: "CREDENTIAL_REJECTED", message: "Provider key গ্রহণ করেনি। Key ও প্রয়োজনীয় permission যাচাই করুন।" };
    }
    if (response.status === 429) {
      return { ok: false, code: "PROVIDER_RATE_LIMITED", message: "Provider rate limit দিয়েছে। কিছুক্ষণ পর আবার পরীক্ষা করুন।" };
    }
    if (response.status >= 500) {
      return { ok: false, code: "PROVIDER_UNAVAILABLE", message: "Provider সাময়িকভাবে unavailable। পরে আবার চেষ্টা করুন।" };
    }
    return { ok: false, code: "PROVIDER_CHECK_FAILED", message: "Provider connection যাচাই করা যায়নি। Key permission ও provider documentation পরীক্ষা করুন।" };
  } catch (error) {
    const code = error instanceof Error && error.name === "AbortError" ? "PROVIDER_TIMEOUT" : "PROVIDER_NETWORK_ERROR";
    return {
      ok: false,
      code,
      message: code === "PROVIDER_TIMEOUT"
        ? "Provider response দিতে ৮ সেকেন্ডের বেশি সময় নিয়েছে।"
        : "Provider-এর সঙ্গে নিরাপদ সংযোগ স্থাপন করা যায়নি।",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function listUserConnectors(userId: number) {
  const rows = await getSql()<
    {
      provider: UserConnectorProvider;
      status: "connected" | "degraded";
      secret_hint: string;
      last_tested_at: Date | null;
      created_at: Date;
      updated_at: Date;
      last_error_code: string | null;
    }[]
  >`
    select provider, status, secret_hint, last_tested_at, created_at, updated_at, last_error_code
    from private.user_connector_credentials
    where user_id = ${userId}
    order by created_at desc
  `;
  const byProvider = new Map(rows.map(row => [row.provider, row]));
  return USER_CONNECTOR_CATALOG.map(definition => {
    const saved = byProvider.get(definition.id);
    return {
      ...definition,
      connected: Boolean(saved && saved.status === "connected"),
      status: saved?.status ?? "not_connected",
      keyHint: saved ? `•••• ${saved.secret_hint}` : null,
      lastTestedAt: saved?.last_tested_at ?? null,
      lastErrorCode: saved?.last_error_code ?? null,
    };
  });
}

/**
 * DSAI's Free-only policy permits user-supplied OpenRouter free-route credentials only.
 * Fail closed before any credential is sent to a provider or any rate-limit quota is used.
 */
export function isConnectorAllowedByFreeOnlyPolicy(provider: UserConnectorProvider): boolean {
  return provider === "openrouter";
}

export function isConnectorAllowedForWorkDesk(provider: UserConnectorProvider): boolean {
  return provider === "openrouter" || provider === "gemini" || provider === "openai" || provider === "anthropic" || provider === "groq";
}

export function assertConnectorAllowedByFreeOnlyPolicy(provider: UserConnectorProvider): void {
  if (!isConnectorAllowedByFreeOnlyPolicy(provider)) {
    throw Object.assign(new Error("এই API connector DSAI-এর Free-only নীতিতে অনুমোদিত নয়।"), { code: "PAID_PROVIDER_BLOCKED" });
  }
}

export function assertConnectorAllowedForWorkDesk(provider: UserConnectorProvider): void {
  if (!isConnectorAllowedForWorkDesk(provider)) {
    throw Object.assign(
      new Error("এই API connector DSAI-এর Free-only নীতিতে অনুমোদিত নয়।"),
      { code: "PAID_PROVIDER_BLOCKED" },
    );
  }
}

export async function connectUserConnector(
  userId: number,
  input: { provider: UserConnectorProvider; apiKey: string; ageConfirmed?: boolean },
) {
  // Groq Cloud Services require the account user to be 18+; collect an explicit attestation before API access.
  if (input.provider === "groq" && input.ageConfirmed !== true) throw Object.assign(new Error("groq_age_confirmation_required"), { code: "AGE_CONFIRMATION_REQUIRED" });
  // Enforce the product cost policy before credential verification or persistence.
  assertConnectorAllowedForWorkDesk(input.provider);
  // Fail before sending a credential to any provider if secure storage is unavailable.
  const storageKeyCheck = getEncryptionKey();
  storageKeyCheck.fill(0);
  await consumeConnectorAttempt(userId);
  const apiKey = input.apiKey.trim();
  const verification = await verifyConnectorCredential(input.provider, apiKey);
  if (!verification.ok) {
    await logConnectorAudit(userId, input.provider, "validate", { ok: false, reason: verification.code });
    throw Object.assign(new Error(verification.message), {
      code: "CONNECTOR_VERIFICATION_FAILED",
      reason: verification.code,
    });
  }
  await logConnectorAudit(userId, input.provider, "validate", { ok: true });
  const encryptionKey = getEncryptionKey();
  let encrypted: ReturnType<typeof encryptConnectorSecret>;
  try { encrypted = encryptConnectorSecret({ apiKey }, encryptionKey, { userId, provider: input.provider }); }
  finally { encryptionKey.fill(0); }
  const hint = apiKey.slice(-4);
  // Credential mutation and its audit event commit or roll back together.
  // A missing audit row must never be indistinguishable from a successful key rotation.
  await getSql().begin(async (tx) => {
    const rows = await tx<{ inserted: boolean }[]>`
      insert into private.user_connector_credentials
        (user_id, provider, secret_ciphertext, secret_nonce, secret_auth_tag,
         secret_version, secret_key_id, secret_hint, status, last_tested_at, last_error_code, updated_at)
      values
        (${userId}, ${input.provider}, ${encrypted.ciphertext}, ${encrypted.nonce},
         ${encrypted.authTag}, ${encrypted.version ?? 1}, ${encrypted.keyId ?? "legacy"}, ${hint}, 'connected', now(), null, now())
      on conflict (user_id, provider) do update set
        secret_ciphertext = excluded.secret_ciphertext,
        secret_nonce = excluded.secret_nonce,
        secret_auth_tag = excluded.secret_auth_tag,
        secret_version = excluded.secret_version,
        secret_key_id = excluded.secret_key_id,
        secret_hint = excluded.secret_hint,
        status = 'connected',
        last_tested_at = now(),
        last_error_code = null,
        updated_at = now()
      returning (xmax = 0) as inserted
    `;
    const inserted = rows[0]?.inserted === true;
    await tx`
      insert into private.user_connector_audit_log
        (user_id, provider, action, metadata, created_at)
      values (
        ${userId}, ${input.provider}, ${inserted ? "add" : "rotate"},
        ${JSON.stringify(sanitizeConnectorAuditMetadata({
          keyVersion: encrypted.version ?? 1,
          reason: inserted ? "NEW_CREDENTIAL" : "CREDENTIAL_REPLACED",
        }))}::jsonb, now()
      )
    `;
    return { inserted };
  });
  return { provider: input.provider, connected: true as const, keyHint: `•••• ${hint}` };
}

export async function testUserConnector(userId: number, provider: UserConnectorProvider, ageConfirmed = false) {
  if (provider === "groq" && ageConfirmed !== true) throw Object.assign(new Error("groq_age_confirmation_required"), { code: "AGE_CONFIRMATION_REQUIRED" });
  // Connector testing is metadata-only: it validates owner-owned keys without sending a generation request.
  assertConnectorAllowedForWorkDesk(provider);
  await consumeConnectorAttempt(userId);
  const rows = await getSql()<
    { secret_ciphertext: string; secret_nonce: string; secret_auth_tag: string; secret_version: number; secret_key_id: string }[]
  >`
    select secret_ciphertext, secret_nonce, secret_auth_tag, secret_version, secret_key_id
    from private.user_connector_credentials
    where user_id = ${userId} and provider = ${provider}
    limit 1
  `;
  const row = rows[0];
  if (!row) {
    throw Object.assign(new Error("connector_not_connected"), { code: "NOT_FOUND" });
  }
  let verification: Awaited<ReturnType<typeof verifyConnectorCredential>>;
  try {
    const decryptionKey = getEncryptionKey(row.secret_key_id);
    let secret: ConnectorSecret;
    try { secret = decryptConnectorSecret({
      ciphertext: row.secret_ciphertext,
      nonce: row.secret_nonce,
      authTag: row.secret_auth_tag,
      version: row.secret_version as 1 | 2,
    }, decryptionKey, { userId, provider }); }
    finally { decryptionKey.fill(0); }
    verification = await verifyConnectorCredential(provider, secret.apiKey);
  } catch {
    verification = { ok: false, code: "CONNECTOR_SECRET_UNREADABLE", message: "সংরক্ষিত credential decrypt করা যায়নি। নিরাপত্তার জন্য আবার Connect করুন।" };
  }
  await getSql()`
    update private.user_connector_credentials
    set status = ${verification.ok ? "connected" : "degraded"},
        last_tested_at = now(),
        last_error_code = ${verification.ok ? null : verification.code},
        updated_at = now()
    where user_id = ${userId} and provider = ${provider}
  `;
  return {
    provider,
    connected: verification.ok,
    status: verification.ok ? "connected" as const : "degraded" as const,
    code: verification.ok ? null : verification.code,
    message: verification.ok ? "Provider credential সফলভাবে যাচাই হয়েছে।" : verification.message,
  };
}

export async function disconnectUserConnector(userId: number, provider: UserConnectorProvider) {
  // Deletion and its audit event are atomic: no successful disconnect without a durable trail.
  const disconnected = await getSql().begin(async (tx) => {
    const result = await tx`
      delete from private.user_connector_credentials
      where user_id = ${userId} and provider = ${provider}
      returning provider
    `;
    if (result.length === 0) return false;
    await tx`
      insert into private.user_connector_audit_log
        (user_id, provider, action, metadata, created_at)
      values (${userId}, ${provider}, 'disconnect', '{}'::jsonb, now())
    `;
    return true;
  });
  return { provider, disconnected };
}

/**
 * Re-encrypt connector rows with the active key ID and owner-bound AAD.
 * Run manually during key rotation; this function never returns or logs plaintext secrets.
 */
export async function rotateUserConnectorCredentials(limit = 100) {
  const activeKeyId = activeEncryptionKeyId();
  const activeKeyCheck = getEncryptionKey(activeKeyId);
  activeKeyCheck.fill(0);
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 1000);
  const rows = await getSql()<Array<{
    id: string; user_id: number; provider: UserConnectorProvider;
    secret_ciphertext: string; secret_nonce: string; secret_auth_tag: string;
    secret_version: number; secret_key_id: string;
  }>>`
    select id, user_id, provider, secret_ciphertext, secret_nonce, secret_auth_tag, secret_version, secret_key_id
    from private.user_connector_credentials
    where secret_key_id <> ${activeKeyId} or secret_version <> 2
    order by updated_at asc
    limit ${safeLimit}
  `;
  let rotated = 0;
  let skipped = 0;
  let failed = 0;
  for (const row of rows) {
    if (row.secret_key_id === activeKeyId && row.secret_version === 2) { skipped += 1; continue; }
    try {
      const owner = { userId: row.user_id, provider: row.provider };
      const oldKey = getEncryptionKey(row.secret_key_id || "legacy");
      let secret: ConnectorSecret;
      try {
        secret = decryptConnectorSecret({ ciphertext: row.secret_ciphertext, nonce: row.secret_nonce, authTag: row.secret_auth_tag, version: row.secret_version as 1 | 2, keyId: row.secret_key_id }, oldKey, owner);
      } finally { oldKey.fill(0); }
      const newKey = getEncryptionKey(activeKeyId);
      let encrypted: ReturnType<typeof encryptConnectorSecret>;
      try { encrypted = encryptConnectorSecret(secret, newKey, owner); }
      finally { newKey.fill(0); }
      // Compare-and-swap update and audit insert share one transaction.
      // Concurrent rotations cannot overwrite a newer credential or leave an untracked re-encryption.
      const didRotate = await getSql().begin(async (tx) => {
        const updated = await tx`
          update private.user_connector_credentials
          set secret_ciphertext = ${encrypted.ciphertext},
              secret_nonce = ${encrypted.nonce},
              secret_auth_tag = ${encrypted.authTag},
              secret_version = 2,
              secret_key_id = ${encrypted.keyId},
              updated_at = now()
          where id = ${row.id}::uuid and secret_ciphertext = ${row.secret_ciphertext}
          returning id
        `;
        if (updated.length === 0) return false;
        await tx`
          insert into private.user_connector_audit_log
            (user_id, provider, action, metadata, created_at)
          values (
            ${row.user_id}, ${row.provider}, 'rotate',
            ${JSON.stringify(sanitizeConnectorAuditMetadata({ keyVersion: 2, reason: "ENCRYPTION_KEY_ROTATED" }))}::jsonb,
            now()
          )
        `;
        return true;
      });
      if (didRotate) rotated += 1;
      else skipped += 1;
    } catch {
      failed += 1;
    }
  }
  return { scanned: rows.length, rotated, skipped, failed, activeKeyId };
}
/** Returns an owner-scoped personal connector credential; never a platform secret. */
export async function getUserWorkDeskConnectorKey(userId: number, provider: "openrouter" | "gemini" | "openai" | "anthropic" | "groq" | "deepseek"): Promise<string> {
  if (!["openrouter", "gemini", "openai", "anthropic", "groq"].includes(provider)) {
    throw Object.assign(new Error("connector_not_allowed_for_workdesk"), {
      code: "PAID_PROVIDER_BLOCKED",
    });
  }
  const rows = await getSql()<
    { secret_ciphertext: string; secret_nonce: string; secret_auth_tag: string; secret_version: number; secret_key_id: string }[]
  >`
    select secret_ciphertext, secret_nonce, secret_auth_tag, secret_version, secret_key_id
    from private.user_connector_credentials
    where user_id = ${userId} and provider = ${provider} and status = 'connected'
    limit 1
  `;
  const row = rows[0];
  if (!row) {
    throw Object.assign(new Error("connector_not_connected"), { code: "CONNECTOR_NOT_CONNECTED" });
  }
  const decryptionKey = getEncryptionKey(row.secret_key_id);
  try {
    return decryptConnectorSecret({
      ciphertext: row.secret_ciphertext,
      nonce: row.secret_nonce,
      authTag: row.secret_auth_tag,
      version: row.secret_version as 1 | 2,
      keyId: row.secret_key_id,
    }, decryptionKey, { userId, provider }).apiKey;
  } finally { decryptionKey.fill(0); }
}
