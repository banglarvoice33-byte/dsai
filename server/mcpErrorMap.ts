import { TRPCError } from "@trpc/server";
import { McpClientError } from "./mcpClient";
import { UnsafeMcpUrlError } from "./mcpSsrfGuard";

const UNSAFE_URL_MESSAGES: Record<string, string> = {
  "invalid-url": "সার্ভারের ঠিকানাটি সঠিক URL নয়।",
  "https-required": "শুধু https:// দিয়ে শুরু হওয়া ঠিকানা গ্রহণযোগ্য।",
  "credentials-not-allowed": "ঠিকানার ভেতরে ইউজারনেম বা পাসওয়ার্ড দেওয়া যাবে না।",
  "ip-literal-not-allowed": "IP ঠিকানা নয়, ডোমেইন নাম ব্যবহার করুন।",
  "host-not-allowed": "এই হোস্ট-নাম অনুমোদিত নয়।",
  "port-not-allowed": "শুধু ৪৪৩ ও ৮৪৪৩ পোর্ট গ্রহণযোগ্য।",
  "blocked-address": "নিরাপত্তার কারণে এই সার্ভারে সংযোগ অনুমোদিত নয়।",
  "dns-failed": "সার্ভারের ডোমেইন খুঁজে পাওয়া যায়নি।",
};

const CLIENT_MESSAGES: Record<string, { code: TRPCError["code"]; message: string }> = {
  "mcp-auth": { code: "BAD_REQUEST", message: "সার্ভার আপনার API key গ্রহণ করেনি। key যাচাই করুন।" },
  "mcp-timeout": { code: "BAD_REQUEST", message: "সার্ভার সময়মতো সাড়া দেয়নি।" },
  "mcp-network": { code: "BAD_REQUEST", message: "সার্ভারে সংযোগ করা যায়নি।" },
  "mcp-http": { code: "BAD_REQUEST", message: "সার্ভার ত্রুটির উত্তর দিয়েছে।" },
  "mcp-protocol": { code: "BAD_REQUEST", message: "সার্ভারটি MCP প্রোটোকল অনুযায়ী উত্তর দেয়নি।" },
  "mcp-too-large": { code: "BAD_REQUEST", message: "সার্ভারের উত্তর অনুমোদিত সীমার চেয়ে বড়।" },
  "mcp-redirect": { code: "BAD_REQUEST", message: "সার্ভার অন্য ঠিকানায় পাঠাতে চেয়েছে; নিরাপত্তার কারণে তা অনুসরণ করা হয় না।" },
  "mcp-bad-arguments": { code: "BAD_REQUEST", message: "অনুরোধের তথ্য সঠিক নয়।" },
};

/** Translate MCP-layer failures into user-facing tRPC errors. Returns null for errors it does not own. */
export function toMcpTrpcError(error: unknown): TRPCError | null {
  if (error instanceof TRPCError) return error;
  if (error instanceof UnsafeMcpUrlError) {
    return new TRPCError({ code: "BAD_REQUEST", message: UNSAFE_URL_MESSAGES[error.code] ?? "সার্ভারের ঠিকানা অনুমোদিত নয়।" });
  }
  if (error instanceof McpClientError) {
    const mapped = CLIENT_MESSAGES[error.code] ?? { code: "BAD_REQUEST" as const, message: "MCP সার্ভারে সংযোগ করা যায়নি।" };
    return new TRPCError({ code: mapped.code, message: mapped.message });
  }
  const code = typeof (error as { code?: unknown } | null)?.code === "string" ? (error as { code: string }).code : "";
  switch (code) {
    case "MCP_LIMIT_REACHED": return new TRPCError({ code: "FORBIDDEN", message: "সর্বোচ্চ ৫টি MCP সার্ভার যুক্ত করা যায়।" });
    case "MCP_ALREADY_CONNECTED": return new TRPCError({ code: "CONFLICT", message: "এই সার্ভার আগেই যুক্ত করা হয়েছে।" });
    case "MCP_NOT_FOUND": return new TRPCError({ code: "NOT_FOUND", message: "MCP সার্ভারটি পাওয়া যায়নি।" });
    case "MCP_API_KEY_REQUIRED": return new TRPCError({ code: "BAD_REQUEST", message: "এই ধরনের সংযোগের জন্য API key দিতে হবে।" });
    case "TOO_MANY_REQUESTS": return new TRPCError({ code: "TOO_MANY_REQUESTS", message: error instanceof Error ? error.message : "কিছুক্ষণ পরে আবার চেষ্টা করুন।" });
    case "CONNECTOR_ENCRYPTION_NOT_CONFIGURED": return new TRPCError({ code: "PRECONDITION_FAILED", message: "নিরাপদ সংরক্ষণ এখনো কনফিগার করা হয়নি।" });
    default: return null;
  }
}
