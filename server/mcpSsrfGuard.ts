import { lookup as dnsLookup } from "node:dns";
import { isIP } from "node:net";
import type { LookupFunction } from "node:net";

/**
 * Network safety for user-supplied remote MCP server addresses.
 *
 * A signed-in user may point DSAI at any URL, so every request made on their behalf
 * must be unable to reach private networks, cloud metadata endpoints or the server itself.
 * The checks run twice: once when the address is saved (parseMcpServerUrl) and again at
 * connection time (safeLookup), which closes the DNS-rebinding gap between the two.
 */

export const MCP_ALLOWED_PORTS: readonly number[] = [443, 8443];
export const MCP_URL_MAX_LENGTH = 2048;

export type UnsafeMcpUrlCode =
  | "invalid-url"
  | "https-required"
  | "credentials-not-allowed"
  | "ip-literal-not-allowed"
  | "host-not-allowed"
  | "port-not-allowed"
  | "blocked-address"
  | "dns-failed";

export class UnsafeMcpUrlError extends Error {
  code: UnsafeMcpUrlCode;
  constructor(code: UnsafeMcpUrlCode, message: string) {
    super(message);
    this.name = "UnsafeMcpUrlError";
    this.code = code;
  }
}

const BLOCKED_V4: ReadonlyArray<readonly [string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value;
}

function isForbiddenIpv4(ip: string): boolean {
  const value = ipv4ToInt(ip);
  if (value === null) return true;
  for (const [base, bits] of BLOCKED_V4) {
    const baseValue = ipv4ToInt(base) as number;
    const size = 2 ** (32 - bits);
    if (value >= baseValue && value < baseValue + size) return true;
  }
  return false;
}

function parseIpv6(ip: string): number[] | null {
  let text = ip.toLowerCase();
  const zone = text.indexOf("%");
  if (zone !== -1) text = text.slice(0, zone);
  let tail: number[] = [];
  const lastColon = text.lastIndexOf(":");
  if (lastColon !== -1 && text.slice(lastColon + 1).includes(".")) {
    const embedded = ipv4ToInt(text.slice(lastColon + 1));
    if (embedded === null) return null;
    tail = [Math.floor(embedded / 65536), embedded % 65536];
    text = text.slice(0, lastColon + 1) + "0:0";
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const toGroups = (chunk: string): number[] | null => {
    if (chunk === "") return [];
    const groups: number[] = [];
    for (const piece of chunk.split(":")) {
      if (!/^[0-9a-f]{1,4}$/.test(piece)) return null;
      groups.push(parseInt(piece, 16));
    }
    return groups;
  };
  const head = toGroups(halves[0]);
  if (head === null) return null;
  let groups: number[];
  if (halves.length === 2) {
    const rest = toGroups(halves[1]);
    if (rest === null) return null;
    const missing = 8 - head.length - rest.length;
    if (missing < 1) return null;
    groups = [...head, ...new Array<number>(missing).fill(0), ...rest];
  } else {
    groups = head;
  }
  if (groups.length !== 8) return null;
  if (tail.length === 2) {
    groups[6] = tail[0];
    groups[7] = tail[1];
  }
  return groups;
}

function isForbiddenIpv6(ip: string): boolean {
  const g = parseIpv6(ip);
  if (g === null) return true;
  const allZeroUntil = (n: number) => g.slice(0, n).every(value => value === 0);
  if (allZeroUntil(7) && (g[7] === 0 || g[7] === 1)) return true;
  if (allZeroUntil(5) && g[5] === 0xffff) {
    return isForbiddenIpv4(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`);
  }
  if (allZeroUntil(5) && g[5] === 0) return true;
  if ((g[0] & 0xfe00) === 0xfc00) return true;
  if ((g[0] & 0xffc0) === 0xfe80) return true;
  if ((g[0] & 0xffc0) === 0xfec0) return true;
  if ((g[0] & 0xff00) === 0xff00) return true;
  if (g[0] === 0x0064 && g[1] === 0xff9b) return true;
  if (g[0] === 0x2001 && (g[1] === 0x0db8 || g[1] === 0x0000)) return true;
  if (g[0] === 0x2002) return true;
  return false;
}

/** True when the address must never be contacted. Unparseable input is treated as forbidden. */
export function isForbiddenIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isForbiddenIpv4(ip);
  if (kind === 6) return isForbiddenIpv6(ip);
  return true;
}

/** Validate and normalise an MCP server address supplied by a user. */
export function parseMcpServerUrl(raw: string): URL {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text || text.length > MCP_URL_MAX_LENGTH) {
    throw new UnsafeMcpUrlError("invalid-url", "The server address is missing or too long.");
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new UnsafeMcpUrlError("invalid-url", "The server address is not a valid URL.");
  }
  if (url.protocol !== "https:") {
    throw new UnsafeMcpUrlError("https-required", "Only https:// server addresses are accepted.");
  }
  if (url.username || url.password) {
    throw new UnsafeMcpUrlError("credentials-not-allowed", "Do not put credentials inside the address.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
  if (isIP(host) !== 0) {
    throw new UnsafeMcpUrlError("ip-literal-not-allowed", "Use a domain name, not an IP address.");
  }
  const labels = host.split(".");
  const reserved = ["localhost", "local", "internal", "intranet", "lan", "home", "corp", "localdomain"];
  if (labels.length < 2 || reserved.includes(labels[labels.length - 1]) || host === "localhost") {
    throw new UnsafeMcpUrlError("host-not-allowed", "This host name is not allowed.");
  }
  const port = url.port === "" ? 443 : Number(url.port);
  if (!MCP_ALLOWED_PORTS.includes(port)) {
    throw new UnsafeMcpUrlError("port-not-allowed", "Only ports 443 and 8443 are accepted.");
  }
  url.hash = "";
  return url;
}

/**
 * DNS lookup for node:https `lookup` option. Resolves the host and refuses to connect when any
 * answer points at a forbidden address, so the check applies to the address actually used.
 */
export const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, "", 0);
      return;
    }
    if (!addresses.length || addresses.some(entry => isForbiddenIp(entry.address))) {
      callback(new UnsafeMcpUrlError("blocked-address", "The server resolves to a blocked address.") as NodeJS.ErrnoException, "", 0);
      return;
    }
    if (options.all) {
      callback(null, addresses);
      return;
    }
    callback(null, addresses[0].address, addresses[0].family);
  });
};
