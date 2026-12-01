# AI Hub and Image Generation

## Purpose
AI discovery/inference and image creation using providers that are actually configured and available.

## Routes
`/ai-hub` is public by current route access configuration. Any protected execution or saved-user data must still be gated server-side. Image/creative service routes and controls must be mapped from current frontend source before declaring full coverage.

## Data model
Public: `conversations`, `messages`, `inference_usage`, `ai_usage_logs`, `ai_provider_rate_limits`, `image_generation_usage`, `generated_images`, `image_generation_daily_users`. Private: provider quota event and image provider quota tables.

## API
Image generation Edge Function: `dsai-image-generate` (ACTIVE, JWT verification enabled). User-facing tRPC procedures and exact payload schemas are **Unverified**. Do not invent endpoint names or model selectors.

## UI
Input-first prompt composer, model/provider selection only when supported, usage/quota display, generated output gallery, save/download actions only when backed by storage and permissions. Show generation state and error reason without fake progress.

## Permissions and quotas
Enforce authenticated identity, daily/provider quota, request rate limit and ownership on generated assets. BYOK keys must never be echoed to the browser or logs. No silent paid provider fallback.

## Audit/analytics
Existing inference and AI usage logs are the evidence source. Candidate events: inference submitted/completed/failed and image generation submitted/completed/failed. Do not emit prompt text or API keys.

## Acceptance criteria
Real provider result; truthful provider/model attribution; quota enforcement; owner-only saved output; accessible prompt controls; mobile responsive output; failure and retry semantics verified.

## Deployed image function boundary
The separate `dsai-image-generate` Edge Function has JWT verification enabled and validates bearer sessions, but explicitly allows Supabase anonymous identities (the verified-email check is skipped for them). This differs from the member-only Creative Studio route policy. Do not expose this endpoint to guest UI until owner policy and direct function access are reconciled. No Edge Function deployment was changed.
