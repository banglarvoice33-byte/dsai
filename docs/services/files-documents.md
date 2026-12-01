# Files and Documents Service

## Purpose
ব্যক্তিগত ফাইল নিরাপদে upload, scan, download এবং document extraction/RAG workflow-এ ব্যবহার করা।

## Roles
Authenticated owner only for file operations; admin access must use explicit server authorization and audit.

## Data model
Public: `file_assets`. Private: `document_tasks`, `document_task_events`, `file_scan_history`, `document_knowledge_documents`, `document_knowledge_chunks`, `malware_signatures`, `threat_intel_sync_runs`.

## Verified REST API
- `POST /api/files/upload/init`: same-origin + authenticated; accepts originalName, mimeType, byteSize, sha256; returns fileId and short-lived signed upload capability.
- `POST /api/files/:id/finalize`: authenticated owner; validates bytes/checksum/signature and malware scan.
- `GET /api/files/:id/download`: authenticated owner; clean assets only; returns short-lived private signed download.
- `GET /api/scheduled/cleanupFileAssets`: cron-only retention cleanup.
- `GET /api/scheduled/processDocumentTasks`: cron-only worker.

## UI
Upload dropzone, file queue, scan state, file detail, download, delete/retention state, extraction status and result preview. Bulk operations/export are not assumed; implement only if backend contracts exist.

## Security and validation
Private quarantine is mandatory. Validate extension/MIME pair, size, checksum and file signature. No download, preview of unsafe bytes, or AI processing until scan status is clean. Scanner unavailable means remain quarantined. Owner checks on every operation. Signed URLs must be short-lived and never logged.

## Error/empty/loading states
No files; upload progress; scan pending; clean; rejected; malware detected; scanner unavailable; unsupported format; checksum mismatch; expired file; retryable extraction failure; offline. Use actionable messages.

## Audit/analytics
Existing scan history and lifecycle tables provide evidence. Candidate events: upload initiated/completed/rejected, scan clean/malicious/unavailable, extraction queued/completed/failed, download requested, deletion completed. Avoid filenames/content in analytics.

## Dependencies
Supabase private storage and/or Cloudflare R2 code path; YARA and MalwareBazaar hash intelligence; document worker; OCR Edge Function `paddle-ocr` (deployed ACTIVE, but end-to-end availability remains unverified).

## Acceptance criteria
No unscanned download; correct ownership; resumable/retry semantics only if supported; safe file previews; Bangla/English extraction; accurate task status; mobile upload; keyboard accessible file controls.


## Verified tRPC contract
- `files.policy` — protected query; returns max bytes, retention days, upload availability and scanner status.
- `files.list` — protected query; returns owner-scoped file metadata view.
- `workDesk.tasks`, `workDesk.task` — protected document task queries.
- `workDesk.createTask`, `workDesk.processPending`, `workDesk.cancelTask`, `workDesk.retryTask` — protected document task mutations.
- `workDesk.createTask` requires fileAssetId, 16–128 character idempotency key and bn/en/auto language. Server rejects non-clean files and unavailable scanner.


## File deletion
- `DELETE /api/files/:id` — authenticated same-origin owner operation; returns `{ok: true, deleted: true}`; 400/401/403/404/500 errors. Destructive UI must require confirmation and show the resulting deletion state.
