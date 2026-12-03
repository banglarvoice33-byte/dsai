import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const read = (name: string) => readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8");
const storage = read("./userMcpServers.ts");
const routers = read("./routers.ts");

describe("MCP storage and router guards", () => {
  it("never selects secret columns when listing servers for the browser", () => {
    const start = storage.indexOf("export async function listUserMcpServers");
    const body = storage.slice(start, storage.indexOf("export async function addUserMcpServer"));
    expect(start).toBeGreaterThan(-1);
    expect(body).not.toContain("secret_ciphertext");
    expect(body).not.toContain("secret_nonce");
    expect(body).not.toContain("secret_key_id");
  });

  it("scopes every mutation by owner and caps servers per user", () => {
    expect(storage).toContain("export const MAX_MCP_SERVERS_PER_USER = 5;");
    expect((storage.match(/and user_id = \$\{userId\}/g) ?? []).length).toBeGreaterThanOrEqual(5);
    expect(storage).toContain("await consumeConnectorAttempt(userId);");
  });

  it("exposes the MCP router only to signed-in users", () => {
    const start = routers.indexOf("mcpServers: router({");
    const block = routers.slice(start, routers.indexOf("userConnectors: router({"));
    expect(start).toBeGreaterThan(-1);
    expect(block).not.toContain("publicProcedure");
    expect(block.match(/protectedProcedure/g)).toHaveLength(5);
    expect(block).toContain('authType: z.enum(["none", "api_key"])');
    expect(block).toContain("toMcpTrpcError(error) ?? error");
  });
});
