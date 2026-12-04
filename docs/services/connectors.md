# User Connectors and BYOK

## Purpose and primary user job
Let a member connect supported provider API keys, validate the connection, use supported routes and disconnect safely. User lifecycle code: `server/userConnectors.ts`; admin provider catalog: `/admin/connectors`.

## Roles
Member manages their own connector credentials. Admin manages global connector policy/status, not plaintext user keys.

## Data model
Private `user_connector_credentials`, `user_connector_rate_limits`, `user_connector_audit_log`; public `integration_connectors`, `api_keys`, `key_audit_logs`, `key_delegations`. Connector audit metadata is sanitized; AES-GCM key encryption uses owner/provider AAD and versioned key IDs.

## API endpoints
tRPC `userConnectors.list`, `connect({provider,apiKey})`, `test`, `disconnect`; admin `admin.connectors.list/test({slug})/setEnabled({slug,enabled})`. Provider allowlist: OpenRouter, Gemini, OpenAI, xAI.

## UI screens and states
Connection catalog, provider detail, credential entry, test result, connection status, reconnect/disconnect and audit history. Do not show a connector as connected solely because a key string was entered.

## Permissions and validation
Never return plaintext keys; encrypt at rest; strict provider allowlist; bounded key input; owner scoping; key rotation; rate limit; no key in logs/analytics. OpenAI/xAI are paid API paths and not Work Desk free-mode routes. Gemini cost depends on user's project/quota; require explicit cost consent.

## Error handling
Differentiate invalid key, provider timeout, rate limit, encryption misconfiguration, disabled provider and database unavailable. Preserve no plaintext after submit; disconnect should revoke/delete stored credential safely and audit.

## Audit and analytics
Add/validate/rotate/disconnect/test events with provider, success, key version and sanitized reason only. Current audit writer catches failures; assess whether durable audit write failure must block sensitive credential mutations.

## Connector/agent dependencies
Provider API validation and AI routing. OAuth scopes/refresh/webhook semantics do not apply to API-key connectors unless an OAuth connector is explicitly implemented.

## Acceptance criteria
- No plaintext key in browser after submit, logs, analytics or API response.
- User A cannot view, test or disconnect User B's key.
- Encryption key rotation is tested with rollback plan.
- Paid routes cannot be invoked silently.
- Disconnect and audit outcome are consistent.
