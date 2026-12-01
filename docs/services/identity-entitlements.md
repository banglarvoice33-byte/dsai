# Identity, Access and Entitlements

## Purpose
Sign-in, route access, user profile identity, plan/usage limits and workspace membership.

## Verified frontend access
Access classes: public/member/admin. Member services include `/workspace`, `/documents`, `/creative-studio`, `/lead-composer`; `/ai-hub` is public by current route map. Admin prefixes require role `admin`. Anonymous Creative Studio access is disabled.

## Data model
Supabase `auth.users` and `auth.sessions`; app `public.users`, `user_plans`, `student_pro_entitlements`, `student_pro_usage_counters`, `workspaces`, `workspace_members`.

## API
Auth session is validated by server SDK in request context. Exact profile, plan and entitlement tRPC procedure names are **Unverified**.

## UI
Login/signup, session state, account menu, plan/usage summary, workspace switcher only where backend membership supports it, permission-denied state and session-expired recovery.

## Security
Never authorize using user-editable metadata. Server validates JWT/session and role/ownership. Auth network error must show retry, not false logged-out state. Client route guards are UX only; server authorization is authoritative.

## Acceptance criteria
Session persistence and logout; no anonymous bypass; admin direct API denial; correct quota display from server; workspace membership boundaries; accessible auth forms and mobile layout.
