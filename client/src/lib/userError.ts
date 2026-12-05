import { classifyErrorKind, isSafeUserMessage, PUBLIC_ERROR_MESSAGES_BN, redactSecrets } from "@shared/publicError";

type ErrorLike = { message?: unknown } | null | undefined;

/** Raw-error diagnostics are opt-in (?debug=1) and limited to dev builds. */
export function isDebugMode(search?: string): boolean {
  try {
    const dev = Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
    if (!dev) return false;
    const query = search ?? (typeof window === "undefined" ? "" : window.location.search);
    return new URLSearchParams(query).get("debug") === "1";
  } catch {
    return false;
  }
}

/** Show server text only if it passes the shared safety rule; otherwise use `fallback`. */
export function userErrorMessage(error: ErrorLike, fallback: string, opts: { debug?: boolean } = {}): string {
  const raw = typeof error?.message === "string" ? error.message.trim() : "";
  if (raw && (opts.debug ?? isDebugMode())) return `${fallback} [${redactSecrets(raw).slice(0, 200)}]`;
  return isSafeUserMessage(raw) ? raw : fallback;
}

/** Bengali copy for a failed task. Never echoes raw codes or messages. */
export function describeTaskFailure(task: { errorCode?: string | null; errorMessage?: string | null }): string {
  return PUBLIC_ERROR_MESSAGES_BN[classifyErrorKind(task.errorCode, task.errorMessage)];
}
