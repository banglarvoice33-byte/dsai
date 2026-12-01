# Documents, File Storage and Knowledge Service

## Purpose and primary user job
Securely upload, quarantine, scan, download and process user documents; extract text and index eligible content for knowledge retrieval. UI route: `/documents`; Work Desk links to document tasks.

## Roles
Authenticated member may manage only own assets/tasks. Admin may view aggregate security/queue status, not unrestricted user content by default. Scanner service receives only the minimum bytes/metadata required.

## Data model
Public `file_assets`, `dsai_r2_usage_counters`; private `file_scan_history`, `document_tasks`, `document_task_events`, `document_knowledge_documents`, `document_knowledge_chunks`. Storage objects are private; clean state is a prerequisite for processing/download.

## API endpoints
REST: `POST /api/files/upload/init`, `POST /api/files/:id/finalize`, `GET /api/files/:id/download`; tRPC: `files.policy`, `files.list`, Work Desk document task procedures `tasks/task/createTask/processPending/cancelTask/retryTask`. Vercel Cron invokes `/api/scheduled/processDocumentTasks` at 04:30 UTC per current config; actual job completion requires logs.

## UI screens and states
Upload, file list/detail, scan status, extraction task, knowledge index, download and retry. Required states: uploading, quarantined, scanning, clean, infected/rejected, scanner unavailable, extraction queued/running/retry-wait/completed/failed, expired, offline.

## Permissions and validation
Same-origin upload initialization; authenticated owner; bounded file size; MIME/extension consistency; SHA-256 and magic-byte validation; scanner verdict; private storage; signed short-lived download. Never treat checksum-only or signature-only validation as malware-clean.

## Error handling
Scanner unavailable -> remain quarantined; mismatch -> reject; known malware -> infected; storage/provider outage -> recover without exposing object; retry only safe states. No direct public object URL.

## Audit and analytics
Upload init, finalize, scan verdict, task create/retry/cancel, download authorization, deletion/retention and scanner health. Do not record document body or secret signed URLs.

## Connector/agent dependencies
Supabase Storage and/or Cloudflare R2; YARA scanner path; OCR/Tesseract and PDF/DOCX/XLSX parsing code is present but per-format production E2E must be proven. Knowledge embeddings use pgvector-backed private chunks.

## Acceptance criteria
- Cross-user file/task access is denied.
- Scanner outage never marks a file clean.
- Malware and checksum mismatch tests pass.
- Signed downloads require clean verdict and owner.
- Retention cleanup is idempotent and quota-safe.
- Extraction tests cover PDF, DOCX, XLSX, CSV, images, Bangla and English.
- RAG retrieval is owner-scoped and citations point to source chunks.
