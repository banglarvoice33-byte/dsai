/**
 * Maps internal failure signals to a small, user-safe set of error kinds.
 * Used by the server (sanitize API payloads) and the client (pick Bengali copy).
 * Contract: output never contains any part of the input.
 */
export type PublicErrorKind = "provider_unavailable" | "rate_limited" | "failed";

const RATE_LIMITED_RE = /rate[_\s-]?limit|quota|too[_\s-]?many[_\s-]?requests/i;
const PROVIDER_UNAVAILABLE_RE = /fallback[_\s-]?failed|provider[_\s-]?(?:unavailable|not[_\s-]?configured|timeout|network)/i;
const MAX_SIGNAL_LENGTH = 2000;

/**
 * Classify one or more raw signals (error codes, messages). Non-strings are ignored.
 * Precedence: a rate limit is more actionable than a generic fallback failure,
 * so it wins when both appear (e.g. a fallback chain that ended on rate limits).
 */
export function classifyErrorKind(...signals: ReadonlyArray<unknown>): PublicErrorKind {
  const haystack = signals
    .filter((s): s is string => typeof s === "string" && s.length > 0)
    .map(s => s.slice(0, MAX_SIGNAL_LENGTH))
    .join(" ");
  if (!haystack) return "failed";
  if (RATE_LIMITED_RE.test(haystack)) return "rate_limited";
  if (PROVIDER_UNAVAILABLE_RE.test(haystack)) return "provider_unavailable";
  return "failed";
}

export const PUBLIC_ERROR_MESSAGES_BN: Readonly<Record<PublicErrorKind, string>> = {
  provider_unavailable: "এখন AI সেবায় সাময়িক সমস্যা হচ্ছে। কিছুক্ষণ পর আবার চেষ্টা করুন, অথবা নিজের API কী যোগ করুন।",
  rate_limited: "আজকের বিনামূল্যের সীমা শেষ হয়েছে বা অনেক অনুরোধ একসাথে এসেছে। পরে আবার চেষ্টা করুন।",
  failed: "কাজটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।",
};

const BENGALI_RE = /[\u0980-\u09FF]/;
// snake_case tokens, SCREAMING_CASE codes, key-like strings, stack frames.
const CODE_LIKE_RE = /\b[a-z]+(?:_[a-z0-9]+)+\b|\b[A-Z]{2,}(?:_[A-Z0-9]+)+\b|\b(?:sk|or|pk|rk)-[A-Za-z0-9_-]{8,}|\bat\s+\S+:\d+/;
export const MAX_USER_MESSAGE_LENGTH = 240;

/** True only for short Bengali text with no code-like tokens: safe to show as-is. */
export function isSafeUserMessage(message: unknown): message is string {
  if (typeof message !== "string") return false;
  const text = message.trim();
  return text.length > 0 && text.length <= MAX_USER_MESSAGE_LENGTH && BENGALI_RE.test(text) && !CODE_LIKE_RE.test(text);
}

/** Mask key-like tokens and bearer credentials for server logs. */
export function redactSecrets(text: string): string {
  return text
    .replace(/\b(?:sk|or|pk|rk)-[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]");
}
