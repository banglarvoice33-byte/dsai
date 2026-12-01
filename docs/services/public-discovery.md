# Public Discovery and Site Operations

## Public routes
Homepage, learn, developer, method, platform, AI Hub, scholarship information, capabilities, plans, advertising, try-first, evidence, terms, about, contact, privacy, governance, changelog, quality gates, login/signup, waitlist and not-found.

## Verified public tRPC procedures
- `auth.me`, `auth.captchaConfig`, `auth.verifyCaptcha`, `auth.logout`.
- `waitlist.join` — email, interest enum and language.
- `search.record` — records normalized search term (2–240 chars) and source.
- `changelog.published` — published changelog.
- `guestDemo.preview` — prompt 1–800 chars, bn/en; deterministic/local demo behavior must be clearly distinguished from provider inference.
- `lead.preview` — public dry-run lead action plan.
- `privacy.requestDeletion` — email, scope, optional details and explicit identity confirmation.
- `system.health` — public health query.
- `contractAcknowledgment.open/markViewed/confirm` — public bearer-token recipient operations.

## Lead preview boundary
`lead.preview` creates a deterministic plan only. It explicitly sets `outboundSendAllowed: false`; email/SMS is not sent and calendar is not queried. No external contact action should be shown as completed.

## UI
Search, public information, waitlist and legal forms should have validation, success, error and privacy states. Public AI Hub is a catalogue/discovery route; protected AI execution is separately authenticated.

## Acceptance criteria
Public pages remain public; user data is not exposed; public form rate limits and spam controls are verified; no fake integration state; SEO/noindex metadata follows route policy.
