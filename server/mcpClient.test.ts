import { describe, expect, it } from "vitest";
import {
  McpClientError, MCP_TOOL_RESULT_MAX_CHARS, buildParamHeaders, collectMcpHeaderParams, encodeHeaderValue,
  extractJsonRpcResponse, mcpCallTool, mcpListTools, parseSseMessages, sanitizeMcpTool,
  type McpSend, type McpSendRequest, type McpSendResponse, type McpTool,
} from "./mcpClient";
import { UnsafeMcpUrlError } from "./mcpSsrfGuard";

const URL_OK = "https://mcp.example.com/mcp";
const json = (status: number, body: unknown, headers: Record<string, string> = {}): McpSendResponse =>
  ({ status, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const rpc = (request: McpSendRequest) => (request.body ? JSON.parse(request.body) : {}) as { id?: number; method?: string; params?: any };
const weather: McpTool = {
  name: "get_weather",
  inputSchema: { type: "object", properties: { city: { type: "string", "x-mcp-header": "City" }, days: { type: "integer" } } },
};

function modernServer(log: McpSendRequest[], tools: unknown[] = [weather], callResult: unknown = { resultType: "complete", content: [{ type: "text", text: "Sunny" }] }): McpSend {
  return async request => {
    log.push(request);
    const message = rpc(request);
    if (message.method === "server/discover") return json(200, { jsonrpc: "2.0", id: message.id, result: { supportedVersions: ["2026-07-28"] } });
    if (message.method === "tools/list") return json(200, { jsonrpc: "2.0", id: message.id, result: { resultType: "complete", tools } });
    if (message.method === "tools/call") return json(200, { jsonrpc: "2.0", id: message.id, result: callResult });
    return json(404, { jsonrpc: "2.0", error: { code: -32601, message: "Method not found" } });
  };
}

function legacyServer(log: McpSendRequest[]): McpSend {
  return async request => {
    log.push(request);
    if (request.method === "DELETE") return { status: 200, headers: {}, body: "" };
    const message = rpc(request);
    if (message.method === "server/discover") return { status: 400, headers: {}, body: "" };
    if (message.method === "initialize") return json(200, { jsonrpc: "2.0", id: message.id, result: { protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "old", version: "1" } } }, { "mcp-session-id": "sess-1" });
    if (message.method === "notifications/initialized") return { status: 202, headers: {}, body: "" };
    if (message.method === "tools/list") return json(200, { jsonrpc: "2.0", id: message.id, result: { tools: [weather] } });
    return json(400, { jsonrpc: "2.0", error: { code: -32600, message: "bad" } });
  };
}

async function failure(promise: Promise<unknown>): Promise<unknown> {
  try { await promise; } catch (error) { return error; }
  return undefined;
}

describe("MCP client, modern revision", () => {
  it("probes with server/discover, lists tools and sends the required metadata", async () => {
    const log: McpSendRequest[] = [];
    const result = await mcpListTools({ url: URL_OK, auth: { type: "api_key", apiKey: "secret-key-123" } }, { send: modernServer(log) });
    expect(result.era).toBe("modern");
    expect(result.tools.map(tool => tool.name)).toEqual(["get_weather"]);
    expect(result.toolsHash).toHaveLength(64);
    expect(log.map(r => rpc(r).method)).toEqual(["server/discover", "tools/list"]);
    const first = log[1];
    expect(first.headers["MCP-Protocol-Version"]).toBe("2026-07-28");
    expect(first.headers["Mcp-Method"]).toBe("tools/list");
    expect(first.headers.Authorization).toBe("Bearer secret-key-123");
    expect(first.headers.Accept).toContain("text/event-stream");
    expect(rpc(first).params._meta["io.modelcontextprotocol/protocolVersion"]).toBe("2026-07-28");
  });

  it("drops invalid, duplicate and oversized tools instead of failing the whole list", async () => {
    const huge = { name: "huge", inputSchema: { type: "object", properties: { text: { type: "string", description: "x".repeat(20_000) } } } };
    const tools = [weather, weather, { name: "bad name!", inputSchema: { type: "object" } }, { name: "noschema" }, huge,
      { name: "dup_header", inputSchema: { type: "object", properties: { a: { type: "string", "x-mcp-header": "X" }, b: { type: "string", "x-mcp-header": "x" } } } }];
    const result = await mcpListTools({ url: URL_OK, auth: { type: "none" } }, { send: modernServer([], tools) });
    expect(result.tools.map(t => t.name)).toEqual(["get_weather"]);
    expect(result.rejected.map(r => r.reason).sort()).toEqual(["duplicate_name", "invalid_input_schema", "invalid_name", "invalid_x_mcp_header:duplicate_name", "schema_too_large"]);
  });

  it("mirrors x-mcp-header parameters and encodes unsafe values", async () => {
    const log: McpSendRequest[] = [];
    const out = await mcpCallTool({ url: URL_OK, auth: { type: "none" } }, weather, { city: "ঢাকা", days: 2 }, { send: modernServer(log) });
    expect(out).toEqual({ text: "Sunny", isError: false });
    const call = log.find(r => rpc(r).method === "tools/call") as McpSendRequest;
    expect(call.headers["Mcp-Name"]).toBe("get_weather");
    expect(call.headers["Mcp-Param-City"]).toBe(`=?base64?${Buffer.from("ঢাকা").toString("base64")}?=`);
    expect(call.headers["Mcp-Param-days"]).toBeUndefined();
    expect(rpc(call).params.arguments).toEqual({ city: "ঢাকা", days: 2 });
  });

  it("reads an SSE reply, truncates long output and reports tool errors", async () => {
    const sse: McpSend = async request => {
      const message = rpc(request);
      if (message.method === "server/discover") return json(200, { jsonrpc: "2.0", id: message.id, result: {} });
      const payload = { jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: "y".repeat(9000) }, { type: "image", data: "AAAA", mimeType: "image/png" }], isError: true } };
      return { status: 200, headers: { "content-type": "text/event-stream" }, body: `: keep-alive\r\n\r\nevent: message\r\ndata: ${JSON.stringify(payload)}\r\n\r\n` };
    };
    const out = await mcpCallTool({ url: URL_OK, auth: { type: "none" } }, weather, {}, { send: sse });
    expect(out.isError).toBe(true);
    expect(out.text.length).toBeLessThanOrEqual(MCP_TOOL_RESULT_MAX_CHARS + 20);
    expect(out.text.endsWith("[truncated]")).toBe(true);
  });

  it("flags tools that ask for more input as errors", async () => {
    const out = await mcpCallTool({ url: URL_OK, auth: { type: "none" } }, weather, {}, { send: modernServer([], [weather], { resultType: "input_required", inputRequests: {} }) });
    expect(out.isError).toBe(true);
  });
});

