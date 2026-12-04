import { describe, expect, it } from "vitest";
import { MCP_ALLOWED_PORTS, UnsafeMcpUrlError, isForbiddenIp, parseMcpServerUrl } from "./mcpSsrfGuard";

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    return error instanceof UnsafeMcpUrlError ? error.code : "other";
  }
  return undefined;
}

describe("MCP server address safety", () => {
  it("blocks private, loopback, link-local and metadata IPv4 ranges", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.5"]) {
      expect(isForbiddenIp(ip), ip).toBe(true);
    }
  });

  it("allows ordinary public IPv4 addresses and the edges next to blocked ranges", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "172.15.255.255", "172.32.0.1", "100.63.255.255", "100.128.0.1", "198.20.0.1"]) {
      expect(isForbiddenIp(ip), ip).toBe(false);
    }
  });

  it("blocks private and embedded-IPv4 forms of IPv6", () => {
    for (const ip of ["::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:10.0.0.1", "64:ff9b::1", "2001:db8::1", "2002:c0a8:101::1"]) {
      expect(isForbiddenIp(ip), ip).toBe(true);
    }
  });

  it("allows public IPv6 and IPv4-mapped public addresses", () => {
    expect(isForbiddenIp("2606:4700:4700::1111")).toBe(false);
    expect(isForbiddenIp("::ffff:8.8.8.8")).toBe(false);
  });

  it("treats unparseable addresses as forbidden", () => {
    for (const ip of ["", "abc", "1.2.3", "1.2.3.4.5", "256.1.1.1", "1:2:3"]) {
      expect(isForbiddenIp(ip), ip).toBe(true);
    }
  });

  it("accepts a normal https address and drops the fragment", () => {
    const url = parseMcpServerUrl("  https://mcp.example.com/v1/mcp#section ");
    expect(url.href).toBe("https://mcp.example.com/v1/mcp");
    expect(parseMcpServerUrl("https://tools.example.org:8443/mcp").port).toBe("8443");
    expect(MCP_ALLOWED_PORTS).toEqual([443, 8443]);
  });

  it("rejects unsafe or malformed addresses with a specific code", () => {
    expect(codeOf(() => parseMcpServerUrl(""))).toBe("invalid-url");
    expect(codeOf(() => parseMcpServerUrl("not a url"))).toBe("invalid-url");
    expect(codeOf(() => parseMcpServerUrl("http://mcp.example.com"))).toBe("https-required");
    expect(codeOf(() => parseMcpServerUrl("ftp://mcp.example.com"))).toBe("https-required");
    expect(codeOf(() => parseMcpServerUrl("https://user:pass@mcp.example.com"))).toBe("credentials-not-allowed");
    expect(codeOf(() => parseMcpServerUrl("https://127.0.0.1/mcp"))).toBe("ip-literal-not-allowed");
    expect(codeOf(() => parseMcpServerUrl("https://[::1]/mcp"))).toBe("ip-literal-not-allowed");
    expect(codeOf(() => parseMcpServerUrl("https://169.254.169.254/latest"))).toBe("ip-literal-not-allowed");
    expect(codeOf(() => parseMcpServerUrl("https://localhost/mcp"))).toBe("host-not-allowed");
    expect(codeOf(() => parseMcpServerUrl("https://intranet/mcp"))).toBe("host-not-allowed");
    expect(codeOf(() => parseMcpServerUrl("https://db.internal/mcp"))).toBe("host-not-allowed");
    expect(codeOf(() => parseMcpServerUrl("https://printer.local/mcp"))).toBe("host-not-allowed");
    expect(codeOf(() => parseMcpServerUrl("https://mcp.example.com:3000/mcp"))).toBe("port-not-allowed");
    expect(codeOf(() => parseMcpServerUrl("https://mcp.example.com/" + "a".repeat(2100)))).toBe("invalid-url");
  });

  it("normalises a trailing-dot host and rejects obfuscated numeric hosts", () => {
    expect(parseMcpServerUrl("https://mcp.example.com./x").hostname).toBe("mcp.example.com.");
    expect(codeOf(() => parseMcpServerUrl("https://2130706433/mcp"))).toBe("ip-literal-not-allowed");
    expect(codeOf(() => parseMcpServerUrl("https://0x7f.0.0.1/mcp"))).toBe("ip-literal-not-allowed");
  });
});
