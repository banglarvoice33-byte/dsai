import { createHash } from "node:crypto";
import { request as httpsRequest } from "node:https";
import { parseMcpServerUrl, safeLookup } from "./mcpSsrfGuard";

/**
 * Minimal, safety-first MCP client for user-supplied remote servers (Streamable HTTP).
 * Modern revision (2026-07-28): stateless, every request carries its metadata.
 * Legacy revisions (2025-03-26 .. 2025-11-25): initialize handshake and Mcp-Session-Id.
 * Everything a server returns is untrusted data.
 */
export const MCP_PROTOCOL_VERSION = "2026-07-28";
const LEGACY_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const CLIENT_INFO = { name: "DSAI", version: "1.0.0" };

export const MCP_MAX_TOOLS = 64;
export const MCP_MAX_TOOL_SCHEMA_BYTES = 16_384;
export const MCP_MAX_ARGUMENT_BYTES = 8_192;
export const MCP_TOOL_RESULT_MAX_CHARS = 4_000;
const MAX_LIST_PAGES = 5;
const RESPONSE_MAX_BYTES = 1_000_000;
const DEFAULT_TIMEOUT_MS = 15_000;
const TOOL_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/;
const HEADER_TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const SAFE_HEADER_VALUE = /^[\x21-\x7e](?:[\x20-\x7e]*[\x21-\x7e])?$/;
const API_KEY_PATTERN = /^[\x21-\x7e]{8,4096}$/;
const MODERN_ERROR_CODES = new Set([-32020, -32021, -32022]);

export type McpErrorCode =
  | "mcp-network" | "mcp-timeout" | "mcp-auth" | "mcp-http" | "mcp-protocol"
  | "mcp-too-large" | "mcp-redirect" | "mcp-bad-arguments";

export class McpClientError extends Error {
  code: McpErrorCode;
  status?: number;
  constructor(code: McpErrorCode, message: string, status?: number) {
    super(message);
    this.name = "McpClientError";
    this.code = code;
    this.status = status;
  }
}

type JsonRecord = Record<string, unknown>;
const isRecord = (value: unknown): value is JsonRecord => typeof value === "object" && value !== null && !Array.isArray(value);
const byteLength = (value: unknown) => Buffer.byteLength(JSON.stringify(value) ?? "", "utf8");

export type McpAuth = { type: "none" } | { type: "api_key"; apiKey: string };
export type McpTarget = { url: string; auth: McpAuth };
export type McpTool = { name: string; title?: string; description?: string; inputSchema: JsonRecord; outputSchema?: JsonRecord };
export type McpSendRequest = {
  method: "POST" | "DELETE";
  url: URL;
  headers: Record<string, string>;
  body?: string;
  expectId?: number;
  timeoutMs: number;
  maxBytes: number;
  signal?: AbortSignal;
};
export type McpSendResponse = { status: number; headers: Record<string, string>; body: string };
export type McpSend = (request: McpSendRequest) => Promise<McpSendResponse>;
export type McpDeps = { send?: McpSend; signal?: AbortSignal; timeoutMs?: number };

