# Connectors, BYOK and Workspaces

## Purpose
User-owned workspaces, API-key connections and supported connectors under explicit consent.

## Data model
Public: `workspaces`, `workspace_members`, `api_keys`, `key_delegations`, `key_audit_logs`, `integration_connectors`, `oauth_test_runs`. Private: `user_connector_credentials`, `user_connector_rate_limits`, `user_connector_audit_log`.

## API
OAuth routes are registered by `registerOAuthRoutes`; storage proxy routes by `registerStorageProxy`. Exact paths, providers, OAuth scopes, callback/refresh semantics and webhook registrations are **Unverified** pending source audit. BYOK RPC procedure names and schemas are likewise unverified here.

## UI
Connector catalogue must distinguish listed from integrated. Per-connector view: connection state, verified scope, last test/sync, rate limit, error, reconnect/disconnect and permission explanation only where the API supports them. Key UI shows masked hint only, never ciphertext/plaintext.

## Permissions and security
Workspace owner/admin/member rules must be enforced server-side and via RLS. Delegated key permissions must be least-privilege. OAuth state/PKCE, token refresh, revocation and callback CSRF must be verified. Disconnect should revoke remote grant when supported, delete local secret and append audit record.

## Error states
Not configured, disconnected, expired/reconnect required, insufficient scope, rate limited, provider unavailable, consent required and permission denied. Never display a connector as healthy based solely on a static catalog row.

## Audit/analytics
Use key and connector audit tables. Candidate events: connection started/completed/failed, test completed, sync started/completed/failed, permission changed, key rotated/revoked. Never log credentials or tokens.

## Acceptance criteria
No secret exposure; explicit scope consent; real connection test; server-side authorization; accurate status; idempotent connect/disconnect; accessible mobile connector cards.
