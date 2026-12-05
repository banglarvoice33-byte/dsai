#!/usr/bin/env bash
# DSAI polish: Anthropic BYOK hardening + Work Desk / AI Hub UX.
# Usage:  bash dsai-polish.sh [repo_dir]      (default: ~/dsai)
# Env:    DSAI_SKIP_CHECKS=1   skip tsc/vitest/a11y gate (not recommended)
#         DSAI_SKIP_TSC=1      skip only the full type-check (slow on phones)
#         DSAI_NO_GIT=1        apply files only: no branch, no commit
# Safe by design: clean-tree check -> new branch -> anchored edits (all-or-nothing) -> gates -> commit.
# Any failure rolls the branch back. It never pushes and never touches main.
set -Eeuo pipefail

REPO="${1:-$HOME/dsai}"
BRANCH="polish/anthropic-byok-ux"
NEW_FILES="shared/byokKeyShape.ts shared/byokKeyShape.test.ts server/anthropicByok.ts server/anthropicByok.test.ts client/src/lib/byokFailureHint.ts"
TOUCHED=".env.example client/src/components/WorkDeskMarketplace.tsx client/src/components/WorkDeskTextPanel.tsx client/src/lib/byokFailureHint.ts client/src/pages/AIHub.tsx server/aiProviders.ts server/anthropicByok.test.ts server/anthropicByok.ts server/routers.ts shared/byokKeyShape.test.ts shared/byokKeyShape.ts"
TESTS="shared/byokKeyShape.test.ts server/anthropicByok.test.ts server/aiProviders.test.ts server/userConnectors.test.ts server/workDeskTextTasks.test.ts client/src/components/WorkDeskTextPanel.layout.test.ts client/src/components/WorkDeskMarketplace.test.ts shared/aiHubCapabilities.test.ts shared/aiHubPublicCatalog.test.ts server/dsai.discovery.test.ts server/workDeskTasks.security.test.ts server/workspace.test.ts server/openRouterModelPinning.test.ts server/ownership.payment.terms.test.ts"

say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

command -v node >/dev/null 2>&1 || die "node not found (pkg install nodejs)"
[ -d "$REPO" ] || die "repo not found: $REPO (pass the path as the first argument)"
cd "$REPO"
grep -q '"name": "genesis-platform-site"' package.json 2>/dev/null || die "this does not look like the DSAI repo"

STARTED=0
ORIG_BRANCH=""
if [ "${DSAI_NO_GIT:-0}" != 1 ]; then
  command -v git >/dev/null 2>&1 || die "git not found (pkg install git)"
  git rev-parse --is-inside-work-tree >/dev/null 2>&1 || die "not a git repository"
  [ -z "$(git status --porcelain)" ] || die "working tree is not clean: commit or stash first"
  ORIG_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
  git show-ref --verify --quiet "refs/heads/$BRANCH" && die "branch $BRANCH already exists (delete it or rename BRANCH in this script)"
fi

TMP="$(mktemp -d)"
rollback() {
  [ "${DSAI_NO_GIT:-0}" = 1 ] && return 0
  say "Rolling back ($BRANCH)"
  git reset --hard -q || true
  # shellcheck disable=SC2086
  git clean -fdq -- $NEW_FILES || true
  git checkout -q "$ORIG_BRANCH" || true
  git branch -D "$BRANCH" -q || true
}
finish() { rc=$?; rm -rf "$TMP"; if [ "$rc" -ne 0 ] && [ "$STARTED" = 1 ]; then rollback; fi; exit "$rc"; }
trap finish EXIT

if [ "${DSAI_NO_GIT:-0}" != 1 ]; then git checkout -q -b "$BRANCH"; STARTED=1; fi

