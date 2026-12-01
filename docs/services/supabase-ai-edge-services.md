# Supabase AI Edge Services

## 1. `smart-handler` — Bengali-first Super API

**Deployment:** ACTIVE, Edge Function version 5, JWT verification enabled.

**Endpoint:** `POST /functions/v1/smart-handler`; `GET` returns service/version/action metadata; OPTIONS supports CORS. POST requires a Supabase bearer access token, and the handler independently validates it through Supabase Auth.

**Actions verified from the deployed function source:**
- AI: `ocr`, `doc_scan`, `explain`, `draft`, `chat`, `transcribe`.
- Data: `me`, `history`, `delete`, `expense_report`.
- Legacy compatibility: image-only payloads can infer `ocr`.

**Provider/model:** Groq OpenAI-compatible API. Source defaults: `qwen/qwen3.8-27b` for vision/text and `whisper-large-v3-turbo` for speech-to-text. Source comments mark the Qwen model as Preview; availability must be tested at runtime.

**Quota and request limits in source defaults:**
- Free: 10,000 tokens/day, 300 audio seconds/day, 6 requests/minute, 1 image/request.
- Pro: 300,000 tokens/day, 3,600 audio seconds/day, 20 requests/minute, 3 images/request.
- Shared provider pool: 180,000 tokens/day and 25,000 audio seconds/day.
- Image base64 max 4 MiB, audio max 8 MiB, text max 12,000 chars, JSON body max 14 MiB, chat history max 12 turns.
- Quotas reserve before provider call and settle against actual usage; errors refund reservation when possible. Quota RPC failure returns service unavailable.

**Persistence:** `ai_usage_logs`, `saved_items`, quota RPCs `consume_quota`, `adjust_quota`, `get_usage`; user-scoped saved item history/delete/expense report.

**Environment variable names:** `GROQ_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_MODEL_VISION`, `GROQ_MODEL_TEXT`, `GROQ_MODEL_STT`, `GROQ_REASONING_EFFORT`, `GROQ_TIMEOUT_MS`, `GLOBAL_DAILY_TOKENS`, `GLOBAL_DAILY_AUDIO_SEC`, `FREE_DAILY_TOKENS`, `FREE_DAILY_AUDIO_SEC`, `FREE_PER_MIN`, `FREE_MAX_IMAGES`, `PRO_DAILY_TOKENS`, `PRO_DAILY_AUDIO_SEC`, `PRO_PER_MIN`, `PRO_MAX_IMAGES`, `MAX_SAVED_ITEMS`, `ALLOWED_IMAGE_HOSTS`. Values are not recorded here.

**UI requirements:** expose only actions reachable from a real client; show plan/quota from `me`; distinguish free/pro server plan from DSAI's current free-only commercial policy; no paid-provider assumption. Show usage latency and error code without prompt contents. Data delete is owner-scoped; deleting all requires literal confirmation `DELETE_ALL`.

**Acceptance:** JWT and user ownership; quota reservation/refund; provider rate-limit handling; exact action validation; bounded input size; no prompt/secret logging; no sandbox claim without runtime evidence.

## 2. `paddle-ocr` — OCR proxy

**Deployment:** ACTIVE, version 8, JWT verification enabled.

**Method:** POST only (OPTIONS preflight). Requires `SILICONFLOW_API_KEY`; request body requires `imageBase64`. Calls SiliconFlow `PaddlePaddle/PaddleOCR-VL-1.6` through `/v1/chat/completions`. Provider failure becomes HTTP 502. Response includes extracted text, `confidence: 0` and raw provider payload.

**Important UX/security limits:** a returned confidence value of 0 is not a calibrated confidence score. Do not show it as a model confidence metric. Avoid exposing raw provider payload to end users; it may contain extra metadata. Provider pricing/quota is account-dependent and has not been verified. CORS is wildcard while JWT verification is enabled; verify the intended browser origins before relying on this as a browser-facing integration.

## 3. `dsai-image-generate` — Image generation and history

**Deployment:** ACTIVE, version 24, JWT verification enabled.

**Auth:** function validates the Supabase bearer token with `admin.auth.getUser`, then maps/upserts the authenticated user into the app `users` table. It supports a Supabase anonymous identity path; feature entitlement still needs server-side policy review.

**Provider/model:** OpenRouter image API with `recraft/recraft-v4.1-flash-v2:free`. Provider key is read server-side from Vault. Source enforces zero-cost policy checks, stores output in private bucket `dsai-generated-images`, records `generated_images`, and returns a 120-second signed download URL.

**Limits shown in source response:** daily limit 2 and global user limit 500. Exact quota policy and current usage are enforced by function logic and should be tested with authenticated requests.

**UI:** history/list and generate flows must be backed by the function's real action schema. Do not infer arbitrary model choice, bulk export or permanent download URLs.

## 4. `smart-handler` and `paddle-ocr` provider costs
Groq and SiliconFlow credentials are server-side. The deployed function being ACTIVE does not prove that the API key is configured, the account is on a free quota, or every model is available. Verify provider health and quota before surfacing the capability as available. No silent paid fallback.

## 5. Anonymous-session policy review
The deployed `dsai-image-generate` function accepts a valid Supabase anonymous session: it records `is_anonymous`, skips the verified-email check for that identity, creates/uses an app user row and continues to list/download/generate actions. This is a potential mismatch with the repository's member-only Creative Studio route and owner policy `ALLOW_GUEST_CREATIVE_STUDIO = false`. Repository search did not find a client callsite for this function, so current reachability through the UI is unverified. The deployed function remains unchanged; reconcile direct Edge Function access in a separately tested security change before exposing it.

The deployed `smart-handler` authenticates a Supabase bearer token through `auth.getUser` but does not show an explicit `is_anonymous` rejection in the inspected authentication path. Its direct anonymous-session access also needs policy verification before it is surfaced to anonymous users.

## 6. Public health endpoint
`dsai-health` is ACTIVE, version 14, with JWT verification disabled. It accepts GET/OPTIONS only and returns service/database reachable/degraded status from a server-side `dsai_healthcheck` RPC. It does not return credentials or table data. CORS is wildcard and response cache is disabled.