describe("MCP client, legacy and failure paths", () => {
  it("falls back to initialize, keeps the session id and closes the session", async () => {
    const log: McpSendRequest[] = [];
    const result = await mcpListTools({ url: URL_OK, auth: { type: "none" } }, { send: legacyServer(log) });
    expect(result.era).toBe("legacy");
    const list = log.find(r => rpc(r).method === "tools/list") as McpSendRequest;
    expect(list.headers["Mcp-Session-Id"]).toBe("sess-1");
    expect(list.headers["MCP-Protocol-Version"]).toBe("2025-11-25");
    expect(log[log.length - 1].method).toBe("DELETE");
  });

  it("uses a mutually supported older version when the server rejects the modern one", async () => {
    const log: McpSendRequest[] = [];
    const base = legacyServer(log);
    const send: McpSend = async request => rpc(request).method === "server/discover"
      ? json(400, { jsonrpc: "2.0", error: { code: -32022, message: "Unsupported protocol version", data: { supported: ["2025-11-25"], requested: "2026-07-28" } } })
      : base(request);
    expect((await mcpListTools({ url: URL_OK, auth: { type: "none" } }, { send })).era).toBe("legacy");
  });

  it("stops on a modern server that offers no compatible version", async () => {
    const send: McpSend = async () => json(400, { jsonrpc: "2.0", error: { code: -32022, message: "x", data: { supported: ["2030-01-01"] } } });
    const error = await failure(mcpListTools({ url: URL_OK, auth: { type: "none" } }, { send }));
    expect(error instanceof McpClientError && error.code).toBe("mcp-protocol");
  });

  it("maps 401, redirects and oversized or unreachable servers to typed errors", async () => {
    const run = (send: McpSend) => failure(mcpListTools({ url: URL_OK, auth: { type: "none" } }, { send })) as Promise<McpClientError>;
    expect((await run(async () => ({ status: 401, headers: {}, body: "" }))).code).toBe("mcp-auth");
    expect((await run(async () => ({ status: 302, headers: { location: "https://169.254.169.254/" }, body: "" }))).code).toBe("mcp-redirect");
    expect((await run(async () => { throw new McpClientError("mcp-too-large", "response_too_large"); })).code).toBe("mcp-too-large");
    expect((await run(async () => ({ status: 503, headers: {}, body: "" }))).code).toBe("mcp-http");
  });

  it("refuses unsafe addresses and malformed keys before any request is sent", async () => {
    let sent = 0;
    const send: McpSend = async () => { sent += 1; return json(200, {}); };
    expect(await failure(mcpListTools({ url: "https://127.0.0.1/mcp", auth: { type: "none" } }, { send }))).toBeInstanceOf(UnsafeMcpUrlError);
    expect(await failure(mcpListTools({ url: "http://mcp.example.com/mcp", auth: { type: "none" } }, { send }))).toBeInstanceOf(UnsafeMcpUrlError);
    expect(await failure(mcpListTools({ url: URL_OK, auth: { type: "api_key", apiKey: "bad\r\nX-Injected: 1" } }, { send }))).toBeInstanceOf(McpClientError);
    expect(sent).toBe(0);
  });

  it("rejects oversized or non-object tool arguments", async () => {
    const send = modernServer([]);
    expect(await failure(mcpCallTool({ url: URL_OK, auth: { type: "none" } }, weather, { city: "x".repeat(9000) }, { send }))).toBeInstanceOf(McpClientError);
    expect(await failure(mcpCallTool({ url: URL_OK, auth: { type: "none" } }, weather, ["nope"], { send }))).toBeInstanceOf(McpClientError);
  });
});