cat > "$TMP/payload.json" <<'DSAI_PAYLOAD_JSON'
{
 "files": {
  "shared/byokKeyShape.ts": "/**\n * BYOK key-shape guard.\n *\n * Shared by the connector form (instant feedback, no network) and the tRPC\n * `userConnectors.connect` mutation (authoritative check, runs BEFORE the\n * rate-limited provider verification so a typo never burns the 5/min budget).\n *\n * It catches the paste mistakes that account for most failed connections:\n *   1. a different provider's key pasted into the wrong card,\n *   2. an Anthropic Admin/OAuth token (cannot call the Messages API),\n *   3. a dirty paste (spaces, newline, quotes, `ANTHROPIC_API_KEY=` prefix, smart quotes).\n *\n * Design rule: reject only shapes that are PROVABLY wrong. An unknown prefix on\n * any non-Anthropic provider passes through to the provider's own verification,\n * so a provider changing its key format can never lock users out.\n */\n\nexport type ByokKeyProvider = \"openrouter\" | \"gemini\" | \"openai\" | \"anthropic\" | \"groq\" | \"xai\";\n\nexport type KeyShapeIssue =\n  | \"EMPTY\"\n  | \"DIRTY_PASTE\"\n  | \"NON_ASCII\"\n  | \"TOO_SHORT\"\n  | \"TOO_LONG\"\n  | \"WRONG_PROVIDER\"\n  | \"NON_API_KEY\"\n  | \"ANTHROPIC_PREFIX\";\n\nexport type KeyShapeResult =\n  | { ok: true; key: string }\n  | { ok: false; issue: KeyShapeIssue; message: string };\n\n/** Mirrors the bounds already enforced by the connector service and tRPC input. */\nexport const BYOK_KEY_MIN_LENGTH = 12;\nexport const BYOK_KEY_MAX_LENGTH = 4096;\n\nconst PROVIDER_LABEL: Record<string, string> = {\n  anthropic: \"Anthropic Claude\",\n  openai: \"OpenAI\",\n  openrouter: \"OpenRouter\",\n  gemini: \"Google Gemini\",\n  groq: \"Groq\",\n  xai: \"xAI\",\n};\n\n/** Ordered; more specific prefixes first. Only prefixes that are stable and unambiguous. */\nconst OWNER_PREFIXES: ReadonlyArray<readonly [string, ByokKeyProvider]> = [\n  [\"sk-ant-\", \"anthropic\"],\n  [\"sk-or-\", \"openrouter\"],\n  [\"gsk_\", \"groq\"],\n  [\"xai-\", \"xai\"],\n  [\"sk-proj-\", \"openai\"],\n  [\"sk-svcacct-\", \"openai\"],\n  [\"AIza\", \"gemini\"],\n];\n\n/** Anthropic credentials that exist but cannot authenticate Messages API calls. */\nconst ANTHROPIC_NON_API_PREFIXES = [\"sk-ant-admin\", \"sk-ant-oat\"] as const;\n\nconst label = (provider: string) => PROVIDER_LABEL[provider] ?? provider;\n\n/** Best-effort owner of a key from its public prefix; `null` when unknown. */\nexport function detectKeyOwner(key: string): ByokKeyProvider | null {\n  for (const [prefix, owner] of OWNER_PREFIXES) if (key.startsWith(prefix)) return owner;\n  return null;\n}\n\n/**\n * Client-side paste cleanup: trims, drops `export`, an `ENV_NAME=` prefix and one\n * layer of surrounding quotes. The server never rewrites a key; it only validates.\n */\nexport function cleanPastedKey(raw: string): string {\n  let value = raw.trim().replace(/^export\\s+/i, \"\");\n  // Env names are conventionally UPPER_SNAKE; requiring that avoids eating `=` padding inside real keys.\n  value = value.replace(/^[A-Z][A-Z0-9_]{2,}\\s*=\\s*/, \"\");\n  const quotePairs: ReadonlyArray<readonly [string, string]> = [\n    ['\"', '\"'],\n    [\"'\", \"'\"],\n    [\"`\", \"`\"],\n    [\"\\u201c\", \"\\u201d\"],\n    [\"\\u2018\", \"\\u2019\"],\n  ];\n  for (const [open, close] of quotePairs) {\n    if (value.length >= 2 && value.startsWith(open) && value.endsWith(close)) {\n      value = value.slice(1, -1).trim();\n      break;\n    }\n  }\n  return value;\n}\n\nconst fail = (issue: KeyShapeIssue, message: string): KeyShapeResult => ({ ok: false, issue, message });\n\n/** Strict validation of an already-cleaned key. Pure and synchronous. */\nexport function checkProviderKeyShape(provider: string, key: string): KeyShapeResult {\n  if (!key) return fail(\"EMPTY\", \"API key লিখুন।\");\n  if (/\\s/.test(key) || /^[A-Z][A-Z0-9_]{2,}=/.test(key) || /^[\"'`]|[\"'`]$/.test(key)) {\n    return fail(\"DIRTY_PASTE\", \"key-এর সাথে ফাঁকা স্থান, কোটেশন বা ENV নাম মিশে গেছে। শুধু key-টি পেস্ট করুন।\");\n  }\n  if (/[^\\x21-\\x7e]/.test(key)) {\n    return fail(\"NON_ASCII\", \"key-এ অপ্রত্যাশিত অক্ষর আছে। সরাসরি সেবাদাতার কনসোল থেকে কপি করুন।\");\n  }\n  if (key.length < BYOK_KEY_MIN_LENGTH) return fail(\"TOO_SHORT\", \"key-টি খুব ছোট; পুরোটা কপি হয়েছে কি না দেখুন।\");\n  if (key.length > BYOK_KEY_MAX_LENGTH) return fail(\"TOO_LONG\", \"key-টি অস্বাভাবিক লম্বা।\");\n\n  const owner = detectKeyOwner(key);\n  if (owner && owner !== provider) {\n    return fail(\"WRONG_PROVIDER\", `এটি ${label(owner)} key মনে হচ্ছে, ${label(provider)} নয়। সঠিক কার্ডে যুক্ত করুন।`);\n  }\n  if (provider === \"anthropic\") {\n    if (ANTHROPIC_NON_API_PREFIXES.some(prefix => key.startsWith(prefix))) {\n      return fail(\"NON_API_KEY\", \"এটি Admin বা OAuth token; Messages API-তে চলে না। Anthropic Console → API keys থেকে নতুন API key নিন।\");\n    }\n    if (!key.startsWith(\"sk-ant-\")) {\n      return fail(\"ANTHROPIC_PREFIX\", \"Anthropic API key সাধারণত sk-ant- দিয়ে শুরু হয়।\");\n    }\n  }\n  return { ok: true, key };\n}\n",
  "shared/byokKeyShape.test.ts": "import { describe, expect, it } from \"vitest\";\nimport { checkProviderKeyShape, cleanPastedKey, detectKeyOwner } from \"./byokKeyShape\";\nimport { getByokFailureHint } from \"../client/src/lib/byokFailureHint\";\n\nconst ANTHROPIC_KEY = \"sk-ant-api03-\" + \"A\".repeat(40);\n\ndescribe(\"cleanPastedKey\", () => {\n  it(\"strips whitespace, export, ENV_NAME= and one layer of quotes\", () => {\n    expect(cleanPastedKey(`  ${ANTHROPIC_KEY}\\n`)).toBe(ANTHROPIC_KEY);\n    expect(cleanPastedKey(`ANTHROPIC_API_KEY=${ANTHROPIC_KEY}`)).toBe(ANTHROPIC_KEY);\n    expect(cleanPastedKey(`export ANTHROPIC_API_KEY=\"${ANTHROPIC_KEY}\"`)).toBe(ANTHROPIC_KEY);\n    expect(cleanPastedKey(`\\u201c${ANTHROPIC_KEY}\\u201d`)).toBe(ANTHROPIC_KEY);\n  });\n\n  it(\"never eats `=` padding inside a real key\", () => {\n    expect(cleanPastedKey(\"AbCdEfGhIjKl==\")).toBe(\"AbCdEfGhIjKl==\");\n  });\n});\n\ndescribe(\"checkProviderKeyShape — Anthropic\", () => {\n  it(\"accepts a well-formed Anthropic API key\", () => {\n    expect(checkProviderKeyShape(\"anthropic\", ANTHROPIC_KEY)).toEqual({ ok: true, key: ANTHROPIC_KEY });\n  });\n\n  it(\"rejects other providers' keys with a WRONG_PROVIDER hint\", () => {\n    for (const key of [\"sk-proj-\" + \"a\".repeat(40), \"sk-or-v1-\" + \"a\".repeat(40), \"gsk_\" + \"a\".repeat(40), \"AIza\" + \"a\".repeat(35)]) {\n      expect(checkProviderKeyShape(\"anthropic\", key)).toMatchObject({ ok: false, issue: \"WRONG_PROVIDER\" });\n    }\n  });\n\n  it(\"rejects Admin and OAuth tokens that cannot call the Messages API\", () => {\n    expect(checkProviderKeyShape(\"anthropic\", \"sk-ant-admin01-\" + \"a\".repeat(40))).toMatchObject({ ok: false, issue: \"NON_API_KEY\" });\n    expect(checkProviderKeyShape(\"anthropic\", \"sk-ant-oat01-\" + \"a\".repeat(40))).toMatchObject({ ok: false, issue: \"NON_API_KEY\" });\n  });\n\n  it(\"rejects an unknown prefix for Anthropic only\", () => {\n    expect(checkProviderKeyShape(\"anthropic\", \"totally-unknown-key-value\")).toMatchObject({ ok: false, issue: \"ANTHROPIC_PREFIX\" });\n    expect(checkProviderKeyShape(\"openai\", \"totally-unknown-key-value\")).toEqual({ ok: true, key: \"totally-unknown-key-value\" });\n  });\n});\n\ndescribe(\"checkProviderKeyShape — every provider\", () => {\n  it(\"flags an Anthropic key pasted into another provider's card\", () => {\n    for (const provider of [\"openai\", \"gemini\", \"groq\", \"openrouter\", \"xai\"]) {\n      expect(checkProviderKeyShape(provider, ANTHROPIC_KEY)).toMatchObject({ ok: false, issue: \"WRONG_PROVIDER\" });\n    }\n  });\n\n  it(\"accepts each provider's own known prefix\", () => {\n    expect(checkProviderKeyShape(\"openai\", \"sk-proj-\" + \"a\".repeat(40)).ok).toBe(true);\n    expect(checkProviderKeyShape(\"openrouter\", \"sk-or-v1-\" + \"a\".repeat(40)).ok).toBe(true);\n    expect(checkProviderKeyShape(\"groq\", \"gsk_\" + \"a\".repeat(40)).ok).toBe(true);\n    expect(checkProviderKeyShape(\"gemini\", \"AIza\" + \"a\".repeat(35)).ok).toBe(true);\n  });\n\n  it(\"reports dirty pastes, non-ASCII characters and length problems\", () => {\n    expect(checkProviderKeyShape(\"anthropic\", \"\")).toMatchObject({ issue: \"EMPTY\" });\n    expect(checkProviderKeyShape(\"anthropic\", `${ANTHROPIC_KEY} extra`)).toMatchObject({ issue: \"DIRTY_PASTE\" });\n    expect(checkProviderKeyShape(\"anthropic\", `ANTHROPIC_API_KEY=${ANTHROPIC_KEY}`)).toMatchObject({ issue: \"DIRTY_PASTE\" });\n    expect(checkProviderKeyShape(\"anthropic\", `\"${ANTHROPIC_KEY}\"`)).toMatchObject({ issue: \"DIRTY_PASTE\" });\n    expect(checkProviderKeyShape(\"anthropic\", `${ANTHROPIC_KEY}\\u201d`)).toMatchObject({ issue: \"NON_ASCII\" });\n    expect(checkProviderKeyShape(\"openai\", \"short\")).toMatchObject({ issue: \"TOO_SHORT\" });\n    expect(checkProviderKeyShape(\"openai\", \"a\".repeat(4097))).toMatchObject({ issue: \"TOO_LONG\" });\n  });\n\n  it(\"detects key owners from stable public prefixes only\", () => {\n    expect(detectKeyOwner(ANTHROPIC_KEY)).toBe(\"anthropic\");\n    expect(detectKeyOwner(\"xai-\" + \"a\".repeat(20))).toBe(\"xai\");\n    expect(detectKeyOwner(\"sk-legacy-style-key\")).toBeNull();\n  });\n});\n\ndescribe(\"getByokFailureHint\", () => {\n  it(\"maps classified codes to a hint and everything else to null\", () => {\n    expect(getByokFailureHint(\"PROVIDER_KEY_REJECTED\")).toContain(\"API key\");\n    expect(getByokFailureHint(\"PROVIDER_CREDIT_EXHAUSTED\")).toContain(\"credit\");\n    expect(getByokFailureHint(\"PROVIDER_REQUEST_FAILED\")).toBeNull();\n    expect(getByokFailureHint(\"constructor\")).toBeNull();\n    expect(getByokFailureHint(null)).toBeNull();\n    expect(getByokFailureHint(undefined)).toBeNull();\n  });\n});\n",
  "server/anthropicByok.ts": "/**\n * Anthropic BYOK helpers (pure, no I/O) so the rules are unit-testable without a database.\n *\n * Model policy mirrors Gemini BYOK: the model is SERVER-selected from an allowlist, never\n * taken from the client, because a model choice changes what the user's own Anthropic\n * account is billed. Operators opt in to a different model with env vars:\n *   BYOK_ANTHROPIC_MODEL   selected model (default: the provider default)\n *   BYOK_ANTHROPIC_MODELS  comma-separated allowlist (default: the built-in list below)\n */\n\nexport const ANTHROPIC_BYOK_BUILTIN_ALLOWLIST = [\n  \"claude-sonnet-5-5\",\n  \"claude-haiku-5-5\",\n  \"claude-opus-5-5\",\n] as const;\n\nexport type AnthropicByokEnv = { BYOK_ANTHROPIC_MODEL?: string; BYOK_ANTHROPIC_MODELS?: string };\n\n/** Throws MODEL_NOT_ALLOWED instead of silently falling back: a surprise model swap is a surprise bill. */\nexport function resolveByokAnthropicModel(defaultModel: string, env: AnthropicByokEnv = process.env): string {\n  const configuredList = env.BYOK_ANTHROPIC_MODELS?.trim();\n  const allowlist = new Set(\n    (configuredList ? configuredList.split(\",\") : [...ANTHROPIC_BYOK_BUILTIN_ALLOWLIST])\n      .map(value => value.trim())\n      .filter(Boolean),\n  );\n  const selected = env.BYOK_ANTHROPIC_MODEL?.trim() || defaultModel;\n  if (!allowlist.has(selected)) {\n    throw Object.assign(new Error(\"anthropic_model_not_on_byok_allowlist\"), { code: \"MODEL_NOT_ALLOWED\", status: 400 });\n  }\n  return selected;\n}\n\nexport type AnthropicFailureCode =\n  | \"PROVIDER_KEY_REJECTED\"\n  | \"PROVIDER_CREDIT_EXHAUSTED\"\n  | \"PROVIDER_RATE_LIMITED\"\n  | \"PROVIDER_OVERLOADED\"\n  | \"PROVIDER_REQUEST_FAILED\";\n\nexport type AnthropicFailure = {\n  code: AnthropicFailureCode;\n  /**\n   * True only when the HTTP response proves the provider rejected the request before any\n   * generation (auth, permission, billing, rate limit). Everything else stays \"unknown\"\n   * so the existing double-billing safeguards keep applying.\n   */\n  definitivelyRejected: boolean;\n};\n\nconst CREDIT_PATTERN = /credit balance|billing|purchase credits|plans\\s*&\\s*billing/i;\n\n/**\n * Classify a non-2xx Anthropic Messages response. The upstream message is read ONLY to\n * recognise the low-credit 400 and is never returned (provider-controlled text).\n */\nexport function classifyAnthropicFailure(status: number, payload: unknown): AnthropicFailure {\n  const error = (payload as { error?: { type?: unknown; message?: unknown } } | null)?.error;\n  const type = typeof error?.type === \"string\" ? error.type : \"\";\n  const message = typeof error?.message === \"string\" ? error.message : \"\";\n\n  if (status === 401 || type === \"authentication_error\") return { code: \"PROVIDER_KEY_REJECTED\", definitivelyRejected: true };\n  if (status === 403 || type === \"permission_error\") return { code: \"PROVIDER_KEY_REJECTED\", definitivelyRejected: true };\n  if (status === 402 || type === \"billing_error\" || (status === 400 && CREDIT_PATTERN.test(message))) {\n    return { code: \"PROVIDER_CREDIT_EXHAUSTED\", definitivelyRejected: true };\n  }\n  if (status === 429 || type === \"rate_limit_error\") return { code: \"PROVIDER_RATE_LIMITED\", definitivelyRejected: true };\n  if (status === 529 || type === \"overloaded_error\") return { code: \"PROVIDER_OVERLOADED\", definitivelyRejected: false };\n  return { code: \"PROVIDER_REQUEST_FAILED\", definitivelyRejected: false };\n}\n",
  "server/anthropicByok.test.ts": "import { afterEach, describe, expect, it, vi } from \"vitest\";\nimport { classifyAnthropicFailure, resolveByokAnthropicModel } from \"./anthropicByok\";\nimport { runAIProvider } from \"./aiProviders\";\n\nafterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });\n\ndescribe(\"resolveByokAnthropicModel\", () => {\n  it(\"defaults to the provider default and honours an allowlisted override\", () => {\n    expect(resolveByokAnthropicModel(\"claude-sonnet-5-5\", {})).toBe(\"claude-sonnet-5-5\");\n    expect(resolveByokAnthropicModel(\"claude-sonnet-5-5\", { BYOK_ANTHROPIC_MODEL: \" claude-haiku-5-5 \" })).toBe(\"claude-haiku-5-5\");\n  });\n\n  it(\"throws instead of silently swapping to an unlisted (differently priced) model\", () => {\n    expect(() => resolveByokAnthropicModel(\"claude-sonnet-5-5\", { BYOK_ANTHROPIC_MODEL: \"claude-unknown-9\" })).toThrow(\"anthropic_model_not_on_byok_allowlist\");\n    expect(() => resolveByokAnthropicModel(\"claude-sonnet-5-5\", { BYOK_ANTHROPIC_MODELS: \"claude-haiku-5-5\" })).toThrow();\n  });\n\n  it(\"lets operators replace the allowlist\", () => {\n    expect(resolveByokAnthropicModel(\"claude-sonnet-5-5\", { BYOK_ANTHROPIC_MODELS: \"claude-fable-5-2, claude-sonnet-5-5\", BYOK_ANTHROPIC_MODEL: \"claude-fable-5-2\" })).toBe(\"claude-fable-5-2\");\n  });\n});\n\ndescribe(\"classifyAnthropicFailure\", () => {\n  it(\"proves rejection only for auth, permission, billing and rate-limit responses\", () => {\n    expect(classifyAnthropicFailure(401, { error: { type: \"authentication_error\" } })).toEqual({ code: \"PROVIDER_KEY_REJECTED\", definitivelyRejected: true });\n    expect(classifyAnthropicFailure(403, null)).toEqual({ code: \"PROVIDER_KEY_REJECTED\", definitivelyRejected: true });\n    expect(classifyAnthropicFailure(400, { error: { type: \"invalid_request_error\", message: \"Your credit balance is too low to access the Anthropic API.\" } }))\n      .toEqual({ code: \"PROVIDER_CREDIT_EXHAUSTED\", definitivelyRejected: true });\n    expect(classifyAnthropicFailure(402, {})).toEqual({ code: \"PROVIDER_CREDIT_EXHAUSTED\", definitivelyRejected: true });\n    expect(classifyAnthropicFailure(429, { error: { type: \"rate_limit_error\" } })).toEqual({ code: \"PROVIDER_RATE_LIMITED\", definitivelyRejected: true });\n  });\n\n  it(\"keeps overloads, plain 400s and server errors ambiguous\", () => {\n    expect(classifyAnthropicFailure(529, { error: { type: \"overloaded_error\" } })).toEqual({ code: \"PROVIDER_OVERLOADED\", definitivelyRejected: false });\n    expect(classifyAnthropicFailure(400, { error: { type: \"invalid_request_error\", message: \"messages: bad\" } })).toEqual({ code: \"PROVIDER_REQUEST_FAILED\", definitivelyRejected: false });\n    expect(classifyAnthropicFailure(500, \"not-an-object\")).toEqual({ code: \"PROVIDER_REQUEST_FAILED\", definitivelyRejected: false });\n  });\n});\n\ndescribe(\"runAIProvider Anthropic BYOK adapter\", () => {\n  const call = (provider: \"anthropic\" | \"openai\" = \"anthropic\") => runAIProvider({\n    provider,\n    apiKeyOverride: \"sk-ant-api03-\" + \"A\".repeat(40),\n    messages: [{ role: \"user\", content: \"Hello\" }],\n    maxTokens: 64,\n  }, { skipRateLimit: true });\n  const respond = (status: number, body: unknown) => vi.spyOn(globalThis, \"fetch\").mockResolvedValue(\n    new Response(JSON.stringify(body), { status, headers: { \"content-type\": \"application/json\" } }),\n  );\n\n  it(\"maps a revoked key to PROVIDER_KEY_REJECTED and proves nothing was billed\", async () => {\n    vi.stubEnv(\"AI_PROVIDERS_ENABLED\", \"true\");\n    respond(401, { type: \"error\", error: { type: \"authentication_error\", message: \"invalid x-api-key\" } });\n    await expect(call()).rejects.toMatchObject({ code: \"PROVIDER_KEY_REJECTED\", providerStatus: 401, chargeStatus: \"not_submitted\" });\n  });\n\n  it(\"maps the low-credit 400 and rate limits to actionable codes\", async () => {\n    vi.stubEnv(\"AI_PROVIDERS_ENABLED\", \"true\");\n    respond(400, { type: \"error\", error: { type: \"invalid_request_error\", message: \"Your credit balance is too low\" } });\n    await expect(call()).rejects.toMatchObject({ code: \"PROVIDER_CREDIT_EXHAUSTED\", chargeStatus: \"not_submitted\" });\n    respond(429, { type: \"error\", error: { type: \"rate_limit_error\", message: \"slow down\" } });\n    await expect(call()).rejects.toMatchObject({ code: \"PROVIDER_RATE_LIMITED\", chargeStatus: \"not_submitted\" });\n  });\n\n  it(\"leaves overloads and server errors as charge-unknown\", async () => {\n    vi.stubEnv(\"AI_PROVIDERS_ENABLED\", \"true\");\n    respond(529, { type: \"error\", error: { type: \"overloaded_error\", message: \"Overloaded\" } });\n    await expect(call()).rejects.toMatchObject({ code: \"PROVIDER_OVERLOADED\", chargeStatus: \"unknown\" });\n    respond(500, { type: \"error\", error: { type: \"api_error\", message: \"boom\" } });\n    await expect(call()).rejects.toMatchObject({ code: \"PROVIDER_REQUEST_FAILED\", chargeStatus: \"unknown\" });\n  });\n\n  it(\"does not change failure semantics for other providers\", async () => {\n    vi.stubEnv(\"AI_PROVIDERS_ENABLED\", \"true\");\n    respond(401, { error: { message: \"bad key\" } });\n    await expect(call(\"openai\")).rejects.toMatchObject({ code: \"PROVIDER_REQUEST_FAILED\", chargeStatus: \"unknown\" });\n  });\n\n  it(\"sends the env-selected allowlisted model and refuses an unlisted one before any network call\", async () => {\n    vi.stubEnv(\"AI_PROVIDERS_ENABLED\", \"true\");\n    vi.stubEnv(\"BYOK_ANTHROPIC_MODEL\", \"claude-haiku-5-5\");\n    const fetchMock = respond(200, { content: [{ type: \"text\", text: \"ok\" }], usage: { input_tokens: 1, output_tokens: 1 } });\n    await call();\n    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)).model).toBe(\"claude-haiku-5-5\");\n\n    fetchMock.mockClear();\n    vi.stubEnv(\"BYOK_ANTHROPIC_MODEL\", \"claude-unknown-9\");\n    await expect(call()).rejects.toMatchObject({ code: \"MODEL_NOT_ALLOWED\" });\n    expect(fetchMock).not.toHaveBeenCalled();\n  });\n});\n",
  "client/src/lib/byokFailureHint.ts": "/**\n * Short, actionable Bengali hints for classified BYOK failures. Returns null for\n * unknown codes so callers fall back to their existing message. Never shows provider text.\n */\nconst HINTS: Readonly<Record<string, string>> = {\n  PROVIDER_KEY_REJECTED: \"সেবাদাতা আপনার API key গ্রহণ করেনি। key সক্রিয় আছে কি না দেখে সংযোগ আবার দিন।\",\n  PROVIDER_CREDIT_EXHAUSTED: \"আপনার API account-এ credit শেষ বা billing বন্ধ। সেবাদাতার Billing পাতায় credit যোগ করুন।\",\n  PROVIDER_RATE_LIMITED: \"সেবাদাতা সাময়িকভাবে সীমা দিয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।\",\n  PROVIDER_OVERLOADED: \"সেবাদাতা এখন ব্যস্ত। কিছুক্ষণ পর আবার চেষ্টা করুন।\",\n};\n\nexport function getByokFailureHint(code: string | null | undefined): string | null {\n  return code && Object.prototype.hasOwnProperty.call(HINTS, code) ? HINTS[code] : null;\n}\n"
 },
 "edits": [
  {
   "name": "aiProviders: import helpers",
   "file": "server/aiProviders.ts",
   "find": "import { createHash } from \"node:crypto\";\nimport postgres from \"postgres\";\n",
   "replace": "import { createHash } from \"node:crypto\";\nimport postgres from \"postgres\";\nimport { classifyAnthropicFailure, resolveByokAnthropicModel } from \"./anthropicByok\";\n",
   "marker": "from \"./anthropicByok\"",
   "count": 1
  },
  {
   "name": "aiProviders: allowlisted Anthropic BYOK model",
   "file": "server/aiProviders.ts",
   "find": "    : personalByokProvider\n      ? DEFAULT_MODELS[input.provider]\n",
   "replace": "    : personalByokProvider && input.provider === \"anthropic\"\n      ? resolveByokAnthropicModel(DEFAULT_MODELS.anthropic)\n    : personalByokProvider\n      ? DEFAULT_MODELS[input.provider]\n",
   "marker": "resolveByokAnthropicModel(DEFAULT_MODELS.anthropic)",
   "count": 1
  },
  {
   "name": "aiProviders: classify Anthropic failures",
   "file": "server/aiProviders.ts",
   "find": "    if (!response.ok) throw Object.assign(new Error(\"provider_request_failed\"), { code: \"PROVIDER_REQUEST_FAILED\", status: 502, providerStatus: response.status });\n",
   "replace": "    if (!response.ok) {\n      // Anthropic only: map documented error classes to actionable codes. Upstream text is used for\n      // classification only and is never echoed (provider-controlled).\n      const failure = input.provider === \"anthropic\" ? classifyAnthropicFailure(response.status, payload) : null;\n      throw Object.assign(new Error(\"provider_request_failed\"), {\n        code: failure?.code ?? \"PROVIDER_REQUEST_FAILED\",\n        status: 502,\n        providerStatus: response.status,\n        // An auth/billing/rate-limit rejection proves no generation was accepted, so the \"charge unknown\"\n        // double-billing warning would mislead. Every other failure stays \"unknown\" (set by the catch below).\n        ...(failure?.definitivelyRejected ? { chargeStatus: \"not_submitted\" as const } : {}),\n      });\n    }\n",
   "marker": "classifyAnthropicFailure(response.status, payload)",
   "count": 1
  },
  {
   "name": "routers: import key-shape guard",
   "file": "server/routers.ts",
   "find": "import { TRPCError } from \"@trpc/server\";\n",
   "replace": "import { TRPCError } from \"@trpc/server\";\nimport { checkProviderKeyShape } from \"@shared/byokKeyShape\";\n",
   "marker": "from \"@shared/byokKeyShape\"",
   "count": 1
  },
  {
   "name": "routers: reject wrong/dirty keys before the rate-limited verification",
   "file": "server/routers.ts",
   "find": "          return await connectUserConnector(ctx.user.id, input);\n",
   "replace": "          // Cheap, authoritative paste-mistake check (wrong provider, Admin/OAuth token, dirty paste) that runs\n          // before the 5/min provider verification budget is consumed.\n          const shape = checkProviderKeyShape(input.provider, input.apiKey);\n          if (!shape.ok) throw new TRPCError({ code: \"BAD_REQUEST\", message: shape.message });\n          return await connectUserConnector(ctx.user.id, input);\n",
   "marker": "checkProviderKeyShape(input.provider, input.apiKey)",
   "count": 1
  },
  {
   "name": "workdesk: import failure hint",
   "file": "client/src/components/WorkDeskTextPanel.tsx",
   "find": "import { resolveWorkDeskTaskSubmission, type WorkDeskTaskSubmission } from \"@shared/workDeskTaskSubmission\";\n",
   "replace": "import { resolveWorkDeskTaskSubmission, type WorkDeskTaskSubmission } from \"@shared/workDeskTaskSubmission\";\nimport { getByokFailureHint } from \"@/lib/byokFailureHint\";\n",
   "marker": "from \"@/lib/byokFailureHint\"",
   "count": 1
  },
  {
   "name": "workdesk: actionable BYOK failure text",
   "file": "client/src/components/WorkDeskTextPanel.tsx",
   "find": "{activeTask.errorMessage || \"ফলাফল প্রস্তুত হলে এখানে দেখা যাবে।\"}",
   "replace": "{getByokFailureHint(activeTask.errorCode) ?? (activeTask.errorMessage || \"ফলাফল প্রস্তুত হলে এখানে দেখা যাবে।\")}",
   "marker": "getByokFailureHint(activeTask.errorCode)",
   "count": 1
  },
  {
   "name": "workdesk: connect-your-key entry point when no key is connected",
   "file": "client/src/components/WorkDeskTextPanel.tsx",
   "find": "          <div className=\"flex flex-wrap items-center justify-between gap-3 px-2\">\n            {(SHOW_LEGACY_CHROME || hasPersonalConnector) && (\n",
   "replace": "          <div className=\"flex flex-wrap items-center justify-between gap-3 px-2\">\n            {!SHOW_LEGACY_CHROME && connectorList.isSuccess && !hasPersonalConnector && (\n              <a href=\"/workspace?panel=marketplace&tab=connectors\" className=\"inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-xs font-semibold text-[#176b4b] hover:bg-[#eaf4ee]\"><Sparkles size={15} aria-hidden=\"true\" /> নিজের AI key যুক্ত করুন</a>\n            )}\n            {(SHOW_LEGACY_CHROME || hasPersonalConnector) && (\n",
   "marker": "{!SHOW_LEGACY_CHROME && connectorList.isSuccess && !hasPersonalConnector && (",
   "count": 1
  },
  {
   "name": "connectors: import key-shape guard",
   "file": "client/src/components/WorkDeskMarketplace.tsx",
   "find": "import { trpc } from \"@/lib/trpc\";\n",
   "replace": "import { trpc } from \"@/lib/trpc\";\nimport { checkProviderKeyShape, cleanPastedKey } from \"@shared/byokKeyShape\";\n",
   "marker": "from \"@shared/byokKeyShape\"",
   "count": 1
  },
  {
   "name": "connectors: live key-shape result per card",
   "file": "client/src/components/WorkDeskMarketplace.tsx",
   "find": "            const canConnect = true;\n",
   "replace": "            const canConnect = true;\n            // Instant, offline paste check (wrong provider, Admin/OAuth token, quotes/ENV prefix).\n            const keyShape = connectingProvider === row.id && apiKeyDraft.trim() ? checkProviderKeyShape(row.id, cleanPastedKey(apiKeyDraft)) : null;\n",
   "marker": "const keyShape = connectingProvider === row.id",
   "count": 1
  },
  {
   "name": "connectors: send the cleaned key",
   "file": "client/src/components/WorkDeskMarketplace.tsx",
   "find": "apiKey: apiKeyDraft.trim(),",
   "replace": "apiKey: cleanPastedKey(apiKeyDraft),",
   "marker": "apiKey: cleanPastedKey(apiKeyDraft),",
   "count": 1
  },
  {
   "name": "connectors: input attributes",
   "file": "client/src/components/WorkDeskMarketplace.tsx",
   "find": "placeholder=\"এখানে API key দিন\"",
   "replace": "placeholder={row.id === \"anthropic\" ? \"sk-ant-…\" : \"এখানে API key দিন\"} autoCapitalize=\"off\" autoCorrect=\"off\" aria-invalid={keyShape !== null && !keyShape.ok} aria-describedby={\"connector-key-hint-\" + row.id}",
   "marker": "aria-describedby={\"connector-key-hint-\"",
   "count": 1
  },
  {
   "name": "connectors: inline key error",
   "file": "client/src/components/WorkDeskMarketplace.tsx",
   "find": "                <p className=\"text-[10px] leading-5 text-[#7a867c]\">API key শুধু এই নিরাপদ অনুরোধে পাঠানো হবে। সংরক্ষণের পরে আর দেখানো হবে না।</p>\n",
   "replace": "                {keyShape && !keyShape.ok && <p id={\"connector-key-hint-\" + row.id} role=\"alert\" className=\"text-xs leading-5 text-rose-700\">{keyShape.message}</p>}\n                <p className=\"text-[10px] leading-5 text-[#7a867c]\">API key শুধু এই নিরাপদ অনুরোধে পাঠানো হবে। সংরক্ষণের পরে আর দেখানো হবে না।</p>\n",
   "marker": "id={\"connector-key-hint-\" + row.id} role=\"alert\"",
   "count": 1
  },
  {
   "name": "connectors: block submit on a provably wrong key",
   "file": "client/src/components/WorkDeskMarketplace.tsx",
   "find": "apiKeyDraft.trim().length < 12 || (row.id === \"groq\" && !groqAgeConfirmed)}",
   "replace": "apiKeyDraft.trim().length < 12 || (keyShape !== null && !keyShape.ok) || (row.id === \"groq\" && !groqAgeConfirmed)}",
   "marker": "(keyShape !== null && !keyShape.ok) ||",
   "count": 1
  },
  {
   "name": "aihub: KeyRound icon",
   "file": "client/src/pages/AIHub.tsx",
   "find": "import { ArrowUpRight, Bot, Code2, FileSearch, Globe, Image, Languages, Mic, Music, Search, Video, Workflow, X } from \"lucide-react\";",
   "replace": "import { ArrowUpRight, Bot, Code2, FileSearch, Globe, Image, KeyRound, Languages, Mic, Music, Search, Video, Workflow, X } from \"lucide-react\";",
   "marker": "Image, KeyRound, Languages",
   "count": 1
  },
  {
   "name": "aihub: byokOnly state",
   "file": "client/src/pages/AIHub.tsx",
   "find": "  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get(\"q\") ?? \"\");\n",
   "replace": "  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get(\"q\") ?? \"\");\n  const [byokOnly, setByokOnly] = useState(() => new URLSearchParams(window.location.search).get(\"byok\") === \"1\");\n",
   "marker": "const [byokOnly, setByokOnly]",
   "count": 1
  },
  {
   "name": "aihub: sync byok to URL",
   "file": "client/src/pages/AIHub.tsx",
   "find": "    if (selected !== \"all\") params.set(\"category\", selected); else params.delete(\"category\");\n",
   "replace": "    if (selected !== \"all\") params.set(\"category\", selected); else params.delete(\"category\");\n    if (byokOnly) params.set(\"byok\", \"1\"); else params.delete(\"byok\");\n",
   "marker": "params.set(\"byok\", \"1\")",
   "count": 1
  },
  {
   "name": "aihub: byok effect deps",
   "file": "client/src/pages/AIHub.tsx",
   "find": "  }, [query, selected]);",
   "replace": "  }, [query, selected, byokOnly]);",
   "marker": "[query, selected, byokOnly]",
   "count": 1
  },
  {
   "name": "aihub: restore byok on back/forward",
   "file": "client/src/pages/AIHub.tsx",
   "find": "      setSelected(category && DSAI_AI_HUB_CATEGORIES.some(item => item.id === category) ? category : \"all\");\n    };\n",
   "replace": "      setSelected(category && DSAI_AI_HUB_CATEGORIES.some(item => item.id === category) ? category : \"all\");\n      setByokOnly(params.get(\"byok\") === \"1\");\n    };\n",
   "marker": "setByokOnly(params.get(\"byok\") === \"1\");",
   "count": 1
  },
  {
   "name": "aihub: BYOK-first derived list",
   "file": "client/src/pages/AIHub.tsx",
   "find": "  const categories = useMemo(() => filterAIHubCategories(DSAI_AI_HUB_CATEGORIES, query, selected), [selected, query]);\n  const visibleCount = categories.reduce((sum, category) => sum + category.providers.length, 0);\n",
   "replace": "  const categories = useMemo(() => filterAIHubCategories(DSAI_AI_HUB_CATEGORIES, query, selected), [selected, query]);\n  // Services you can connect with your own key (Claude, OpenAI, Gemini, Groq, OpenRouter) float to the top of every\n  // category; the BYOK chip hides the rest. Derived at render time, so the shared catalogue is never mutated.\n  const visibleCategories = useMemo(() => categories\n    .map(category => ({\n      ...category,\n      providers: category.providers\n        .filter(provider => !byokOnly || isProviderByokAvailable(provider.id))\n        .sort((a, b) => Number(isProviderByokAvailable(b.id)) - Number(isProviderByokAvailable(a.id))),\n    }))\n    .filter(category => category.providers.length > 0), [categories, byokOnly]);\n  const visibleCount = visibleCategories.reduce((sum, category) => sum + category.providers.length, 0);\n",
   "marker": "const visibleCategories = useMemo",
   "count": 1
  },
  {
   "name": "aihub: BYOK chip",
   "file": "client/src/pages/AIHub.tsx",
   "find": "<div className=\"mt-3 flex flex-wrap gap-2 pb-1\" role=\"group\" aria-label=\"বিভাগ\">\n",
   "replace": "<div className=\"mt-3 flex flex-wrap gap-2 pb-1\" role=\"group\" aria-label=\"বিভাগ\">\n          <button type=\"button\" onClick={() => setByokOnly(value => !value)} aria-pressed={byokOnly} className={\"inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold \" + (byokOnly ? \"bg-[#176b4b] text-white\" : \"border border-[#bcd8c7] bg-[#f1f8f3] text-[#176b4b]\")}><KeyRound size={13} aria-hidden=\"true\" />BYOK</button>\n",
   "marker": "<KeyRound size={13} aria-hidden=\"true\" />BYOK</button>",
   "count": 1
  },
  {
   "name": "aihub: reset includes byok (2 buttons)",
   "file": "client/src/pages/AIHub.tsx",
   "find": "setQuery(\"\"); setSelected(\"all\");",
   "replace": "setQuery(\"\"); setSelected(\"all\"); setByokOnly(false);",
   "marker": "setSelected(\"all\"); setByokOnly(false);",
   "count": 2
  },
  {
   "name": "aihub: clear-filter visibility",
   "file": "client/src/pages/AIHub.tsx",
   "find": "{(query || selected !== \"all\") && <button",
   "replace": "{(query || selected !== \"all\" || byokOnly) && <button",
   "marker": "selected !== \"all\" || byokOnly",
   "count": 1
  },
  {
   "name": "aihub: empty-state uses derived list",
   "file": "client/src/pages/AIHub.tsx",
   "find": "{categories.length === 0 ? <div",
   "replace": "{visibleCategories.length === 0 ? <div",
   "marker": "{visibleCategories.length === 0 ? <div",
   "count": 1
  },
  {
   "name": "aihub: render derived list",
   "file": "client/src/pages/AIHub.tsx",
   "find": "</div> : categories.map(category => {",
   "replace": "</div> : visibleCategories.map(category => {",
   "marker": "</div> : visibleCategories.map(category => {",
   "count": 1
  },
  {
   "name": "env: document optional Anthropic BYOK model vars",
   "file": ".env.example",
   "find": "AI_MODEL_OPENROUTER=openrouter/free\n",
   "replace": "AI_MODEL_OPENROUTER=openrouter/free\n# Optional Anthropic BYOK (user-funded keys only). Model is server-selected from an allowlist, never client-supplied.\n# BYOK_ANTHROPIC_MODEL=claude-sonnet-5-5\n# BYOK_ANTHROPIC_MODELS=claude-sonnet-5-5,claude-haiku-5-5,claude-opus-5-5\n",
   "marker": "BYOK_ANTHROPIC_MODEL=",
   "count": 1
  }
 ]
}
DSAI_PAYLOAD_JSON

