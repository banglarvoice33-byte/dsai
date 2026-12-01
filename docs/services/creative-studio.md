# Creative Studio

## Purpose
Creative request drafting and media job planning for supported creative workflows.

## Route and access
`/creative-studio` is a member route; anonymous guest creative studio is disabled.

## Data model
`public.creative_requests`, `public.generated_images`, `public.image_generation_usage`; media job execution must be distinguished from preview/planning records.

## Verified tRPC procedures
- `creative.list` — protected query, owner-scoped request list.
- `creative.preview` — public mutation; validates mode, prompt, variation/duration/aspect ratio, optional source asset, rights and safety acknowledgments. This is a preview/planning operation, not proof of provider execution.
- `creative.jobPlan` — protected mutation; currently calls media job planning with `providerConfigured: false`. Do not present this as a real submitted provider job.
- `creative.request` — protected mutation; saves a request with prompt and tier.

## UI states
Draft, preview-only, provider-unavailable, request-saved, validation failure and permission denied. Do not show fake generation progress or fake outputs.

## Permissions and audit
Member auth for list/job plan/request; preview is public but must not expose user data or start paid execution. Require explicit rights/safety confirmation. Record operational events only when backed by a durable event store.

## Acceptance criteria
Clear distinction between preview and execution; no false credits/ETA; rights/safety acknowledgement; mobile composer; accessible prompt and mode controls.
