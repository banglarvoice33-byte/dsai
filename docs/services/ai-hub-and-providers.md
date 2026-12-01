# AI Hub and Provider Routing

## Purpose and primary user job
Help users discover AI services and distinguish a directory listing from a provider integrated into DSAI. Public UI: `/ai-hub`; provider execution and admin tests are separate capabilities.

## Roles
Public users can search the directory. Members can access authenticated AI assistant/provider status flows. Admins can inspect provider status, test providers and run benchmarks.

## Data model
Catalog/category definitions are source-managed in `shared/aiHubPublicCatalog` and capability setup IDs in `shared/aiHubCapabilities`. Operational tables include `ai_provider_rate_limits`, `ai_usage_logs`, `inference_usage`, `private.ai_provider_quota_events` and quota usage tables.

## API endpoints
tRPC `aiAssistant.providerStatus`, `aiAssistant.complete`; `aiProviders.status`, `aiProviders.test({provider,prompt})`, `aiProviders.benchmark({provider})`; `capabilities.snapshot`; `workDesk.openRouterFreeModels`. Provider test/benchmark are admin-only; capabilities snapshot is protected.

## UI screens and states
Search, category filter, provider listing and provider detail/handoff. Show listed, connector-required, configured, unavailable and integrated states distinctly. Search empty/loading/error states and accessible filters are required. No false ratings, unsupported pricing or invented connection state.

## Permissions and validation
Provider allowlist currently includes OpenRouter, xAI, OpenAI, Gemini and Cloudflare for admin tests. Work Desk free-only guard blocks paid fallbacks. Validate provider enum, bounded prompt, output tokens, timeout, rate limits, quotas and explicit BYOK cost consent.

## Error handling
Differentiate provider disabled, credential absent, rate limited, quota exhausted, timeout, invalid response and paid route blocked. No silent fallback to billable provider.

## Audit and analytics
Provider test/benchmark actor, provider, status, duration, quota outcome and model route. Avoid prompts, API keys and personal content in analytics. Existing usage logs/quota events provide partial coverage.

## Connector/agent dependencies
OpenRouter free model route; Gemini/OpenAI/xAI credentials may be user-owned and cost-bearing. Bengali benchmark and provider routing code exists. Catalog presence does not imply OAuth or DSAI-managed account access.

## Acceptance criteria
- Directory clearly marks listed vs DSAI-integrated.
- Filter/search is keyboard and screen-reader accessible.
- Every execution uses server-authorized provider routing.
- Free-only mode cannot invoke paid provider fallback.
- BYOK cost consent is explicit and recorded.
- Usage/attribution reconciles with provider result.