// ---------- SSE and JSON-RPC parsing ----------
export function parseSseMessages(text: string): unknown[] {
  const messages: unknown[] = [];
  for (const block of text.split(/\r\n\r\n|\n\n|\r\r/)) {
    const data: string[] = [];
    for (const line of block.split(/\r\n|\n|\r/)) {
      if (line.startsWith(":")) continue;
      if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    if (!data.length) continue;
    try { messages.push(JSON.parse(data.join("\n"))); } catch { /* an incomplete or malformed event is skipped */ }
  }
  return messages;
}

function isResponseFor(message: unknown, id: number): message is JsonRecord {
  return isRecord(message) && message.id === id && ("result" in message || "error" in message);
}

export function extractJsonRpcResponse(body: string, contentType: string, id: number): JsonRecord | undefined {
  if (/text\/event-stream/i.test(contentType)) return parseSseMessages(body).find((m): m is JsonRecord => isResponseFor(m, id));
  try {
    const parsed: unknown = JSON.parse(body);
    const list: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
    return list.find((m): m is JsonRecord => isResponseFor(m, id));
  } catch { return undefined; }
}

function parseErrorBody(body: string): { code: number; data?: unknown } | undefined {
  try {
    const parsed: unknown = JSON.parse(body);
    if (isRecord(parsed) && isRecord(parsed.error) && typeof parsed.error.code === "number") {
      return { code: parsed.error.code, data: parsed.error.data };
    }
  } catch { /* not JSON */ }
  return undefined;
}

// ---------- header mirroring (x-mcp-header) ----------
export function encodeHeaderValue(value: string): string {
  const looksLikeSentinel = value.startsWith("=?base64?") && value.endsWith("?=");
  if (value !== "" && SAFE_HEADER_VALUE.test(value) && !looksLikeSentinel) return value;
  return `=?base64?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function countKey(node: unknown, key: string, depth = 0): number {
  if (depth > 64) return 0;
  if (Array.isArray(node)) return node.reduce((sum: number, item) => sum + countKey(item, key, depth + 1), 0);
  if (!isRecord(node)) return 0;
  let total = key in node ? 1 : 0;
  for (const value of Object.values(node)) total += countKey(value, key, depth + 1);
  return total;
}

export type McpHeaderParam = { header: string; path: string[]; type: "string" | "integer" | "boolean" };

export function collectMcpHeaderParams(schema: unknown): { ok: true; params: McpHeaderParam[] } | { ok: false; reason: string } {
  const params: McpHeaderParam[] = [];
  const seen = new Set<string>();
  const walk = (node: unknown, path: string[]): string | null => {
    if (!isRecord(node) || !isRecord(node.properties)) return null;
    for (const [key, child] of Object.entries(node.properties)) {
      if (!isRecord(child)) continue;
      const annotation = child["x-mcp-header"];
      if (annotation !== undefined) {
        if (typeof annotation !== "string" || annotation === "") return "empty_name";
        if (!HEADER_TOKEN.test(annotation)) return "invalid_name";
        if (seen.has(annotation.toLowerCase())) return "duplicate_name";
        const type: unknown = child.type;
        if (type !== "string" && type !== "integer" && type !== "boolean") return "unsupported_type";
        seen.add(annotation.toLowerCase());
        params.push({ header: annotation, path: [...path, key], type: type as McpHeaderParam["type"] });
      }
      const nested = walk(child, [...path, key]);
      if (nested) return nested;
    }
    return null;
  };
  const problem = walk(schema, []);
  if (problem) return { ok: false, reason: problem };
  if (params.length !== countKey(schema, "x-mcp-header")) return { ok: false, reason: "not_statically_reachable" };
  return { ok: true, params };
}

export function buildParamHeaders(params: McpHeaderParam[], args: JsonRecord): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const param of params) {
    let value: unknown = args;
    for (const key of param.path) value = isRecord(value) ? value[key] : undefined;
    if (value === undefined || value === null) continue;
    let text: string;
    if (param.type === "string" && typeof value === "string") text = value;
    else if (param.type === "integer" && typeof value === "number" && Number.isSafeInteger(value)) text = String(value);
    else if (param.type === "boolean" && typeof value === "boolean") text = value ? "true" : "false";
    else throw new McpClientError("mcp-bad-arguments", `argument_type_mismatch:${param.path.join(".")}`);
    headers[`Mcp-Param-${param.header}`] = encodeHeaderValue(text);
  }
  return headers;
}

// ---------- tool definitions and results ----------
const clean = (value: unknown, max: number): string | undefined =>
  typeof value === "string" ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").slice(0, max) : undefined;

export function sanitizeMcpTool(raw: unknown): { ok: true; tool: McpTool } | { ok: false; name: string; reason: string } {
  if (!isRecord(raw)) return { ok: false, name: "", reason: "not_an_object" };
  const name = typeof raw.name === "string" ? raw.name : "";
  if (!TOOL_NAME_PATTERN.test(name)) return { ok: false, name: name.slice(0, 64), reason: "invalid_name" };
  const inputSchema = raw.inputSchema;
  if (!isRecord(inputSchema) || inputSchema.type !== "object") return { ok: false, name, reason: "invalid_input_schema" };
  if (byteLength(inputSchema) > MCP_MAX_TOOL_SCHEMA_BYTES) return { ok: false, name, reason: "schema_too_large" };
  const headers = collectMcpHeaderParams(inputSchema);
  if (!headers.ok) return { ok: false, name, reason: `invalid_x_mcp_header:${headers.reason}` };
  const tool: McpTool = { name, inputSchema };
  const title = clean(raw.title, 200);
  const description = clean(raw.description, 1000);
  if (title) tool.title = title;
  if (description) tool.description = description;
  if (isRecord(raw.outputSchema) && byteLength(raw.outputSchema) <= MCP_MAX_TOOL_SCHEMA_BYTES) tool.outputSchema = raw.outputSchema;
  return { ok: true, tool };
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isRecord(value)) return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}

export function summarizeToolResult(result: JsonRecord): { text: string; isError: boolean } {
  if (result.resultType === "input_required") {
    return { text: "The tool asked for additional input, which is not supported here.", isError: true };
  }
  const parts: string[] = [];
  if (Array.isArray(result.content)) {
    for (const item of result.content) {
      if (!isRecord(item)) continue;
      if (item.type === "text" && typeof item.text === "string") parts.push(item.text);
      else if (item.type === "resource_link") parts.push(`[link: ${clean(item.name, 100) ?? clean(item.uri, 200) ?? "resource"}]`);
      else if (item.type === "resource" && isRecord(item.resource) && typeof item.resource.text === "string") parts.push(item.resource.text);
      else if (typeof item.type === "string") parts.push(`[${clean(item.type, 20)} content omitted]`);
    }
  }
  if (!parts.length && result.structuredContent !== undefined) parts.push(JSON.stringify(result.structuredContent) ?? "");
  let text = (clean(parts.join("\n"), Number.MAX_SAFE_INTEGER) ?? "").trim();
  if (text.length > MCP_TOOL_RESULT_MAX_CHARS) text = `${text.slice(0, MCP_TOOL_RESULT_MAX_CHARS)}…[truncated]`;
  return { text, isError: result.isError === true };
}

// ---------- transport ----------
function networkError(error: unknown): Error {
  if (error instanceof Error && error.name === "UnsafeMcpUrlError") return error;
  const code = typeof (error as { code?: unknown })?.code === "string" ? (error as { code: string }).code : "network_error";
  return new McpClientError("mcp-network", code);
}

export const defaultMcpSend: McpSend = request => new Promise((resolve, reject) => {
  let settled = false;
  const finish = (action: () => void) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    request.signal?.removeEventListener("abort", onAbort);
    action();
  };
  const payload = request.body === undefined ? undefined : Buffer.from(request.body, "utf8");
  const req = httpsRequest({
    method: request.method,
    hostname: request.url.hostname,
    port: request.url.port || 443,
    path: request.url.pathname + request.url.search,
    headers: { ...request.headers, ...(payload ? { "Content-Length": String(payload.length) } : {}) },
    lookup: safeLookup,
  }, res => {
    const chunks: Buffer[] = [];
    let size = 0;
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(res.headers)) headers[name.toLowerCase()] = Array.isArray(value) ? value.join(", ") : String(value ?? "");
    const isSse = /text\/event-stream/i.test(headers["content-type"] ?? "");
    res.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > request.maxBytes) {
        finish(() => reject(new McpClientError("mcp-too-large", "response_too_large")));
        req.destroy();
        return;
      }
      chunks.push(chunk);
      if (isSse && request.expectId !== undefined) {
        const text = Buffer.concat(chunks).toString("utf8");
        if (extractJsonRpcResponse(text, "text/event-stream", request.expectId)) {
          finish(() => resolve({ status: res.statusCode ?? 0, headers, body: text }));
          req.destroy();
        }
      }
    });
    res.on("end", () => finish(() => resolve({ status: res.statusCode ?? 0, headers, body: Buffer.concat(chunks).toString("utf8") })));
    res.on("error", error => finish(() => reject(networkError(error))));
  });
  const onAbort = () => {
    finish(() => reject(new McpClientError("mcp-timeout", "aborted")));
    req.destroy();
  };
  const timer = setTimeout(() => {
    finish(() => reject(new McpClientError("mcp-timeout", "timeout")));
    req.destroy();
  }, request.timeoutMs);
  request.signal?.addEventListener("abort", onAbort, { once: true });
  if (request.signal?.aborted) onAbort();
  req.on("error", error => finish(() => reject(networkError(error))));
  if (payload) req.write(payload);
  req.end();
});

type Ctx = { url: URL; auth: McpAuth; send: McpSend; signal?: AbortSignal; timeoutMs: number; counter: { n: number } };

function makeCtx(target: McpTarget, deps: McpDeps): Ctx {
  const url = parseMcpServerUrl(target.url);
  if (target.auth.type === "api_key" && !API_KEY_PATTERN.test(target.auth.apiKey)) {
    throw new McpClientError("mcp-bad-arguments", "invalid_api_key_characters");
  }
  return { url, auth: target.auth, send: deps.send ?? defaultMcpSend, signal: deps.signal, timeoutMs: deps.timeoutMs ?? DEFAULT_TIMEOUT_MS, counter: { n: 0 } };
}

function baseHeaders(auth: McpAuth): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  if (auth.type === "api_key") headers.Authorization = `Bearer ${auth.apiKey}`;
  return headers;
}

async function post(ctx: Ctx, headers: Record<string, string>, payload: JsonRecord, expectId?: number): Promise<McpSendResponse> {
  const response = await ctx.send({
    method: "POST", url: ctx.url, headers: { ...baseHeaders(ctx.auth), ...headers }, body: JSON.stringify(payload),
    expectId, timeoutMs: ctx.timeoutMs, maxBytes: RESPONSE_MAX_BYTES, signal: ctx.signal,
  });
  if (response.status === 401 || response.status === 403) throw new McpClientError("mcp-auth", "credentials_rejected", response.status);
  if (response.status >= 300 && response.status < 400) throw new McpClientError("mcp-redirect", "redirect_not_followed", response.status);
  return response;
}

function resultOf(response: McpSendResponse, id: number): JsonRecord {
  if (response.status < 200 || response.status >= 300) {
    const error = parseErrorBody(response.body);
    throw new McpClientError(error ? "mcp-protocol" : "mcp-http", error ? `rpc_error_${error.code}` : `http_${response.status}`, response.status);
  }
  const message = extractJsonRpcResponse(response.body, response.headers["content-type"] ?? "", id);
  if (!message) throw new McpClientError("mcp-protocol", "no_json_rpc_response", response.status);
  if (isRecord(message.error)) throw new McpClientError("mcp-protocol", `rpc_error_${String(message.error.code)}`, response.status);
  if (!isRecord(message.result)) throw new McpClientError("mcp-protocol", "missing_result", response.status);
  return message.result;
}

type Session = {
  era: "modern" | "legacy";
  request: (method: string, params: JsonRecord, options?: { name?: string; extraHeaders?: Record<string, string> }) => Promise<JsonRecord>;
  close: () => Promise<void>;
};

const modernMeta = () => ({
  "io.modelcontextprotocol/protocolVersion": MCP_PROTOCOL_VERSION,
  "io.modelcontextprotocol/clientInfo": CLIENT_INFO,
  "io.modelcontextprotocol/clientCapabilities": {},
});

async function modernSend(ctx: Ctx, method: string, params: JsonRecord, options?: { name?: string; extraHeaders?: Record<string, string> }) {
  const id = ++ctx.counter.n;
  const headers: Record<string, string> = {
    "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
    "Mcp-Method": method,
    ...(options?.name !== undefined ? { "Mcp-Name": encodeHeaderValue(options.name) } : {}),
    ...(options?.extraHeaders ?? {}),
  };
  const response = await post(ctx, headers, { jsonrpc: "2.0", id, method, params: { ...params, _meta: modernMeta() } }, id);
  return { response, id };
}

function modernSession(ctx: Ctx): Session {
  return {
    era: "modern",
    request: async (method, params, options) => {
      const { response, id } = await modernSend(ctx, method, params, options);
      return resultOf(response, id);
    },
    close: async () => undefined,
  };
}

async function legacySession(ctx: Ctx, preferred: string): Promise<Session> {
  const id = ++ctx.counter.n;
  const init = await post(ctx, {}, {
    jsonrpc: "2.0", id, method: "initialize",
    params: { protocolVersion: preferred, capabilities: {}, clientInfo: CLIENT_INFO },
  }, id);
  const result = resultOf(init, id);
  const negotiated = typeof result.protocolVersion === "string" ? result.protocolVersion : "";
  if (!LEGACY_PROTOCOL_VERSIONS.includes(negotiated)) throw new McpClientError("mcp-protocol", "unsupported_protocol_version");
  const rawSession = init.headers["mcp-session-id"];
  const sessionId = rawSession && /^[\x21-\x7e]{1,256}$/.test(rawSession) ? rawSession : undefined;
  const sessionHeaders: Record<string, string> = { "MCP-Protocol-Version": negotiated, ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}) };
  const note = await post(ctx, sessionHeaders, { jsonrpc: "2.0", method: "notifications/initialized" });
  if (note.status >= 400) throw new McpClientError("mcp-protocol", `initialized_rejected_${note.status}`, note.status);
  return {
    era: "legacy",
    request: async (method, params) => {
      const requestId = ++ctx.counter.n;
      const response = await post(ctx, sessionHeaders, { jsonrpc: "2.0", id: requestId, method, params }, requestId);
      return resultOf(response, requestId);
    },
    close: async () => {
      if (!sessionId) return;
      try {
        await ctx.send({ method: "DELETE", url: ctx.url, headers: { ...baseHeaders(ctx.auth), ...sessionHeaders }, timeoutMs: 5_000, maxBytes: 10_000, signal: ctx.signal });
      } catch { /* closing is best effort */ }
    },
  };
}

async function openSession(ctx: Ctx): Promise<Session> {
  const { response, id } = await modernSend(ctx, "server/discover", {});
  if (response.status >= 200 && response.status < 300) {
    const message = extractJsonRpcResponse(response.body, response.headers["content-type"] ?? "", id);
    if (message && isRecord(message.result)) return modernSession(ctx);
    const code = message && isRecord(message.error) && typeof message.error.code === "number" ? message.error.code : undefined;
    if (code === undefined || !MODERN_ERROR_CODES.has(code)) return legacySession(ctx, LEGACY_PROTOCOL_VERSIONS[0]);
  }
  const error = parseErrorBody(response.body);
  if (error && (MODERN_ERROR_CODES.has(error.code) || (response.status === 404 && error.code === -32601))) {
    if (error.code === -32022 && isRecord(error.data) && Array.isArray(error.data.supported)) {
      const supported = error.data.supported.filter((v): v is string => typeof v === "string");
      const legacy = LEGACY_PROTOCOL_VERSIONS.find(version => supported.includes(version));
      if (legacy) return legacySession(ctx, legacy);
    }
    throw new McpClientError("mcp-protocol", `modern_error_${error.code}`, response.status);
  }
  if ([400, 404, 405].includes(response.status) || (response.status >= 200 && response.status < 300)) return legacySession(ctx, LEGACY_PROTOCOL_VERSIONS[0]);
  throw new McpClientError("mcp-http", `http_${response.status}`, response.status);
}

// ---------- public API ----------
export type McpListResult = { tools: McpTool[]; rejected: Array<{ name: string; reason: string }>; toolsHash: string; era: "modern" | "legacy" };

export async function mcpListTools(target: McpTarget, deps: McpDeps = {}): Promise<McpListResult> {
  const ctx = makeCtx(target, deps);
  const session = await openSession(ctx);
  try {
    const tools: McpTool[] = [];
    const rejected: Array<{ name: string; reason: string }> = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
      const result = await session.request("tools/list", cursor ? { cursor } : {});
      for (const raw of Array.isArray(result.tools) ? result.tools : []) {
        const checked = sanitizeMcpTool(raw);
        if (!checked.ok) { rejected.push({ name: checked.name, reason: checked.reason }); continue; }
        if (tools.length >= MCP_MAX_TOOLS) { rejected.push({ name: checked.tool.name, reason: "tool_limit" }); continue; }
        if (tools.some(existing => existing.name === checked.tool.name)) { rejected.push({ name: checked.tool.name, reason: "duplicate_name" }); continue; }
        tools.push(checked.tool);
      }
      cursor = typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : undefined;
      if (!cursor) break;
    }
    tools.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    return { tools, rejected: rejected.slice(0, 20), toolsHash: createHash("sha256").update(stableStringify(tools)).digest("hex"), era: session.era };
  } finally {
    await session.close();
  }
}

export async function mcpCallTool(target: McpTarget, tool: McpTool, args: unknown, deps: McpDeps = {}): Promise<{ text: string; isError: boolean }> {
  if (!TOOL_NAME_PATTERN.test(tool.name)) throw new McpClientError("mcp-bad-arguments", "invalid_tool_name");
  const argumentsObject = args === undefined ? {} : args;
  if (!isRecord(argumentsObject) || byteLength(argumentsObject) > MCP_MAX_ARGUMENT_BYTES) throw new McpClientError("mcp-bad-arguments", "invalid_arguments");
  const ctx = makeCtx(target, deps);
  const session = await openSession(ctx);
  try {
    let extraHeaders: Record<string, string> = {};
    if (session.era === "modern") {
      const collected = collectMcpHeaderParams(tool.inputSchema);
      if (!collected.ok) throw new McpClientError("mcp-bad-arguments", `invalid_x_mcp_header:${collected.reason}`);
      extraHeaders = buildParamHeaders(collected.params, argumentsObject);
    }
    const result = await session.request("tools/call", { name: tool.name, arguments: argumentsObject }, { name: tool.name, extraHeaders });
    return summarizeToolResult(result);
  } finally {
    await session.close();
  }
}
