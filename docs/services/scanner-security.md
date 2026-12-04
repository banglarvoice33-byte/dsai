# Malware Scanner and File Security Service

## Purpose and primary user job
Provide a trustworthy malware verdict for uploaded files before they become downloadable or AI-processable. File-security control plane is in `server/fileSecurity.ts` and `server/fileUploadService.ts`; scanner runtime is under `scanner-yara/`.

## Roles
Authenticated file owner initiates upload and sees scan status. Application server calls scanner using server-side credentials. Admin can inspect aggregate scanner status and sanitized scan audit; no browser client receives scanner credentials.

## Data model
Private `file_scan_history`, `malware_signatures`, `threat_intel_sync_runs`; public `file_assets`; scanner audit/queue records. PR #219 proposes removing MalwareBazaar/hash-intelligence verdict paths while retaining YARA scan audit; it is still open at this audit.

## API and infrastructure
File finalize route `POST /api/files/:id/finalize` invokes scanner after metadata/checksum/signature checks. Render services discovered:
- `dsai-yara-free`: Free, main branch, `/readyz` configured as health-check path, latest deploy on main `6147357a` is live.
- `dsai-yara-scanner`: Free, main branch, no health-check path configured, latest deploy on main `6147357a` is live.
- `dsai-yara-pr219-acceptance`: Free, branch `fix/yara-only-release-20261202`, auto-deploy off, no health-check path configured, latest deployed SHA `180348e8`; not proven to match current PR head `db82f5a6`.
The Vercel Production deployment is READY on main `6147357a`. PR #219 description states `MALWARE_SCANNER_URL` points to `dsai-yara-free` and a server-side API key exists; this was not independently read from the secret store.

## UI states
Quarantined, scanning, clean, infected, rejected, scanner unavailable, timeout, retry pending and expired. Scanner outage must remain a blocked/quarantined state, not a clean verdict.

## Permissions and validation
Server-only scanner credential, authenticated owner, strict file metadata, SHA-256, magic bytes, size limits, private object path and clean-only signed download. Scanner service should authenticate each request, bound request size/time/concurrency and avoid logging file contents.

## Error handling
Scanner unavailable/timeout/busy returns a bounded retryable error and keeps file quarantined. Malware verdict marks infected and removes bytes only with quota-safe cleanup. Database/audit failure must not create a false clean state.

## Audit and analytics
Record scanner version/rules version, verdict, duration, file asset ID, owner, request correlation and sanitized error class. No file body, API key or signed URL in logs.

## Acceptance criteria
- Production scanner endpoint responds healthy and authenticated test scan succeeds.
- Exact non-production service deploy SHA equals the reviewed PR head before acceptance claims.
- Scanner outage, timeout, busy concurrency, malformed response and malware test fixtures all fail closed.
- Two users cannot access each other's quarantine/scan records.
- Render duplicate-service ownership is resolved through a reviewed, reversible PR; no service is deleted during discovery.
- Vercel Production environment secrets are only checked for presence, never printed.
