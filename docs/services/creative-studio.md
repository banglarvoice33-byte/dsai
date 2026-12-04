# Creative Studio

## Purpose and primary user job
Generate and manage images through the existing image-generation service. UI route: `/creative-studio`; source uses `imageFunction` Supabase function calls for list/generation/quota.

## Roles
Authenticated member only. Guest mode is disabled. Admin can inspect provider status/usage through operations surfaces.

## Data model
Public `generated_images`, `image_generation_usage`, `image_generation_daily_users`; private provider daily/minute usage tables. Exact relationships and RLS policy expressions require catalog export.

## API endpoints
Client Supabase Edge Function action contract is consumed by `client/src/lib/supabaseImageClient.ts`; observed actions include `list` and generation actions. Admin tRPC `admin.imageGeneration.status`. Exact function name, request schema and response shape must be copied from Edge Function source before changing UI.

## UI screens and states
Prompt, aspect ratio, generate, quota, image history, download and retry. Current UI type declares daily limit default 2. States: auth loading, generation loading, history loading, success, provider failure, quota exhausted, empty history and network failure.

## Permissions and validation
Authenticated owner scope, prompt length/content limits, aspect ratio allowlist, server-side quota reservation/refund, private image storage and no client-side secret. Cost/plan checks must run before provider execution.

## Error handling
Show provider unavailable, quota, policy rejection, timeout and storage error distinctly. Preserve prompt; avoid duplicate generation on retry.

## Audit and analytics
Generation request/result, provider/model, quota reservation/refund, download and error class. No prompt/image content in analytics unless user explicitly opts in.

## Connector/agent dependencies
Image provider routing and quota. Provider availability and free-tier rules are account/model dependent; no paid fallback without explicit consent.

## Acceptance criteria
- Daily quota is enforced server-side and refunds failed reservations correctly.
- User cannot enumerate or download another user's images.
- Provider outage produces honest error and no charge claim.
- Image list/generate/download are tested on mobile and desktop.
