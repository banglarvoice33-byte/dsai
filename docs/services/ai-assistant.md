# AI Assistant

## Purpose
Signed-in user can submit a single prompt or conversation history to the DSAI AI assistant.

## Verified tRPC procedures
- `aiAssistant.providerStatus` — protected query; exposes non-secret provider metadata.
- `aiAssistant.complete` — protected mutation; accepts either prompt (3–4,000 chars) or validated conversation history, not both; optional `allowGemini` defaults false.

## Provider behavior
The handler prefers the user's encrypted OpenRouter Free connector when available and can fall back to the server-owned Vault key. If neither is available in the active runtime, it returns a clear precondition error asking the user to connect OpenRouter Free. Gemini use is opt-in and must remain explicit; provider routing must not silently incur charges.

## UI
Composer, conversation context, provider availability and result/error state. Display provider/model only from returned server metadata. No unsupported voice/file/tool controls should be advertised here.

## Permissions and privacy
Protected procedure; owner identity is derived from authenticated context. API keys never go to client. Do not log raw prompts or full conversation content in analytics.

## Acceptance criteria
Prompt/history XOR validation; owner auth; explicit Gemini consent; clear OpenRouter connector requirement; no paid fallback; honest provider metadata; retry only where request idempotency is proven.
