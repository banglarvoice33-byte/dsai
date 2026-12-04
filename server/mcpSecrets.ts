import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Encryption for API keys of user-supplied MCP servers (AES-256-GCM).
 * The additional authenticated data binds a ciphertext to one user and one server row, so a stored
 * secret cannot be copied to another row or user and still decrypt.
 */
export type McpSecretOwner = { userId: number; serverId: string };
export type EncryptedMcpSecret = { ciphertext: string; nonce: string; authTag: string; version: 2; keyId: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function additionalData(owner: McpSecretOwner): Buffer {
  if (!Number.isSafeInteger(owner.userId) || owner.userId <= 0 || !UUID_PATTERN.test(owner.serverId)) throw new Error("mcp_owner_invalid");
  return Buffer.from(JSON.stringify(["dsai-user-mcp-server", 1, owner.userId, owner.serverId.toLowerCase()]));
}

export function encryptMcpSecret(apiKey: string, key: Buffer, keyId: string, owner: McpSecretOwner): EncryptedMcpSecret {
  if (key.length !== 32) throw new Error("mcp_key_invalid");
  if (!KEY_ID_PATTERN.test(keyId)) throw new Error("mcp_key_id_invalid");
  if (typeof apiKey !== "string" || apiKey.length < 8 || apiKey.length > 4096) throw new Error("mcp_secret_invalid");
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(additionalData(owner));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify({ apiKey }), "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64"),
    nonce: nonce.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    version: 2,
    keyId,
  };
}

export function decryptMcpSecret(encrypted: Omit<EncryptedMcpSecret, "version" | "keyId"> & { version?: number }, key: Buffer, owner: McpSecretOwner): string {
  if (key.length !== 32) throw new Error("mcp_key_invalid");
  if (encrypted.version !== undefined && encrypted.version !== 2) throw new Error("mcp_secret_version_unsupported");
  const decode = (value: string) => {
    const bytes = Buffer.from(value, "base64");
    if (bytes.toString("base64") !== value) throw new Error("mcp_secret_invalid");
    return bytes;
  };
  const nonce = decode(encrypted.nonce);
  const authTag = decode(encrypted.authTag);
  const ciphertext = decode(encrypted.ciphertext);
  if (nonce.length !== 12 || authTag.length !== 16 || ciphertext.length === 0 || ciphertext.length > 16_384) throw new Error("mcp_secret_invalid");
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAAD(additionalData(owner));
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  try {
    const parsed = JSON.parse(plaintext.toString("utf8")) as { apiKey?: unknown };
    if (typeof parsed.apiKey !== "string" || parsed.apiKey.length < 8 || parsed.apiKey.length > 4096) throw new Error("mcp_secret_invalid");
    return parsed.apiKey;
  } catch {
    throw new Error("mcp_secret_invalid");
  } finally {
    plaintext.fill(0);
  }
}
