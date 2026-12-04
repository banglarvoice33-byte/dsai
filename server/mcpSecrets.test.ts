import { randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptMcpSecret, encryptMcpSecret } from "./mcpSecrets";

const key = randomBytes(32);
const owner = { userId: 7, serverId: randomUUID() };
const secret = randomBytes(18).toString("base64url");

describe("MCP secret encryption", () => {
  it("round-trips and stores nothing readable", () => {
    const sealed = encryptMcpSecret(secret, key, "k1", owner);
    expect(sealed.version).toBe(2);
    expect(sealed.keyId).toBe("k1");
    expect(sealed.nonce).toHaveLength(16);
    expect(sealed.authTag).toHaveLength(24);
    expect(JSON.stringify(sealed)).not.toContain(secret);
    expect(decryptMcpSecret(sealed, key, owner)).toBe(secret);
  });

  it("uses a fresh nonce for every encryption", () => {
    expect(encryptMcpSecret(secret, key, "k1", owner).nonce).not.toBe(encryptMcpSecret(secret, key, "k1", owner).nonce);
  });

  it("refuses to decrypt for another user, another server row, another key or tampered data", () => {
    const sealed = encryptMcpSecret(secret, key, "k1", owner);
    expect(() => decryptMcpSecret(sealed, key, { ...owner, userId: 8 })).toThrow();
    expect(() => decryptMcpSecret(sealed, key, { ...owner, serverId: randomUUID() })).toThrow();
    expect(() => decryptMcpSecret(sealed, randomBytes(32), owner)).toThrow();
    const flipped = Buffer.from(sealed.ciphertext, "base64");
    flipped[0] ^= 1;
    expect(() => decryptMcpSecret({ ...sealed, ciphertext: flipped.toString("base64") }, key, owner)).toThrow();
  });

  it("rejects malformed owners, keys, key ids and secrets", () => {
    expect(() => encryptMcpSecret(secret, key, "k1", { userId: 0, serverId: owner.serverId })).toThrow();
    expect(() => encryptMcpSecret(secret, key, "k1", { userId: 1, serverId: "not-a-uuid" })).toThrow();
    expect(() => encryptMcpSecret(secret, randomBytes(16), "k1", owner)).toThrow();
    expect(() => encryptMcpSecret(secret, key, "bad id!", owner)).toThrow();
    expect(() => encryptMcpSecret("short", key, "k1", owner)).toThrow();
    expect(() => decryptMcpSecret({ ciphertext: "AAAA", nonce: "AAAA", authTag: "AAAA" }, key, owner)).toThrow();
  });
});
