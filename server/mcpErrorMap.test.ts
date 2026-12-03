import { TRPCError } from "@trpc/server";
import { describe, expect, it } from "vitest";
import { McpClientError } from "./mcpClient";
import { toMcpTrpcError } from "./mcpErrorMap";
import { UnsafeMcpUrlError } from "./mcpSsrfGuard";

describe("MCP error mapping", () => {
  it("turns unsafe addresses into specific Bengali bad-request errors", () => {
    const mapped = toMcpTrpcError(new UnsafeMcpUrlError("blocked-address", "x"));
    expect(mapped).toBeInstanceOf(TRPCError);
    expect(mapped?.code).toBe("BAD_REQUEST");
    expect(mapped?.message).toContain("নিরাপত্তার কারণে");
    expect(toMcpTrpcError(new UnsafeMcpUrlError("https-required", "x"))?.message).toContain("https://");
  });

  it("maps client failures without leaking server-provided text", () => {
    const mapped = toMcpTrpcError(new McpClientError("mcp-auth", "secret detail from server", 401));
    expect(mapped?.code).toBe("BAD_REQUEST");
    expect(mapped?.message).not.toContain("secret detail");
    expect(toMcpTrpcError(new McpClientError("mcp-timeout", "t"))?.message).toContain("সময়মতো");
  });

  it("maps storage-layer codes", () => {
    expect(toMcpTrpcError(Object.assign(new Error("x"), { code: "MCP_LIMIT_REACHED" }))?.code).toBe("FORBIDDEN");
    expect(toMcpTrpcError(Object.assign(new Error("x"), { code: "MCP_ALREADY_CONNECTED" }))?.code).toBe("CONFLICT");
    expect(toMcpTrpcError(Object.assign(new Error("x"), { code: "MCP_NOT_FOUND" }))?.code).toBe("NOT_FOUND");
    expect(toMcpTrpcError(Object.assign(new Error("এক মিনিটে সর্বোচ্চ ৫ বার"), { code: "TOO_MANY_REQUESTS" }))?.message).toContain("৫ বার");
    expect(toMcpTrpcError(Object.assign(new Error("x"), { code: "CONNECTOR_ENCRYPTION_NOT_CONFIGURED" }))?.code).toBe("PRECONDITION_FAILED");
  });

  it("leaves unknown errors alone", () => {
    expect(toMcpTrpcError(new Error("boom"))).toBeNull();
    expect(toMcpTrpcError(null)).toBeNull();
    const own = new TRPCError({ code: "FORBIDDEN", message: "m" });
    expect(toMcpTrpcError(own)).toBe(own);
  });
});