describe("MCP protocol helpers", () => {
  it("encodes header values exactly as the specification table", () => {
    expect(encodeHeaderValue("us-west1")).toBe("us-west1");
    expect(encodeHeaderValue("Hello, 世界")).toBe("=?base64?SGVsbG8sIOS4lueVjA==?=");
    expect(encodeHeaderValue(" padded ")).toBe("=?base64?IHBhZGRlZCA=?=");
    expect(encodeHeaderValue("line1\nline2")).toBe("=?base64?bGluZTEKbGluZTI=?=");
    expect(encodeHeaderValue("=?base64?literal?=")).toBe("=?base64?PT9iYXNlNjQ/bGl0ZXJhbD89?=");
    expect(encodeHeaderValue("")).toBe("=?base64??=");
  });

  it("accepts only statically reachable, primitive, unique header annotations", () => {
    expect(collectMcpHeaderParams({ type: "object", properties: { a: { type: "object", properties: { b: { type: "string", "x-mcp-header": "B" } } } } }).ok).toBe(true);
    const reason = (schema: unknown) => { const r = collectMcpHeaderParams(schema); return r.ok ? "ok" : r.reason; };
    expect(reason({ type: "object", properties: { n: { type: "number", "x-mcp-header": "N" } } })).toBe("unsupported_type");
    expect(reason({ type: "object", properties: { a: { type: "string", "x-mcp-header": "bad name" } } })).toBe("invalid_name");
    expect(reason({ type: "object", properties: { a: { type: "string", "x-mcp-header": "" } } })).toBe("empty_name");
    expect(reason({ type: "object", properties: { l: { type: "array", items: { type: "string", "x-mcp-header": "L" } } } })).toBe("not_statically_reachable");
    expect(reason({ type: "object", anyOf: [{ properties: { q: { type: "string", "x-mcp-header": "Q" } } }] })).toBe("not_statically_reachable");
  });

  it("omits null or missing values and refuses mistyped ones", () => {
    const params = [{ header: "Region", path: ["region"], type: "string" as const }, { header: "Count", path: ["n"], type: "integer" as const }, { header: "On", path: ["on"], type: "boolean" as const }];
    expect(buildParamHeaders(params, { region: null, n: 3, on: false })).toEqual({ "Mcp-Param-Count": "3", "Mcp-Param-On": "false" });
    expect(() => buildParamHeaders(params, { n: 1.5 })).toThrow();
  });

  it("parses SSE with comments, CRLF and split data lines", () => {
    const text = ": hi\r\n\r\ndata: {\"id\":1,\r\ndata: \"result\":{}}\r\n\r\ndata: {broken\n\n";
    expect(parseSseMessages(text)).toEqual([{ id: 1, result: {} }]);
    expect(extractJsonRpcResponse(text, "text/event-stream", 1)).toEqual({ id: 1, result: {} });
    expect(extractJsonRpcResponse("not json", "application/json", 1)).toBeUndefined();
    expect(extractJsonRpcResponse(JSON.stringify({ id: 2, result: {} }), "application/json", 1)).toBeUndefined();
  });

  it("strips control characters and long text from tool metadata", () => {
    const checked = sanitizeMcpTool({ name: "ok", title: "T\u0000itle", description: "d".repeat(5000), inputSchema: { type: "object" } });
    expect(checked.ok && checked.tool.title).toBe("Title");
    expect(checked.ok && checked.tool.description?.length).toBe(1000);
  });
});
