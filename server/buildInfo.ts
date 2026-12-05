/** Short commit id of the running deployment, or null when unavailable. */
const SHA_RE = /^[0-9a-f]{7,40}$/i;

export function getBuildCommit(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.VERCEL_GIT_COMMIT_SHA?.trim() ?? "";
  return SHA_RE.test(raw) ? raw.slice(0, 12).toLowerCase() : null;
}