cat > "$TMP/apply.mjs" <<'DSAI_APPLY_MJS'
import fs from "node:fs";
import path from "node:path";
const { files, edits } = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const created = new Map();
const original = new Map();
const current = new Map();
let skipped = 0;
for (const [p, content] of Object.entries(files)) {
  if (fs.existsSync(p)) {
    if (fs.readFileSync(p, "utf8") === content) { skipped++; continue; }
    console.error(`REFUSE ${p}: already exists with different content`); process.exit(2);
  }
  created.set(p, content);
}
const read = p => { if (!current.has(p)) { const s = fs.readFileSync(p, "utf8"); original.set(p, s); current.set(p, s); } return current.get(p); };
for (const e of edits) {
  const src = read(e.file);
  if (src.includes(e.marker)) { skipped++; console.log(`= ${e.name} (already applied)`); continue; }
  const n = src.split(e.find).length - 1;
  if (n !== e.count) {
    console.error(`ANCHOR MISMATCH [${e.name}] in ${e.file}: expected ${e.count}, found ${n}.`);
    console.error("Your repo differs from the audited snapshot. Nothing was written.");
    process.exit(3);
  }
  current.set(e.file, src.split(e.find).join(e.replace));
  console.log(`~ ${e.name}`);
}
for (const [p, c] of created) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); console.log(`+ ${p}`); }
for (const [p, c] of current) if (c !== original.get(p)) fs.writeFileSync(p, c);
console.log(`done: ${created.size} files created, ${[...current].filter(([p, c]) => c !== original.get(p)).length} files edited, ${skipped} skipped`);

