# Authentication, Authorization and Workspaces

## Purpose and primary user job
Authenticate users, maintain sessions and route them to public/member/admin surfaces. Current auth is Supabase Auth with a Bearer token and cookie-compatible API transport.

## Roles
Public, member and admin. Route policy is centralized in `client/src/lib/routeAccess.ts`; server uses public/protected/admin procedures. Supabase anonymous sessions are not accepted for member/admin access.

## Data model
Supabase `auth.users`; app `public.users`; `user_plans`; `workspaces`; `workspace_members`. Workspaces/members are present in schema, but full UI lifecycle and authorization semantics require deeper audit.

## API endpoints
tRPC `auth.me`, `auth.captchaConfig`, `auth.verifyCaptcha({token})`, `auth.logout`. OAuth routes are registered by `registerOAuthRoutes`; provider callbacks/scopes must be extracted from `server/_core/oauth.ts`.

## UI screens and states
Login/signup, session loading, retry on network failure, forbidden state, member workspace and admin shell. Preserve `returnTo` on login redirect; never change to `return_to`.

## Permissions and validation
Server-side identity verification; role must come from trusted server-controlled claims/records, not user-editable metadata. Owner predicates and RLS are required. Do not rely on route hiding.

**High-priority live finding:** `workspace_members` currently grants `authenticated` INSERT/SELECT/UPDATE/DELETE and has an INSERT policy allowing a user to insert their own `user_id` with `role='owner'` without verifying ownership of the target `workspace_id`. This could allow cross-workspace owner escalation and membership-based visibility. No exploit was attempted. Do not expose workspace switching/invitations/shared workspace keys until a server-only membership mutation and negative RLS test are in place.

## Error handling
Network error is not equivalent to logged out; retry when session lookup fails. Invalid/expired token returns unauthorized; admin denial is forbidden. Avoid redirect loops.

## Audit and analytics
Login/logout, failed auth, CAPTCHA outcome, role/permission denial, workspace create/member role change. Avoid session tokens and credentials in telemetry.

## Connector/agent dependencies
Supabase Auth, CAPTCHA/Turnstile and optional OAuth routes. Workspace switching should not be exposed until server context and membership enforcement are complete.

## Acceptance criteria
- Session survives refresh and expired session returns to login preserving returnTo.
- Network failure offers retry rather than false logout.
- Member cannot elevate role or read another workspace.
- Admin authorization is server enforced.
- Two-user isolation and RLS/grant tests pass.