DSAI_APPLY_MJS

say "Applying changes (all-or-nothing)"
node "$TMP/apply.mjs" "$TMP/payload.json"

if [ "${DSAI_SKIP_CHECKS:-0}" != 1 ]; then
  command -v pnpm >/dev/null 2>&1 || die "pnpm not found (npm i -g pnpm)"
  [ -d node_modules ] || { say "Installing dependencies"; pnpm install --frozen-lockfile; }
  if [ "${DSAI_SKIP_TSC:-0}" != 1 ]; then
    say "Type-check (tsc --noEmit)"
    NODE_OPTIONS="--max-old-space-size=2048" pnpm exec tsc --noEmit
  fi
  say "Targeted tests"
  EXISTING=""
  for t in $TESTS; do [ -f "$t" ] && EXISTING="$EXISTING $t"; done
  # shellcheck disable=SC2086
  pnpm exec vitest run $EXISTING
  say "Accessibility gate"
  node scripts/check-accessibility.mjs
fi

if [ "${DSAI_NO_GIT:-0}" != 1 ]; then
  say "Committing"
  # shellcheck disable=SC2086
  git add -- $TOUCHED
  git commit -q -m "feat(byok): harden Anthropic BYOK and polish connector + AI Hub UX" \
    -m "Key-shape guard (wrong provider, Admin/OAuth token, dirty paste), allowlisted server-selected Anthropic model, actionable Anthropic failure codes, BYOK-first AI Hub, connect-key entry point in Work Desk."
  STARTED=0
  git --no-pager log --oneline -1
  printf '\nDone. Nothing was pushed. Next:\n  git push -u origin %s\n' "$BRANCH"
fi
say "OK"
