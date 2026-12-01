# Live PostgreSQL Schema Appendix

**Source:** live Supabase PostgreSQL catalog, project `wleytsrflhboyevhigiu`, inspected 2026-12-02. Read-only catalog metadata only; no row data or secrets retrieved. The repository has 67 migration files while the live ledger reports 75 applied migrations; this appendix describes the current live catalog and does not reconcile migration history.

**Coverage:** 61 relations with columns; 227 constraints (92 CHECK, 50 FOREIGN KEY, 60 PRIMARY KEY, 25 UNIQUE); 151 indexes; 74 RLS policies. Relations include public/private tables and the `public.v_daily_cost` view.

## Relation inventory

### `private.ai_provider_quota_events` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | bigint | NO | `nextval('private.ai_provider_quota_events_id_seq'::regclass)` |
| 2 | `provider` | text | NO | — |
| 3 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `ai_provider_quota_events_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `ai_provider_quota_events_provider_check` (CHECK): `CHECK (provider = ANY (ARRAY['openrouter'::text, 'cloudflare'::text, 'gemini'::text]))`

**Indexes**

- `ai_provider_quota_events_pkey`: `CREATE UNIQUE INDEX ai_provider_quota_events_pkey ON private.ai_provider_quota_events USING btree (id)`
- `ai_provider_quota_events_provider_created_idx`: `CREATE INDEX ai_provider_quota_events_provider_created_idx ON private.ai_provider_quota_events USING btree (provider, created_at DESC)`

**RLS policies**

- `ai_provider_quota_events_deny_client` — PERMISSIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`
- `ai_provider_quota_events_service_role` — PERMISSIVE, roles `{service_role}`, command `ALL`; USING: `true`; WITH CHECK: `true`

### `private.contract_acknowledgment_events` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | bigint | NO | — |
| 2 | `acknowledgment_id` | uuid | NO | — |
| 3 | `event_type` | text | NO | — |
| 4 | `document_sha256` | character | NO | — |
| 5 | `acknowledgment_name` | character varying | YES | — |
| 6 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `contract_acknowledgment_events_acknowledgment_id_fkey` (FOREIGN KEY): `FOREIGN KEY (acknowledgment_id) REFERENCES private.contract_acknowledgments(id) ON DELETE CASCADE`
- `contract_acknowledgment_events_event_type_check` (CHECK): `CHECK (event_type = ANY (ARRAY['created'::text, 'viewed'::text, 'acknowledged'::text]))`
- `contract_acknowledgment_events_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `contract_ack_events_owner_lookup_idx`: `CREATE INDEX contract_ack_events_owner_lookup_idx ON private.contract_acknowledgment_events USING btree (acknowledgment_id, created_at)`
- `contract_acknowledgment_events_pkey`: `CREATE UNIQUE INDEX contract_acknowledgment_events_pkey ON private.contract_acknowledgment_events USING btree (id)`

**RLS policies**

- `contract_ack_events_no_browser_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.contract_acknowledgments` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `owner_user_id` | integer | NO | — |
| 3 | `token_hash` | character | NO | — |
| 4 | `document_snapshot` | jsonb | NO | — |
| 5 | `document_sha256` | character | NO | — |
| 6 | `recipient_name` | character varying | NO | — |
| 7 | `recipient_email` | character varying | NO | — |
| 8 | `status` | text | NO | `'pending'::text` |
| 9 | `created_at` | timestamp with time zone | NO | `now()` |
| 10 | `expires_at` | timestamp with time zone | NO | — |
| 11 | `first_viewed_at` | timestamp with time zone | YES | — |
| 12 | `acknowledged_at` | timestamp with time zone | YES | — |
| 13 | `acknowledgment_name` | character varying | YES | — |

**Constraints**

- `contract_acknowledgments_check` (CHECK): `CHECK (expires_at > created_at)`
- `contract_acknowledgments_check1` (CHECK): `CHECK (status = 'pending'::text AND acknowledged_at IS NULL AND acknowledgment_name IS NULL OR status = 'acknowledged'::text AND acknowledged_at IS NOT NULL AND acknowledgment_name IS NOT NULL)`
- `contract_acknowledgments_document_sha256_check` (CHECK): `CHECK (document_sha256 ~ '^[0-9a-f]{64}$'::text)`
- `contract_acknowledgments_owner_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE`
- `contract_acknowledgments_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `contract_acknowledgments_status_check` (CHECK): `CHECK (status = ANY (ARRAY['pending'::text, 'acknowledged'::text]))`
- `contract_acknowledgments_token_hash_key` (UNIQUE): `UNIQUE (token_hash)`

**Indexes**

- `contract_ack_expiry_idx`: `CREATE INDEX contract_ack_expiry_idx ON private.contract_acknowledgments USING btree (expires_at) WHERE (status = 'pending'::text)`
- `contract_ack_owner_created_idx`: `CREATE INDEX contract_ack_owner_created_idx ON private.contract_acknowledgments USING btree (owner_user_id, created_at DESC)`
- `contract_acknowledgments_pkey`: `CREATE UNIQUE INDEX contract_acknowledgments_pkey ON private.contract_acknowledgments USING btree (id)`
- `contract_acknowledgments_token_hash_key`: `CREATE UNIQUE INDEX contract_acknowledgments_token_hash_key ON private.contract_acknowledgments USING btree (token_hash)`

**RLS policies**

- `contract_ack_no_browser_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.document_knowledge_chunks` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | bigint | NO | `nextval('private.document_knowledge_chunks_id_seq'::regclass)` |
| 2 | `document_id` | bigint | NO | — |
| 3 | `user_id` | integer | NO | — |
| 4 | `chunk_index` | integer | NO | — |
| 5 | `content` | text | NO | — |
| 6 | `token_count` | integer | YES | — |
| 7 | `embedding_model` | text | NO | `'@cf/baai/bge-m3'::text` |
| 8 | `embedding` | USER-DEFINED | NO | — |
| 9 | `metadata` | jsonb | NO | `'{}'::jsonb` |
| 10 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `document_knowledge_chunks_chunk_index_check` (CHECK): `CHECK (chunk_index >= 0)`
- `document_knowledge_chunks_content_check` (CHECK): `CHECK (length(content) > 0)`
- `document_knowledge_chunks_document_id_chunk_index_key` (UNIQUE): `UNIQUE (document_id, chunk_index)`
- `document_knowledge_chunks_document_id_fkey` (FOREIGN KEY): `FOREIGN KEY (document_id) REFERENCES private.document_knowledge_documents(id) ON DELETE CASCADE`
- `document_knowledge_chunks_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `document_knowledge_chunks_token_count_check` (CHECK): `CHECK (token_count IS NULL OR token_count >= 0)`
- `document_knowledge_chunks_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `document_knowledge_chunks_document_id_chunk_index_key`: `CREATE UNIQUE INDEX document_knowledge_chunks_document_id_chunk_index_key ON private.document_knowledge_chunks USING btree (document_id, chunk_index)`
- `document_knowledge_chunks_document_idx`: `CREATE INDEX document_knowledge_chunks_document_idx ON private.document_knowledge_chunks USING btree (document_id, chunk_index)`
- `document_knowledge_chunks_embedding_hnsw_idx`: `CREATE INDEX document_knowledge_chunks_embedding_hnsw_idx ON private.document_knowledge_chunks USING hnsw (embedding vector_cosine_ops)`
- `document_knowledge_chunks_pkey`: `CREATE UNIQUE INDEX document_knowledge_chunks_pkey ON private.document_knowledge_chunks USING btree (id)`
- `document_knowledge_chunks_user_idx`: `CREATE INDEX document_knowledge_chunks_user_idx ON private.document_knowledge_chunks USING btree (user_id, document_id)`

**RLS policies**

- `document_knowledge_chunks_deny_client` — PERMISSIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.document_knowledge_documents` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | bigint | NO | `nextval('private.document_knowledge_documents_id_seq'::regclass)` |
| 2 | `user_id` | integer | NO | — |
| 3 | `file_asset_id` | integer | NO | — |
| 4 | `original_name` | text | NO | — |
| 5 | `mime_type` | text | NO | — |
| 6 | `content_sha256` | character | NO | — |
| 7 | `embedding_model` | text | NO | `'@cf/baai/bge-m3'::text` |
| 8 | `embedding_dimension` | smallint | NO | `1024` |
| 9 | `status` | text | NO | `'queued'::text` |
| 10 | `chunk_count` | integer | NO | `0` |
| 11 | `error_code` | text | YES | — |
| 12 | `created_at` | timestamp with time zone | NO | `now()` |
| 13 | `updated_at` | timestamp with time zone | NO | `now()` |
| 14 | `completed_at` | timestamp with time zone | YES | — |

**Constraints**

- `document_knowledge_documents_chunk_count_check` (CHECK): `CHECK (chunk_count >= 0)`
- `document_knowledge_documents_embedding_dimension_check` (CHECK): `CHECK (embedding_dimension = 1024)`
- `document_knowledge_documents_file_asset_id_fkey` (FOREIGN KEY): `FOREIGN KEY (file_asset_id) REFERENCES file_assets(id) ON DELETE CASCADE`
- `document_knowledge_documents_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `document_knowledge_documents_status_check` (CHECK): `CHECK (status = ANY (ARRAY['queued'::text, 'extracting'::text, 'chunking'::text, 'embedding'::text, 'ready'::text, 'failed'::text, 'deleted'::text]))`
- `document_knowledge_documents_user_id_file_asset_id_content__key` (UNIQUE): `UNIQUE (user_id, file_asset_id, content_sha256)`
- `document_knowledge_documents_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `document_knowledge_documents_file_asset_idx`: `CREATE INDEX document_knowledge_documents_file_asset_idx ON private.document_knowledge_documents USING btree (file_asset_id)`
- `document_knowledge_documents_pkey`: `CREATE UNIQUE INDEX document_knowledge_documents_pkey ON private.document_knowledge_documents USING btree (id)`
- `document_knowledge_documents_user_id_file_asset_id_content__key`: `CREATE UNIQUE INDEX document_knowledge_documents_user_id_file_asset_id_content__key ON private.document_knowledge_documents USING btree (user_id, file_asset_id, content_sha256)`
- `document_knowledge_documents_user_status_idx`: `CREATE INDEX document_knowledge_documents_user_status_idx ON private.document_knowledge_documents USING btree (user_id, status, created_at DESC)`

**RLS policies**

- `document_knowledge_documents_deny_client` — PERMISSIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.document_task_events` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | bigint | NO | — |
| 2 | `task_id` | uuid | NO | — |
| 3 | `user_id` | integer | NO | — |
| 4 | `event_type` | text | NO | — |
| 5 | `attempt_count` | smallint | NO | `0` |
| 6 | `detail_json` | jsonb | NO | `'{}'::jsonb` |
| 7 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `document_task_events_event_type_check` (CHECK): `CHECK (event_type = ANY (ARRAY['created'::text, 'claimed'::text, 'progress'::text, 'retry_scheduled'::text, 'cancel_requested'::text, 'cancelled'::text, 'completed'::text, 'failed'::text]))`
- `document_task_events_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `document_task_events_task_id_fkey` (FOREIGN KEY): `FOREIGN KEY (task_id) REFERENCES private.document_tasks(id) ON DELETE CASCADE`
- `document_task_events_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `document_task_events_pkey`: `CREATE UNIQUE INDEX document_task_events_pkey ON private.document_task_events USING btree (id)`
- `document_task_events_task_created_idx`: `CREATE INDEX document_task_events_task_created_idx ON private.document_task_events USING btree (task_id, created_at)`
- `document_task_events_user_created_idx`: `CREATE INDEX document_task_events_user_created_idx ON private.document_task_events USING btree (user_id, created_at)`

**RLS policies**

- `document_task_events_deny_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.document_tasks` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | integer | NO | — |
| 3 | `file_asset_id` | integer | NO | — |
| 4 | `task_type` | text | NO | `'extract_text'::text` |
| 5 | `status` | text | NO | `'queued'::text` |
| 6 | `language` | text | NO | `'bn'::text` |
| 7 | `idempotency_key` | character varying | NO | — |
| 8 | `content_sha256` | character | NO | — |
| 9 | `attempt_count` | smallint | NO | `0` |
| 10 | `max_attempts` | smallint | NO | `3` |
| 11 | `next_retry_at` | timestamp with time zone | YES | — |
| 12 | `lease_token` | uuid | YES | — |
| 13 | `lease_expires_at` | timestamp with time zone | YES | — |
| 14 | `cancel_requested_at` | timestamp with time zone | YES | — |
| 15 | `result_json` | jsonb | YES | — |
| 16 | `extracted_text` | text | YES | — |
| 17 | `error_code` | character varying | YES | — |
| 18 | `error_message` | character varying | YES | — |
| 19 | `created_at` | timestamp with time zone | NO | `now()` |
| 20 | `updated_at` | timestamp with time zone | NO | `now()` |
| 21 | `started_at` | timestamp with time zone | YES | — |
| 22 | `completed_at` | timestamp with time zone | YES | — |

**Constraints**

- `document_tasks_attempt_count_check` (CHECK): `CHECK (attempt_count >= 0)`
- `document_tasks_content_sha256_check` (CHECK): `CHECK (content_sha256 ~ '^[a-f0-9]{64}$'::text)`
- `document_tasks_file_asset_id_fkey` (FOREIGN KEY): `FOREIGN KEY (file_asset_id) REFERENCES file_assets(id) ON DELETE CASCADE`
- `document_tasks_language_check` (CHECK): `CHECK (language = ANY (ARRAY['bn'::text, 'en'::text, 'auto'::text]))`
- `document_tasks_max_attempts_check` (CHECK): `CHECK (max_attempts >= 1 AND max_attempts <= 5)`
- `document_tasks_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `document_tasks_result_size_check` (CHECK): `CHECK (extracted_text IS NULL OR length(extracted_text) <= 250000)`
- `document_tasks_status_check` (CHECK): `CHECK (status = ANY (ARRAY['queued'::text, 'running'::text, 'retry_wait'::text, 'completed'::text, 'failed'::text, 'cancelled'::text]))`
- `document_tasks_task_type_check` (CHECK): `CHECK (task_type = 'extract_text'::text)`
- `document_tasks_terminal_state_check` (CHECK): `CHECK ((status = ANY (ARRAY['completed'::text, 'failed'::text, 'cancelled'::text])) AND completed_at IS NOT NULL OR (status <> ALL (ARRAY['completed'::text, 'failed'::text, 'cancelled'::text])))`
- `document_tasks_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- `document_tasks_user_idempotency_unique` (UNIQUE): `UNIQUE (user_id, idempotency_key)`

**Indexes**

- `document_tasks_file_asset_idx`: `CREATE INDEX document_tasks_file_asset_idx ON private.document_tasks USING btree (file_asset_id, created_at DESC)`
- `document_tasks_lease_idx`: `CREATE INDEX document_tasks_lease_idx ON private.document_tasks USING btree (lease_expires_at) WHERE (status = 'running'::text)`
- `document_tasks_pkey`: `CREATE UNIQUE INDEX document_tasks_pkey ON private.document_tasks USING btree (id)`
- `document_tasks_queue_idx`: `CREATE INDEX document_tasks_queue_idx ON private.document_tasks USING btree (status, next_retry_at, created_at) WHERE (status = ANY (ARRAY['queued'::text, 'retry_wait'::text]))`
- `document_tasks_user_created_idx`: `CREATE INDEX document_tasks_user_created_idx ON private.document_tasks USING btree (user_id, created_at DESC)`
- `document_tasks_user_idempotency_unique`: `CREATE UNIQUE INDEX document_tasks_user_idempotency_unique ON private.document_tasks USING btree (user_id, idempotency_key)`

**RLS policies**

- `document_tasks_deny_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.file_scan_history` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | bigint | NO | — |
| 2 | `user_id` | integer | NO | — |
| 3 | `file_asset_id` | integer | NO | — |
| 4 | `sha256` | character | NO | — |
| 5 | `stage` | character varying | NO | — |
| 6 | `verdict` | character varying | NO | — |
| 7 | `provider` | character varying | NO | — |
| 8 | `detection_count` | integer | YES | — |
| 9 | `metadata` | jsonb | NO | `'{}'::jsonb` |
| 10 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `file_scan_history_file_asset_id_fkey` (FOREIGN KEY): `FOREIGN KEY (file_asset_id) REFERENCES file_assets(id) ON DELETE CASCADE`
- `file_scan_history_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `file_scan_history_sha256_check` (CHECK): `CHECK (sha256 ~ '^[0-9a-f]{64}$'::text)`
- `file_scan_history_stage_check` (CHECK): `CHECK (stage::text = ANY (ARRAY['hash_lookup'::character varying, 'virustotal_hash_lookup'::character varying, 'clamav'::character varying, 'malwarebazaar_hash_lookup'::character varying, 'yara'::character varying]::text[]))`
- `file_scan_history_verdict_check` (CHECK): `CHECK (verdict::text = ANY (ARRAY['known_malware'::character varying, 'malicious'::character varying, 'not_found'::character varying, 'clean'::character varying, 'unavailable'::character varying, 'error'::character varying]::text[]))`

**Indexes**

- `file_scan_history_asset_created_idx`: `CREATE INDEX file_scan_history_asset_created_idx ON private.file_scan_history USING btree (file_asset_id, created_at DESC)`
- `file_scan_history_hash_created_idx`: `CREATE INDEX file_scan_history_hash_created_idx ON private.file_scan_history USING btree (sha256, created_at DESC)`
- `file_scan_history_owner_created_idx`: `CREATE INDEX file_scan_history_owner_created_idx ON private.file_scan_history USING btree (user_id, created_at DESC)`
- `file_scan_history_pkey`: `CREATE UNIQUE INDEX file_scan_history_pkey ON private.file_scan_history USING btree (id)`

**RLS policies**

- `file_scan_history_service_role_only` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.image_generation_provider_daily_usage` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `usage_date` | date | NO | — |
| 2 | `request_count` | integer | NO | `0` |
| 3 | `updated_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `image_generation_provider_daily_usage_pkey` (PRIMARY KEY): `PRIMARY KEY (usage_date)`
- `image_generation_provider_daily_usage_request_count_check` (CHECK): `CHECK (request_count >= 0)`

**Indexes**

- `image_generation_provider_daily_usage_pkey`: `CREATE UNIQUE INDEX image_generation_provider_daily_usage_pkey ON private.image_generation_provider_daily_usage USING btree (usage_date)`

**RLS policies**

- `image_generation_provider_daily_usage_deny_client` — PERMISSIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.image_generation_provider_minute_usage` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `minute_start` | timestamp with time zone | NO | — |
| 2 | `request_count` | integer | NO | `0` |
| 3 | `updated_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `image_generation_provider_minute_usage_pkey` (PRIMARY KEY): `PRIMARY KEY (minute_start)`
- `image_generation_provider_minute_usage_request_count_check` (CHECK): `CHECK (request_count >= 0)`

**Indexes**

- `image_generation_provider_minute_usage_pkey`: `CREATE UNIQUE INDEX image_generation_provider_minute_usage_pkey ON private.image_generation_provider_minute_usage USING btree (minute_start)`

**RLS policies**

- `image_generation_provider_minute_usage_deny_client` — PERMISSIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.malware_signatures` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `sha256` | character | NO | — |
| 2 | `malware_name` | character varying | NO | — |
| 3 | `source` | character varying | NO | — |
| 4 | `source_reference` | character varying | YES | — |
| 5 | `feed_version` | character varying | YES | — |
| 6 | `first_seen_at` | timestamp with time zone | YES | — |
| 7 | `last_seen_at` | timestamp with time zone | YES | — |
| 8 | `updated_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `malware_signatures_pkey` (PRIMARY KEY): `PRIMARY KEY (sha256)`
- `malware_signatures_sha256_check` (CHECK): `CHECK (sha256 ~ '^[0-9a-f]{64}$'::text)`

**Indexes**

- `malware_signatures_pkey`: `CREATE UNIQUE INDEX malware_signatures_pkey ON private.malware_signatures USING btree (sha256)`
- `malware_signatures_source_updated_idx`: `CREATE INDEX malware_signatures_source_updated_idx ON private.malware_signatures USING btree (source, updated_at DESC)`

**RLS policies**

- `malware_signatures_service_role_only` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.threat_intel_sync_runs` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | — |
| 2 | `source` | character varying | NO | — |
| 3 | `status` | character varying | NO | — |
| 4 | `query_window_hours` | integer | NO | — |
| 5 | `records_received` | integer | NO | `0` |
| 6 | `records_upserted` | integer | NO | `0` |
| 7 | `started_at` | timestamp with time zone | NO | `now()` |
| 8 | `completed_at` | timestamp with time zone | YES | — |
| 9 | `error_code` | character varying | YES | — |

**Constraints**

- `threat_intel_sync_runs_check` (CHECK): `CHECK (status::text = 'running'::text AND completed_at IS NULL OR status::text <> 'running'::text AND completed_at IS NOT NULL)`
- `threat_intel_sync_runs_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `threat_intel_sync_runs_query_window_hours_check` (CHECK): `CHECK (query_window_hours >= 1 AND query_window_hours <= 168)`
- `threat_intel_sync_runs_records_received_check` (CHECK): `CHECK (records_received >= 0)`
- `threat_intel_sync_runs_records_upserted_check` (CHECK): `CHECK (records_upserted >= 0)`
- `threat_intel_sync_runs_source_check` (CHECK): `CHECK (source::text = 'malwarebazaar'::text)`
- `threat_intel_sync_runs_status_check` (CHECK): `CHECK (status::text = ANY (ARRAY['running'::character varying, 'succeeded'::character varying, 'failed'::character varying]::text[]))`

**Indexes**

- `threat_intel_sync_runs_pkey`: `CREATE UNIQUE INDEX threat_intel_sync_runs_pkey ON private.threat_intel_sync_runs USING btree (id)`
- `threat_intel_sync_runs_source_started_idx`: `CREATE INDEX threat_intel_sync_runs_source_started_idx ON private.threat_intel_sync_runs USING btree (source, started_at DESC)`

**RLS policies**

- `threat_intel_sync_runs_service_only` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.user_connector_audit_log` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | bigint | NO | — |
| 2 | `user_id` | integer | NO | — |
| 3 | `provider` | text | YES | — |
| 4 | `action` | text | NO | — |
| 5 | `metadata` | jsonb | NO | `'{}'::jsonb` |
| 6 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `user_connector_audit_log_action_check` (CHECK): `CHECK (action = ANY (ARRAY['add'::text, 'validate'::text, 'rotate'::text, 'disconnect'::text, 'test'::text]))`
- `user_connector_audit_log_metadata_check` (CHECK): `CHECK (jsonb_typeof(metadata) = 'object'::text)`
- `user_connector_audit_log_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `user_connector_audit_log_provider_check` (CHECK): `CHECK (provider IS NULL OR (provider = ANY (ARRAY['openrouter'::text, 'gemini'::text, 'openai'::text, 'xai'::text])))`
- `user_connector_audit_log_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `user_connector_audit_log_owner_created_idx`: `CREATE INDEX user_connector_audit_log_owner_created_idx ON private.user_connector_audit_log USING btree (user_id, created_at DESC, id DESC)`
- `user_connector_audit_log_pkey`: `CREATE UNIQUE INDEX user_connector_audit_log_pkey ON private.user_connector_audit_log USING btree (id)`

**RLS policies**

- None recorded

### `private.user_connector_credentials` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | integer | NO | — |
| 3 | `provider` | text | NO | — |
| 4 | `secret_ciphertext` | text | NO | — |
| 5 | `secret_nonce` | text | NO | — |
| 6 | `secret_auth_tag` | text | NO | — |
| 7 | `secret_hint` | character varying | NO | — |
| 8 | `status` | text | NO | `'connected'::text` |
| 9 | `last_tested_at` | timestamp with time zone | YES | — |
| 10 | `last_error_code` | text | YES | — |
| 11 | `created_at` | timestamp with time zone | NO | `now()` |
| 12 | `updated_at` | timestamp with time zone | NO | `now()` |
| 13 | `secret_version` | smallint | NO | `1` |
| 14 | `secret_key_id` | text | NO | `'legacy'::text` |

**Constraints**

- `user_connector_credentials_ciphertext_length` (CHECK): `CHECK (length(secret_ciphertext) >= 16 AND length(secret_ciphertext) <= 8192)`
- `user_connector_credentials_nonce_length` (CHECK): `CHECK (length(secret_nonce) = 16)`
- `user_connector_credentials_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `user_connector_credentials_provider_check` (CHECK): `CHECK (provider = ANY (ARRAY['openrouter'::text, 'gemini'::text, 'openai'::text, 'xai'::text]))`
- `user_connector_credentials_secret_key_id_check` (CHECK): `CHECK (secret_key_id ~ '^[a-zA-Z0-9_]{1,40}$'::text)`
- `user_connector_credentials_secret_version_check` (CHECK): `CHECK (secret_version = ANY (ARRAY[1, 2]))`
- `user_connector_credentials_status_check` (CHECK): `CHECK (status = ANY (ARRAY['connected'::text, 'degraded'::text]))`
- `user_connector_credentials_tag_length` (CHECK): `CHECK (length(secret_auth_tag) = 24)`
- `user_connector_credentials_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- `user_connector_credentials_user_provider_unique` (UNIQUE): `UNIQUE (user_id, provider)`

**Indexes**

- `user_connector_credentials_pkey`: `CREATE UNIQUE INDEX user_connector_credentials_pkey ON private.user_connector_credentials USING btree (id)`
- `user_connector_credentials_user_provider_unique`: `CREATE UNIQUE INDEX user_connector_credentials_user_provider_unique ON private.user_connector_credentials USING btree (user_id, provider)`
- `user_connector_credentials_user_updated_idx`: `CREATE INDEX user_connector_credentials_user_updated_idx ON private.user_connector_credentials USING btree (user_id, updated_at DESC)`

**RLS policies**

- `server_only_deny_browser` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.user_connector_rate_limits` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `user_id` | integer | NO | — |
| 2 | `window_start` | timestamp with time zone | NO | — |
| 3 | `request_count` | integer | NO | `0` |

**Constraints**

- `user_connector_rate_limits_pkey` (PRIMARY KEY): `PRIMARY KEY (user_id, window_start)`
- `user_connector_rate_limits_request_count_check` (CHECK): `CHECK (request_count >= 0 AND request_count <= 5)`
- `user_connector_rate_limits_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `user_connector_rate_limits_pkey`: `CREATE UNIQUE INDEX user_connector_rate_limits_pkey ON private.user_connector_rate_limits USING btree (user_id, window_start)`

**RLS policies**

- `server_only_deny_browser` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.workdesk_conversation_messages` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | integer | NO | — |
| 3 | `conversation_id` | uuid | NO | — |
| 4 | `task_id` | uuid | NO | — |
| 5 | `role` | text | NO | — |
| 6 | `content` | text | NO | `''::text` |
| 7 | `status` | text | NO | `'completed'::text` |
| 8 | `provider` | text | YES | — |
| 9 | `model` | text | YES | — |
| 10 | `error_code` | text | YES | — |
| 11 | `usage_json` | jsonb | NO | `'{}'::jsonb` |
| 12 | `created_at` | timestamp with time zone | NO | `now()` |
| 13 | `updated_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `workdesk_conversation_messages_conversation_owner_fk` (FOREIGN KEY): `FOREIGN KEY (conversation_id, user_id) REFERENCES private.workdesk_text_conversations(id, user_id) ON DELETE CASCADE`
- `workdesk_conversation_messages_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `workdesk_conversation_messages_role_check` (CHECK): `CHECK (role = ANY (ARRAY['user'::text, 'assistant'::text]))`
- `workdesk_conversation_messages_status_check` (CHECK): `CHECK (status = ANY (ARRAY['queued'::text, 'running'::text, 'streaming'::text, 'completed'::text, 'failed'::text, 'cancelled'::text]))`
- `workdesk_conversation_messages_task_owner_fk` (FOREIGN KEY): `FOREIGN KEY (task_id, user_id) REFERENCES private.workdesk_text_tasks(id, user_id) ON DELETE CASCADE`
- `workdesk_conversation_messages_task_role_unique` (UNIQUE): `UNIQUE (task_id, role)`
- `workdesk_conversation_messages_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `workdesk_conversation_messages_owner_conversation_created_idx`: `CREATE INDEX workdesk_conversation_messages_owner_conversation_created_idx ON private.workdesk_conversation_messages USING btree (user_id, conversation_id, created_at, id)`
- `workdesk_conversation_messages_owner_created_idx`: `CREATE INDEX workdesk_conversation_messages_owner_created_idx ON private.workdesk_conversation_messages USING btree (user_id, created_at DESC)`
- `workdesk_conversation_messages_pkey`: `CREATE UNIQUE INDEX workdesk_conversation_messages_pkey ON private.workdesk_conversation_messages USING btree (id)`
- `workdesk_conversation_messages_task_role_unique`: `CREATE UNIQUE INDEX workdesk_conversation_messages_task_role_unique ON private.workdesk_conversation_messages USING btree (task_id, role)`

**RLS policies**

- None recorded

### `private.workdesk_text_conversations` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | integer | NO | — |
| 3 | `title` | text | NO | `'নতুন কথোপকথন'::text` |
| 4 | `created_at` | timestamp with time zone | NO | `now()` |
| 5 | `updated_at` | timestamp with time zone | NO | `now()` |
| 6 | `pinned_at` | timestamp with time zone | YES | — |
| 7 | `archived_at` | timestamp with time zone | YES | — |
| 8 | `deleted_at` | timestamp with time zone | YES | — |

**Constraints**

- `workdesk_text_conversations_id_user_id_key` (UNIQUE): `UNIQUE (id, user_id)`
- `workdesk_text_conversations_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `workdesk_text_conversations_title_check` (CHECK): `CHECK (char_length(title) >= 1 AND char_length(title) <= 160)`
- `workdesk_text_conversations_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `workdesk_text_conversations_id_user_id_key`: `CREATE UNIQUE INDEX workdesk_text_conversations_id_user_id_key ON private.workdesk_text_conversations USING btree (id, user_id)`
- `workdesk_text_conversations_owner_pinned_updated_idx`: `CREATE INDEX workdesk_text_conversations_owner_pinned_updated_idx ON private.workdesk_text_conversations USING btree (user_id, pinned_at DESC, updated_at DESC) WHERE (deleted_at IS NULL)`
- `workdesk_text_conversations_pkey`: `CREATE UNIQUE INDEX workdesk_text_conversations_pkey ON private.workdesk_text_conversations USING btree (id)`
- `workdesk_text_conversations_user_updated_idx`: `CREATE INDEX workdesk_text_conversations_user_updated_idx ON private.workdesk_text_conversations USING btree (user_id, updated_at DESC)`

**RLS policies**

- None recorded

### `private.workdesk_text_task_events` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | bigint | NO | — |
| 2 | `task_id` | uuid | NO | — |
| 3 | `user_id` | integer | NO | — |
| 4 | `event_type` | text | NO | — |
| 5 | `attempt_count` | smallint | NO | `0` |
| 6 | `detail_json` | jsonb | NO | `'{}'::jsonb` |
| 7 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `workdesk_text_task_events_attempt_count_check` (CHECK): `CHECK (attempt_count >= 0)`
- `workdesk_text_task_events_event_type_check` (CHECK): `CHECK (event_type = ANY (ARRAY['created'::text, 'claimed'::text, 'retry_scheduled'::text, 'completed'::text, 'failed'::text, 'cancelled'::text, 'edited'::text]))`
- `workdesk_text_task_events_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `workdesk_text_task_events_task_id_fkey` (FOREIGN KEY): `FOREIGN KEY (task_id) REFERENCES private.workdesk_text_tasks(id) ON DELETE CASCADE`
- `workdesk_text_task_events_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `workdesk_text_task_events_pkey`: `CREATE UNIQUE INDEX workdesk_text_task_events_pkey ON private.workdesk_text_task_events USING btree (id)`
- `workdesk_text_task_events_task_created_idx`: `CREATE INDEX workdesk_text_task_events_task_created_idx ON private.workdesk_text_task_events USING btree (task_id, created_at)`
- `workdesk_text_task_events_user_created_idx`: `CREATE INDEX workdesk_text_task_events_user_created_idx ON private.workdesk_text_task_events USING btree (user_id, created_at)`

**RLS policies**

- `workdesk_text_task_events_service_only` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.workdesk_text_tasks` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | integer | NO | — |
| 3 | `idempotency_key` | character varying | NO | — |
| 4 | `language` | text | NO | `'bn'::text` |
| 5 | `prompt` | text | NO | — |
| 6 | `status` | text | NO | `'queued'::text` |
| 7 | `result_text` | text | YES | — |
| 8 | `provider` | text | YES | — |
| 9 | `model` | text | YES | — |
| 10 | `error_code` | character varying | YES | — |
| 11 | `created_at` | timestamp with time zone | NO | `now()` |
| 12 | `updated_at` | timestamp with time zone | NO | `now()` |
| 13 | `completed_at` | timestamp with time zone | YES | — |
| 14 | `attempt_count` | smallint | NO | `0` |
| 15 | `max_attempts` | smallint | NO | `3` |
| 16 | `next_retry_at` | timestamp with time zone | YES | — |
| 17 | `lease_token` | uuid | YES | — |
| 18 | `lease_expires_at` | timestamp with time zone | YES | — |
| 19 | `cancel_requested_at` | timestamp with time zone | YES | — |
| 20 | `error_message` | character varying | YES | — |
| 21 | `edited_result_text` | text | YES | — |
| 22 | `edited_result_updated_at` | timestamp with time zone | YES | — |
| 23 | `requested_provider` | text | YES | — |
| 24 | `provider_consent_at` | timestamp with time zone | YES | — |
| 25 | `provider_charge_status` | text | NO | `'not_applicable'::text` |
| 26 | `requested_model` | text | YES | — |
| 27 | `conversation_id` | uuid | NO | — |
| 28 | `usage_json` | jsonb | NO | `'{}'::jsonb` |
| 29 | `provider_outcome_status` | text | NO | `'not_started'::text` |

**Constraints**

- `workdesk_text_tasks_attempt_count_check` (CHECK): `CHECK (attempt_count >= 0)`
- `workdesk_text_tasks_conversation_owner_fk` (FOREIGN KEY): `FOREIGN KEY (conversation_id, user_id) REFERENCES private.workdesk_text_conversations(id, user_id) ON DELETE CASCADE`
- `workdesk_text_tasks_edited_result_length_check` (CHECK): `CHECK (edited_result_text IS NULL OR length(edited_result_text) >= 1 AND length(edited_result_text) <= 250000)`
- `workdesk_text_tasks_language_check` (CHECK): `CHECK (language = ANY (ARRAY['bn'::text, 'en'::text, 'auto'::text]))`
- `workdesk_text_tasks_max_attempts_check` (CHECK): `CHECK (max_attempts >= 1 AND max_attempts <= 5)`
- `workdesk_text_tasks_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `workdesk_text_tasks_prompt_check` (CHECK): `CHECK (length(prompt) >= 3 AND length(prompt) <= 12000)`
- `workdesk_text_tasks_provider_charge_status_check` (CHECK): `CHECK (provider_charge_status = ANY (ARRAY['not_applicable'::text, 'not_submitted'::text, 'submitted'::text, 'unknown'::text]))`
- `workdesk_text_tasks_provider_consent_check` (CHECK): `CHECK (requested_provider = 'gemini'::text AND provider_consent_at IS NOT NULL OR requested_provider IS DISTINCT FROM 'gemini'::text AND provider_consent_at IS NULL)`
- `workdesk_text_tasks_provider_outcome_status_check` (CHECK): `CHECK (provider_outcome_status = ANY (ARRAY['not_started'::text, 'in_flight'::text, 'unknown'::text, 'response_received'::text]))`
- `workdesk_text_tasks_requested_model_free_check` (CHECK): `CHECK (requested_model IS NULL OR char_length(requested_model) >= 1 AND char_length(requested_model) <= 160 AND requested_model ~~ '%:free'::text)`
- `workdesk_text_tasks_requested_provider_check` (CHECK): `CHECK (requested_provider IS NULL OR (requested_provider = ANY (ARRAY['openrouter'::text, 'gemini'::text])))`
- `workdesk_text_tasks_status_check` (CHECK): `CHECK (status = ANY (ARRAY['queued'::text, 'running'::text, 'retry_wait'::text, 'completed'::text, 'failed'::text, 'cancelled'::text]))`
- `workdesk_text_tasks_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`
- `workdesk_text_tasks_user_idempotency_unique` (UNIQUE): `UNIQUE (user_id, idempotency_key)`

**Indexes**

- `workdesk_text_tasks_conversation_created_idx`: `CREATE INDEX workdesk_text_tasks_conversation_created_idx ON private.workdesk_text_tasks USING btree (user_id, conversation_id, created_at DESC)`
- `workdesk_text_tasks_id_user_unique`: `CREATE UNIQUE INDEX workdesk_text_tasks_id_user_unique ON private.workdesk_text_tasks USING btree (id, user_id)`
- `workdesk_text_tasks_lease_idx`: `CREATE INDEX workdesk_text_tasks_lease_idx ON private.workdesk_text_tasks USING btree (lease_expires_at)`
- `workdesk_text_tasks_owner_created_idx`: `CREATE INDEX workdesk_text_tasks_owner_created_idx ON private.workdesk_text_tasks USING btree (user_id, created_at DESC)`
- `workdesk_text_tasks_pkey`: `CREATE UNIQUE INDEX workdesk_text_tasks_pkey ON private.workdesk_text_tasks USING btree (id)`
- `workdesk_text_tasks_queue_idx`: `CREATE INDEX workdesk_text_tasks_queue_idx ON private.workdesk_text_tasks USING btree (status, created_at)`
- `workdesk_text_tasks_retry_safe_idx`: `CREATE INDEX workdesk_text_tasks_retry_safe_idx ON private.workdesk_text_tasks USING btree (user_id, status, provider_outcome_status, created_at DESC) WHERE (status = 'failed'::text)`
- `workdesk_text_tasks_user_idempotency_unique`: `CREATE UNIQUE INDEX workdesk_text_tasks_user_idempotency_unique ON private.workdesk_text_tasks USING btree (user_id, idempotency_key)`

**RLS policies**

- `workdesk_text_tasks_deny_browser` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `private.workdesk_usage_events` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | integer | NO | — |
| 3 | `task_id` | uuid | NO | — |
| 4 | `provider` | text | NO | — |
| 5 | `model` | text | YES | — |
| 6 | `input_tokens` | bigint | YES | — |
| 7 | `output_tokens` | bigint | YES | — |
| 8 | `total_tokens` | bigint | YES | — |
| 9 | `provider_cost_usd` | numeric | YES | — |
| 10 | `billing_scope` | text | NO | — |
| 11 | `reported` | boolean | NO | `false` |
| 12 | `usage_json` | jsonb | NO | `'{}'::jsonb` |
| 13 | `created_at` | timestamp with time zone | NO | `now()` |
| 14 | `upstream_provider` | text | YES | — |
| 15 | `provider_request_id` | text | YES | — |

**Constraints**

- `workdesk_usage_events_billing_scope_check` (CHECK): `CHECK (billing_scope = ANY (ARRAY['platform'::text, 'byok'::text]))`
- `workdesk_usage_events_input_tokens_check` (CHECK): `CHECK (input_tokens IS NULL OR input_tokens >= 0)`
- `workdesk_usage_events_output_tokens_check` (CHECK): `CHECK (output_tokens IS NULL OR output_tokens >= 0)`
- `workdesk_usage_events_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `workdesk_usage_events_provider_cost_usd_check` (CHECK): `CHECK (provider_cost_usd IS NULL OR provider_cost_usd >= 0::numeric)`
- `workdesk_usage_events_task_owner_fk` (FOREIGN KEY): `FOREIGN KEY (task_id, user_id) REFERENCES private.workdesk_text_tasks(id, user_id) ON DELETE CASCADE`
- `workdesk_usage_events_task_unique` (UNIQUE): `UNIQUE (task_id)`
- `workdesk_usage_events_total_tokens_check` (CHECK): `CHECK (total_tokens IS NULL OR total_tokens >= 0)`
- `workdesk_usage_events_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `workdesk_usage_events_owner_created_idx`: `CREATE INDEX workdesk_usage_events_owner_created_idx ON private.workdesk_usage_events USING btree (user_id, created_at DESC)`
- `workdesk_usage_events_pkey`: `CREATE UNIQUE INDEX workdesk_usage_events_pkey ON private.workdesk_usage_events USING btree (id)`
- `workdesk_usage_events_task_unique`: `CREATE UNIQUE INDEX workdesk_usage_events_task_unique ON private.workdesk_usage_events USING btree (task_id)`

**RLS policies**

- None recorded

### `public.access_cases` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('access_cases_id_seq'::regclass)` |
| 2 | `userId` | integer | NO | — |
| 3 | `title` | character varying | NO | — |
| 4 | `workflow` | text | NO | — |
| 5 | `language` | character varying | NO | `'bn'::character varying` |
| 6 | `riskLevel` | text | NO | `'medium'::text` |
| 7 | `status` | text | NO | `'draft'::text` |
| 8 | `notes` | text | YES | — |
| 9 | `createdAt` | timestamp without time zone | NO | `now()` |
| 10 | `updatedAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `access_cases_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `access_cases_pkey`: `CREATE UNIQUE INDEX access_cases_pkey ON public.access_cases USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.agent_traces` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('agent_traces_id_seq'::regclass)` |
| 2 | `userId` | integer | NO | — |
| 3 | `traceKey` | character varying | NO | — |
| 4 | `agentId` | character varying | NO | — |
| 5 | `agentName` | character varying | NO | — |
| 6 | `department` | character varying | NO | — |
| 7 | `status` | text | NO | — |
| 8 | `providerMode` | text | NO | — |
| 9 | `requestLabel` | character varying | NO | — |
| 10 | `evidenceCount` | integer | NO | `0` |
| 11 | `approvalRequired` | integer | NO | `0` |
| 12 | `startedAt` | timestamp without time zone | NO | — |
| 13 | `endedAt` | timestamp without time zone | YES | — |
| 14 | `steps` | text | NO | — |
| 15 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `agent_traces_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `agent_traces_user_key_unique` (UNIQUE): `UNIQUE ("userId", "traceKey")`

**Indexes**

- `agent_traces_owner_created_idx`: `CREATE INDEX agent_traces_owner_created_idx ON public.agent_traces USING btree ("userId", "createdAt")`
- `agent_traces_pkey`: `CREATE UNIQUE INDEX agent_traces_pkey ON public.agent_traces USING btree (id)`
- `agent_traces_user_key_unique`: `CREATE UNIQUE INDEX agent_traces_user_key_unique ON public.agent_traces USING btree ("userId", "traceKey")`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.ai_provider_rate_limits` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `subject_hash` | character varying | NO | — |
| 2 | `window_start` | timestamp with time zone | NO | — |
| 3 | `request_count` | smallint | NO | `1` |
| 4 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `ai_provider_rate_limits_count_check` (CHECK): `CHECK (request_count >= 1 AND request_count <= 5)`
- `ai_provider_rate_limits_hash_check` (CHECK): `CHECK (subject_hash::text ~ '^[0-9a-f]{64}$'::text)`
- `ai_provider_rate_limits_pkey` (PRIMARY KEY): `PRIMARY KEY (subject_hash, window_start)`

**Indexes**

- `ai_provider_rate_limits_pkey`: `CREATE UNIQUE INDEX ai_provider_rate_limits_pkey ON public.ai_provider_rate_limits USING btree (subject_hash, window_start)`
- `ai_provider_rate_limits_window_idx`: `CREATE INDEX ai_provider_rate_limits_window_idx ON public.ai_provider_rate_limits USING btree (window_start)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.ai_usage_logs` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | bigint | NO | — |
| 2 | `created_at` | timestamp with time zone | NO | `now()` |
| 3 | `user_id` | uuid | YES | — |
| 4 | `request_id` | text | YES | — |
| 5 | `action` | text | NO | — |
| 6 | `plan` | text | YES | — |
| 7 | `model` | text | YES | — |
| 8 | `ok` | boolean | NO | — |
| 9 | `error_code` | text | YES | — |
| 10 | `prompt_tokens` | integer | YES | — |
| 11 | `completion_tokens` | integer | YES | — |
| 12 | `audio_seconds` | numeric | YES | — |
| 13 | `latency_ms` | integer | YES | — |

**Constraints**

- `ai_usage_logs_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `ai_usage_logs_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL`

**Indexes**

- `ai_usage_logs_created_idx`: `CREATE INDEX ai_usage_logs_created_idx ON public.ai_usage_logs USING btree (created_at DESC)`
- `ai_usage_logs_pkey`: `CREATE UNIQUE INDEX ai_usage_logs_pkey ON public.ai_usage_logs USING btree (id)`
- `ai_usage_logs_user_created_idx`: `CREATE INDEX ai_usage_logs_user_created_idx ON public.ai_usage_logs USING btree (user_id, created_at DESC)`

**RLS policies**

- `server_only_deny_browser` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.api_keys` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | uuid | NO | `auth.uid()` |
| 3 | `workspace_id` | uuid | YES | — |
| 4 | `provider` | text | NO | — |
| 5 | `encrypted_key` | bytea | NO | — |
| 6 | `iv` | bytea | NO | — |
| 7 | `auth_tag` | bytea | NO | — |
| 8 | `wrapped_dek` | bytea | YES | — |
| 9 | `key_version` | integer | NO | `1` |
| 10 | `fingerprint_last4` | text | YES | — |
| 11 | `status` | text | NO | `'active'::text` |
| 12 | `created_at` | timestamp with time zone | NO | `now()` |
| 13 | `updated_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `api_keys_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `api_keys_provider_check` (CHECK): `CHECK (provider = ANY (ARRAY['openai'::text, 'anthropic'::text, 'openrouter'::text, 'google'::text, 'other'::text]))`
- `api_keys_status_check` (CHECK): `CHECK (status = ANY (ARRAY['active'::text, 'revoked'::text, 'expired'::text]))`
- `api_keys_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `api_keys_user_id_provider_key` (UNIQUE): `UNIQUE (user_id, provider)`
- `api_keys_workspace_id_fkey` (FOREIGN KEY): `FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE`
- `api_keys_workspace_id_provider_key` (UNIQUE): `UNIQUE (workspace_id, provider)`

**Indexes**

- `api_keys_pkey`: `CREATE UNIQUE INDEX api_keys_pkey ON public.api_keys USING btree (id)`
- `api_keys_user_id_provider_key`: `CREATE UNIQUE INDEX api_keys_user_id_provider_key ON public.api_keys USING btree (user_id, provider)`
- `api_keys_workspace_id_provider_key`: `CREATE UNIQUE INDEX api_keys_workspace_id_provider_key ON public.api_keys USING btree (workspace_id, provider)`

**RLS policies**

- `delete_own_api_keys` — PERMISSIVE, roles `{authenticated}`, command `DELETE`; USING: `((user_id = auth.uid()) AND (workspace_id IS NULL))`; WITH CHECK: `—`
- `insert_own_api_keys` — PERMISSIVE, roles `{authenticated}`, command `INSERT`; USING: `—`; WITH CHECK: `((user_id = auth.uid()) AND (workspace_id IS NULL))`
- `select_own_api_keys` — PERMISSIVE, roles `{authenticated}`, command `SELECT`; USING: `((user_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM workspace_members m
  WHERE ((m.workspace_id = api_keys.workspace_id) AND (m.user_id = auth.uid())))))`; WITH CHECK: `—`
- `update_own_api_keys` — PERMISSIVE, roles `{authenticated}`, command `UPDATE`; USING: `((user_id = auth.uid()) AND (workspace_id IS NULL))`; WITH CHECK: `((user_id = auth.uid()) AND (workspace_id IS NULL))`

### `public.benchmark_runs` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('benchmark_runs_id_seq'::regclass)` |
| 2 | `suiteVersion` | character varying | NO | — |
| 3 | `language` | character varying | NO | `'bn'::character varying` |
| 4 | `status` | text | NO | — |
| 5 | `scoreBps` | integer | NO | — |
| 6 | `sampleCount` | integer | NO | `0` |
| 7 | `resultJson` | text | NO | — |
| 8 | `createdBy` | integer | NO | — |
| 9 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `benchmark_runs_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `benchmark_runs_pkey`: `CREATE UNIQUE INDEX benchmark_runs_pkey ON public.benchmark_runs USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.billing_webhook_events` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('billing_webhook_events_id_seq'::regclass)` |
| 2 | `provider` | character varying | NO | — |
| 3 | `eventId` | character varying | NO | — |
| 4 | `eventType` | character varying | NO | — |
| 5 | `signatureVerified` | integer | NO | `0` |
| 6 | `status` | text | NO | `'received'::text` |
| 7 | `requestId` | character varying | YES | — |
| 8 | `processedAt` | timestamp without time zone | YES | — |
| 9 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `billing_webhook_events_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `billing_webhook_provider_event_unique` (UNIQUE): `UNIQUE (provider, "eventId")`

**Indexes**

- `billing_webhook_events_pkey`: `CREATE UNIQUE INDEX billing_webhook_events_pkey ON public.billing_webhook_events USING btree (id)`
- `billing_webhook_provider_event_unique`: `CREATE UNIQUE INDEX billing_webhook_provider_event_unique ON public.billing_webhook_events USING btree (provider, "eventId")`
- `billing_webhook_status_created_idx`: `CREATE INDEX billing_webhook_status_created_idx ON public.billing_webhook_events USING btree (status, "createdAt")`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.changelog_entries` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('changelog_entries_id_seq'::regclass)` |
| 2 | `version` | character varying | NO | — |
| 3 | `title` | character varying | NO | — |
| 4 | `summary` | character varying | NO | — |
| 5 | `content` | text | NO | — |
| 6 | `category` | text | NO | `'feature'::text` |
| 7 | `status` | text | NO | `'draft'::text` |
| 8 | `publishedAt` | timestamp without time zone | YES | — |
| 9 | `createdBy` | integer | YES | — |
| 10 | `createdAt` | timestamp without time zone | NO | `now()` |
| 11 | `updatedAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `changelog_entries_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `changelog_entries_pkey`: `CREATE UNIQUE INDEX changelog_entries_pkey ON public.changelog_entries USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.conversations` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | uuid | NO | `auth.uid()` |
| 3 | `title` | text | NO | `'New conversation'::text` |
| 4 | `last_activity_at` | timestamp with time zone | NO | `now()` |
| 5 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `conversations_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `conversations_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

**Indexes**

- `conversations_pkey`: `CREATE UNIQUE INDEX conversations_pkey ON public.conversations USING btree (id)`
- `idx_conversations_user_activity`: `CREATE INDEX idx_conversations_user_activity ON public.conversations USING btree (user_id, last_activity_at DESC)`

**RLS policies**

- `delete_own_conversations` — PERMISSIVE, roles `{authenticated}`, command `DELETE`; USING: `(user_id = auth.uid())`; WITH CHECK: `—`
- `insert_own_conversations` — PERMISSIVE, roles `{authenticated}`, command `INSERT`; USING: `—`; WITH CHECK: `(user_id = auth.uid())`
- `select_own_conversations` — PERMISSIVE, roles `{authenticated}`, command `SELECT`; USING: `(user_id = auth.uid())`; WITH CHECK: `—`
- `update_own_conversations` — PERMISSIVE, roles `{authenticated}`, command `UPDATE`; USING: `(user_id = auth.uid())`; WITH CHECK: `(user_id = auth.uid())`

### `public.creative_requests` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('creative_requests_id_seq'::regclass)` |
| 2 | `userId` | integer | NO | — |
| 3 | `prompt` | text | NO | — |
| 4 | `tier` | text | NO | `'free'::text` |
| 5 | `status` | text | NO | `'queued'::text` |
| 6 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `creative_requests_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `creative_requests_pkey`: `CREATE UNIQUE INDEX creative_requests_pkey ON public.creative_requests USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.data_lifecycle_events` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('data_lifecycle_events_id_seq'::regclass)` |
| 2 | `userId` | integer | YES | — |
| 3 | `subjectType` | character varying | NO | — |
| 4 | `subjectId` | character varying | NO | — |
| 5 | `action` | text | NO | — |
| 6 | `outcome` | text | NO | — |
| 7 | `evidenceHash` | character varying | YES | — |
| 8 | `requestId` | character varying | YES | — |
| 9 | `details` | character varying | YES | — |
| 10 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `data_lifecycle_events_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `data_lifecycle_events_pkey`: `CREATE UNIQUE INDEX data_lifecycle_events_pkey ON public.data_lifecycle_events USING btree (id)`
- `data_lifecycle_subject_idx`: `CREATE INDEX data_lifecycle_subject_idx ON public.data_lifecycle_events USING btree ("subjectType", "subjectId", "createdAt")`
- `data_lifecycle_user_idx`: `CREATE INDEX data_lifecycle_user_idx ON public.data_lifecycle_events USING btree ("userId", "createdAt")`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.deletion_requests` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('deletion_requests_id_seq'::regclass)` |
| 2 | `email` | character varying | NO | — |
| 3 | `userId` | integer | YES | — |
| 4 | `scope` | text | NO | `'account'::text` |
| 5 | `details` | character varying | YES | — |
| 6 | `identityConfirmed` | integer | NO | `0` |
| 7 | `status` | text | NO | `'pending'::text` |
| 8 | `reviewedBy` | integer | YES | — |
| 9 | `reviewedAt` | timestamp without time zone | YES | — |
| 10 | `operatorNote` | character varying | YES | — |
| 11 | `createdAt` | timestamp without time zone | NO | `now()` |
| 12 | `updatedAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `deletion_requests_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `deletion_requests_pkey`: `CREATE UNIQUE INDEX deletion_requests_pkey ON public.deletion_requests USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.dsai_r2_usage_counters` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `period_start` | date | NO | — |
| 2 | `metric` | text | NO | — |
| 3 | `used` | bigint | NO | `0` |
| 4 | `updated_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `dsai_r2_usage_counters_metric_check` (CHECK): `CHECK (metric = ANY (ARRAY['class_a'::text, 'class_b'::text, 'stored_bytes'::text]))`
- `dsai_r2_usage_counters_pkey` (PRIMARY KEY): `PRIMARY KEY (period_start, metric)`
- `dsai_r2_usage_counters_used_check` (CHECK): `CHECK (used >= 0)`

**Indexes**

- `dsai_r2_usage_counters_pkey`: `CREATE UNIQUE INDEX dsai_r2_usage_counters_pkey ON public.dsai_r2_usage_counters USING btree (period_start, metric)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.file_assets` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('file_assets_id_seq'::regclass)` |
| 2 | `userId` | integer | NO | — |
| 3 | `storageKey` | character varying | NO | — |
| 4 | `originalName` | character varying | NO | — |
| 5 | `mimeType` | character varying | NO | — |
| 6 | `byteSize` | integer | NO | — |
| 7 | `sha256` | character varying | NO | — |
| 8 | `scanStatus` | text | NO | `'quarantined'::text` |
| 9 | `scanProvider` | character varying | YES | — |
| 10 | `scanMessage` | character varying | YES | — |
| 11 | `retentionExpiresAt` | timestamp without time zone | NO | — |
| 12 | `scannedAt` | timestamp without time zone | YES | — |
| 13 | `deletedAt` | timestamp without time zone | YES | — |
| 14 | `createdAt` | timestamp without time zone | NO | `now()` |
| 15 | `updatedAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `file_assets_disallow_unscanned_validated_status` (CHECK): `CHECK ("scanStatus" <> 'validated'::text)`
- `file_assets_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `file_assets_storageKey_unique` (UNIQUE): `UNIQUE ("storageKey")`

**Indexes**

- `file_assets_pkey`: `CREATE UNIQUE INDEX file_assets_pkey ON public.file_assets USING btree (id)`
- `file_assets_retention_idx`: `CREATE INDEX file_assets_retention_idx ON public.file_assets USING btree ("retentionExpiresAt", "scanStatus")`
- `file_assets_storageKey_unique`: `CREATE UNIQUE INDEX "file_assets_storageKey_unique" ON public.file_assets USING btree ("storageKey")`
- `file_assets_user_status_idx`: `CREATE INDEX file_assets_user_status_idx ON public.file_assets USING btree ("userId", "scanStatus")`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.generated_images` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | integer | NO | — |
| 3 | `prompt` | text | NO | — |
| 4 | `model` | text | NO | — |
| 5 | `storage_path` | text | NO | — |
| 6 | `mime_type` | text | NO | — |
| 7 | `byte_size` | integer | NO | — |
| 8 | `status` | text | NO | `'completed'::text` |
| 9 | `provider_cost_usd` | numeric | YES | — |
| 10 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `generated_images_byte_size_check` (CHECK): `CHECK (byte_size > 0 AND byte_size <= 10485760)`
- `generated_images_mime_type_check` (CHECK): `CHECK (mime_type = ANY (ARRAY['image/png'::text, 'image/jpeg'::text, 'image/webp'::text]))`
- `generated_images_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `generated_images_prompt_check` (CHECK): `CHECK (char_length(prompt) >= 3 AND char_length(prompt) <= 4000)`
- `generated_images_status_check` (CHECK): `CHECK (status = ANY (ARRAY['completed'::text, 'failed'::text]))`
- `generated_images_storage_path_key` (UNIQUE): `UNIQUE (storage_path)`
- `generated_images_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `generated_images_pkey`: `CREATE UNIQUE INDEX generated_images_pkey ON public.generated_images USING btree (id)`
- `generated_images_storage_path_key`: `CREATE UNIQUE INDEX generated_images_storage_path_key ON public.generated_images USING btree (storage_path)`
- `generated_images_user_created_idx`: `CREATE INDEX generated_images_user_created_idx ON public.generated_images USING btree (user_id, created_at DESC)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.image_generation_daily_users` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `usage_date` | date | NO | — |
| 2 | `user_id` | integer | NO | — |
| 3 | `reservations` | smallint | NO | `0` |
| 4 | `successful_count` | smallint | NO | `0` |
| 5 | `created_at` | timestamp with time zone | NO | `now()` |
| 6 | `last_reserved_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `image_generation_daily_users_pkey` (PRIMARY KEY): `PRIMARY KEY (usage_date, user_id)`
- `image_generation_daily_users_reservations_check` (CHECK): `CHECK (reservations >= 0 AND reservations <= 2)`
- `image_generation_daily_users_successful_count_check` (CHECK): `CHECK (successful_count >= 0 AND successful_count <= 2)`
- `image_generation_daily_users_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `image_generation_daily_users_date_idx`: `CREATE INDEX image_generation_daily_users_date_idx ON public.image_generation_daily_users USING btree (usage_date)`
- `image_generation_daily_users_pkey`: `CREATE UNIQUE INDEX image_generation_daily_users_pkey ON public.image_generation_daily_users USING btree (usage_date, user_id)`
- `image_generation_daily_users_user_idx`: `CREATE INDEX image_generation_daily_users_user_idx ON public.image_generation_daily_users USING btree (user_id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.image_generation_usage` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `user_id` | integer | NO | — |
| 2 | `usage_date` | date | NO | `(timezone('utc'::text, now()))::date` |
| 3 | `request_count` | smallint | NO | `0` |

**Constraints**

- `image_generation_usage_pkey` (PRIMARY KEY): `PRIMARY KEY (user_id, usage_date)`
- `image_generation_usage_request_count_check` (CHECK): `CHECK (request_count >= 0 AND request_count <= 2)`
- `image_generation_usage_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `image_generation_usage_pkey`: `CREATE UNIQUE INDEX image_generation_usage_pkey ON public.image_generation_usage USING btree (user_id, usage_date)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.inference_usage` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | uuid | NO | `auth.uid()` |
| 3 | `conversation_id` | uuid | YES | — |
| 4 | `message_id` | uuid | YES | — |
| 5 | `provider` | text | YES | — |
| 6 | `model_label` | text | YES | — |
| 7 | `outcome` | text | NO | `'pending'::text` |
| 8 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `inference_usage_conversation_id_fkey` (FOREIGN KEY): `FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL`
- `inference_usage_message_id_fkey` (FOREIGN KEY): `FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE SET NULL`
- `inference_usage_outcome_check` (CHECK): `CHECK (outcome = ANY (ARRAY['completed'::text, 'pending'::text, 'failed'::text]))`
- `inference_usage_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `inference_usage_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

**Indexes**

- `idx_usage_user_time`: `CREATE INDEX idx_usage_user_time ON public.inference_usage USING btree (user_id, created_at DESC)`
- `inference_usage_pkey`: `CREATE UNIQUE INDEX inference_usage_pkey ON public.inference_usage USING btree (id)`

**RLS policies**

- `select_own_usage` — PERMISSIVE, roles `{authenticated}`, command `SELECT`; USING: `(user_id = auth.uid())`; WITH CHECK: `—`

### `public.integration_connectors` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('integration_connectors_id_seq'::regclass)` |
| 2 | `slug` | character varying | NO | — |
| 3 | `label` | character varying | NO | — |
| 4 | `category` | text | NO | — |
| 5 | `enabled` | integer | NO | `0` |
| 6 | `status` | text | NO | `'disabled'::text` |
| 7 | `lastCheckedAt` | timestamp without time zone | YES | — |
| 8 | `lastError` | text | YES | — |
| 9 | `createdAt` | timestamp without time zone | NO | `now()` |
| 10 | `updatedAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `integration_connectors_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `integration_connectors_slug_unique` (UNIQUE): `UNIQUE (slug)`

**Indexes**

- `integration_connectors_pkey`: `CREATE UNIQUE INDEX integration_connectors_pkey ON public.integration_connectors USING btree (id)`
- `integration_connectors_slug_unique`: `CREATE UNIQUE INDEX integration_connectors_slug_unique ON public.integration_connectors USING btree (slug)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.key_audit_logs` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | uuid | YES | — |
| 3 | `key_id` | uuid | YES | — |
| 4 | `action` | text | NO | — |
| 5 | `actor_ip` | text | YES | — |
| 6 | `metadata` | jsonb | NO | `'{}'::jsonb` |
| 7 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `key_audit_logs_action_check` (CHECK): `CHECK (action = ANY (ARRAY['create'::text, 'validate'::text, 'rotate'::text, 'revoke'::text, 'use'::text]))`
- `key_audit_logs_key_id_fkey` (FOREIGN KEY): `FOREIGN KEY (key_id) REFERENCES api_keys(id) ON DELETE SET NULL`
- `key_audit_logs_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `key_audit_logs_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL`

**Indexes**

- `idx_audit_user_time`: `CREATE INDEX idx_audit_user_time ON public.key_audit_logs USING btree (user_id, created_at DESC)`
- `key_audit_logs_pkey`: `CREATE UNIQUE INDEX key_audit_logs_pkey ON public.key_audit_logs USING btree (id)`

**RLS policies**

- `select_own_audit` — PERMISSIVE, roles `{authenticated}`, command `SELECT`; USING: `(user_id = auth.uid())`; WITH CHECK: `—`

### `public.key_delegations` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `key_id` | uuid | NO | — |
| 3 | `user_id` | uuid | NO | `auth.uid()` |
| 4 | `granted_by` | uuid | YES | — |
| 5 | `status` | text | NO | `'active'::text` |
| 6 | `permissions` | jsonb | NO | `'[]'::jsonb` |
| 7 | `created_at` | timestamp with time zone | NO | `now()` |
| 8 | `updated_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `key_delegations_granted_by_fkey` (FOREIGN KEY): `FOREIGN KEY (granted_by) REFERENCES auth.users(id) ON DELETE SET NULL`
- `key_delegations_key_id_fkey` (FOREIGN KEY): `FOREIGN KEY (key_id) REFERENCES api_keys(id) ON DELETE CASCADE`
- `key_delegations_key_id_user_id_key` (UNIQUE): `UNIQUE (key_id, user_id)`
- `key_delegations_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `key_delegations_status_check` (CHECK): `CHECK (status = ANY (ARRAY['active'::text, 'revoked'::text]))`
- `key_delegations_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

**Indexes**

- `key_delegations_key_id_user_id_key`: `CREATE UNIQUE INDEX key_delegations_key_id_user_id_key ON public.key_delegations USING btree (key_id, user_id)`
- `key_delegations_pkey`: `CREATE UNIQUE INDEX key_delegations_pkey ON public.key_delegations USING btree (id)`

**RLS policies**

- `insert_own_delegations` — PERMISSIVE, roles `{authenticated}`, command `INSERT`; USING: `—`; WITH CHECK: `(granted_by = auth.uid())`
- `select_own_delegations` — PERMISSIVE, roles `{authenticated}`, command `SELECT`; USING: `((user_id = auth.uid()) OR (granted_by = auth.uid()))`; WITH CHECK: `—`
- `update_own_delegations` — PERMISSIVE, roles `{authenticated}`, command `UPDATE`; USING: `(granted_by = auth.uid())`; WITH CHECK: `(granted_by = auth.uid())`

### `public.lead_activities` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('lead_activities_id_seq'::regclass)` |
| 2 | `leadId` | integer | NO | — |
| 3 | `userId` | integer | NO | — |
| 4 | `activityType` | text | NO | — |
| 5 | `summary` | character varying | NO | — |
| 6 | `details` | text | YES | — |
| 7 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `lead_activities_activityType_check` (CHECK): `CHECK ("activityType" = ANY (ARRAY['created'::text, 'note'::text, 'status_changed'::text, 'follow_up_scheduled'::text, 'consent_updated'::text]))`
- `lead_activities_leadId_fkey` (FOREIGN KEY): `FOREIGN KEY ("leadId") REFERENCES lead_records(id) ON DELETE CASCADE`
- `lead_activities_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `lead_activities_userId_fkey` (FOREIGN KEY): `FOREIGN KEY ("userId") REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `lead_activities_lead_created_idx`: `CREATE INDEX lead_activities_lead_created_idx ON public.lead_activities USING btree ("leadId", "createdAt" DESC)`
- `lead_activities_owner_created_idx`: `CREATE INDEX lead_activities_owner_created_idx ON public.lead_activities USING btree ("userId", "createdAt" DESC)`
- `lead_activities_pkey`: `CREATE UNIQUE INDEX lead_activities_pkey ON public.lead_activities USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.lead_records` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('lead_records_id_seq'::regclass)` |
| 2 | `userId` | integer | NO | — |
| 3 | `title` | character varying | NO | — |
| 4 | `company` | character varying | YES | — |
| 5 | `contactName` | character varying | YES | — |
| 6 | `email` | character varying | YES | — |
| 7 | `phone` | character varying | YES | — |
| 8 | `website` | character varying | YES | — |
| 9 | `source` | character varying | NO | `'user-entered'::character varying` |
| 10 | `sourceUrl` | character varying | YES | — |
| 11 | `sourceEvidence` | text | YES | — |
| 12 | `country` | character varying | YES | — |
| 13 | `language` | character varying | YES | — |
| 14 | `industry` | character varying | YES | — |
| 15 | `notes` | text | YES | — |
| 16 | `draftSubject` | character varying | YES | — |
| 17 | `draftBody` | text | YES | — |
| 18 | `status` | text | NO | `'new'::text` |
| 19 | `consentStatus` | text | NO | `'unknown'::text` |
| 20 | `consentSource` | character varying | YES | — |
| 21 | `consentCapturedAt` | timestamp without time zone | YES | — |
| 22 | `nextFollowUpAt` | timestamp without time zone | YES | — |
| 23 | `archivedAt` | timestamp without time zone | YES | — |
| 24 | `createdAt` | timestamp without time zone | NO | `now()` |
| 25 | `updatedAt` | timestamp without time zone | NO | `now()` |
| 26 | `request_id` | uuid | YES | — |
| 27 | `quality_gate` | jsonb | NO | `'{}'::jsonb` |

**Constraints**

- `lead_records_consentStatus_check` (CHECK): `CHECK ("consentStatus" = ANY (ARRAY['unknown'::text, 'granted'::text, 'withdrawn'::text, 'not_required'::text]))`
- `lead_records_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `lead_records_status_check` (CHECK): `CHECK (status = ANY (ARRAY['new'::text, 'qualified'::text, 'contacted'::text, 'interested'::text, 'converted'::text, 'lost'::text]))`
- `lead_records_userId_fkey` (FOREIGN KEY): `FOREIGN KEY ("userId") REFERENCES users(id) ON DELETE CASCADE`

**Indexes**

- `lead_records_owner_created_idx`: `CREATE INDEX lead_records_owner_created_idx ON public.lead_records USING btree ("userId", "createdAt" DESC)`
- `lead_records_owner_email_unique`: `CREATE UNIQUE INDEX lead_records_owner_email_unique ON public.lead_records USING btree ("userId", lower((email)::text)) WHERE ((email IS NOT NULL) AND (btrim((email)::text) <> ''::text))`
- `lead_records_owner_followup_idx`: `CREATE INDEX lead_records_owner_followup_idx ON public.lead_records USING btree ("userId", "nextFollowUpAt")`
- `lead_records_owner_request_unique`: `CREATE UNIQUE INDEX lead_records_owner_request_unique ON public.lead_records USING btree ("userId", request_id) WHERE (request_id IS NOT NULL)`
- `lead_records_owner_status_created_idx`: `CREATE INDEX lead_records_owner_status_created_idx ON public.lead_records USING btree ("userId", status, "createdAt" DESC)`
- `lead_records_pkey`: `CREATE UNIQUE INDEX lead_records_pkey ON public.lead_records USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`
- `lead_records_no_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.messages` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `conversation_id` | uuid | NO | — |
| 3 | `user_id` | uuid | NO | `auth.uid()` |
| 4 | `role` | text | NO | — |
| 5 | `content` | text | NO | `''::text` |
| 6 | `status` | text | NO | `'completed'::text` |
| 7 | `model_label` | text | YES | — |
| 8 | `raw_error_code` | text | YES | — |
| 9 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `messages_conversation_id_fkey` (FOREIGN KEY): `FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE`
- `messages_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `messages_role_check` (CHECK): `CHECK (role = ANY (ARRAY['user'::text, 'assistant'::text]))`
- `messages_status_check` (CHECK): `CHECK (status = ANY (ARRAY['completed'::text, 'pending'::text, 'failed'::text]))`
- `messages_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

**Indexes**

- `idx_messages_conversation`: `CREATE INDEX idx_messages_conversation ON public.messages USING btree (conversation_id, created_at)`
- `messages_pkey`: `CREATE UNIQUE INDEX messages_pkey ON public.messages USING btree (id)`

**RLS policies**

- `delete_own_messages` — PERMISSIVE, roles `{authenticated}`, command `DELETE`; USING: `(user_id = auth.uid())`; WITH CHECK: `—`
- `insert_own_messages` — PERMISSIVE, roles `{authenticated}`, command `INSERT`; USING: `—`; WITH CHECK: `((user_id = auth.uid()) AND (role = 'user'::text))`
- `select_own_messages` — PERMISSIVE, roles `{authenticated}`, command `SELECT`; USING: `(user_id = auth.uid())`; WITH CHECK: `—`
- `update_own_messages` — PERMISSIVE, roles `{authenticated}`, command `UPDATE`; USING: `((user_id = auth.uid()) AND (role = 'user'::text))`; WITH CHECK: `((user_id = auth.uid()) AND (role = 'user'::text))`

### `public.oauth_test_runs` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('oauth_test_runs_id_seq'::regclass)` |
| 2 | `userId` | integer | NO | — |
| 3 | `provider` | character varying | NO | — |
| 4 | `scenario` | character varying | NO | — |
| 5 | `outcome` | text | NO | — |
| 6 | `scopes` | character varying | NO | — |
| 7 | `detail` | character varying | NO | — |
| 8 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `oauth_test_runs_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `oauth_test_runs_owner_created_idx`: `CREATE INDEX oauth_test_runs_owner_created_idx ON public.oauth_test_runs USING btree ("userId", "createdAt")`
- `oauth_test_runs_pkey`: `CREATE UNIQUE INDEX oauth_test_runs_pkey ON public.oauth_test_runs USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.performance_snapshots` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('performance_snapshots_id_seq'::regclass)` |
| 2 | `module` | character varying | NO | — |
| 3 | `route` | character varying | NO | — |
| 4 | `p50Ms` | integer | NO | — |
| 5 | `p95Ms` | integer | NO | — |
| 6 | `errorRateBps` | integer | NO | `0` |
| 7 | `sampleCount` | integer | NO | `0` |
| 8 | `source` | text | NO | — |
| 9 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `performance_snapshots_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `performance_snapshots_module_created_idx`: `CREATE INDEX performance_snapshots_module_created_idx ON public.performance_snapshots USING btree (module, "createdAt")`
- `performance_snapshots_pkey`: `CREATE UNIQUE INDEX performance_snapshots_pkey ON public.performance_snapshots USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.release_gate_checks` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('release_gate_checks_id_seq'::regclass)` |
| 2 | `name` | character varying | NO | — |
| 3 | `category` | text | NO | — |
| 4 | `status` | text | NO | — |
| 5 | `thresholdLabel` | character varying | NO | — |
| 6 | `observedLabel` | character varying | NO | — |
| 7 | `details` | character varying | NO | — |
| 8 | `createdBy` | integer | NO | — |
| 9 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `release_gate_checks_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `release_gate_checks_pkey`: `CREATE UNIQUE INDEX release_gate_checks_pkey ON public.release_gate_checks USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.saved_items` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `user_id` | uuid | NO | — |
| 3 | `kind` | text | NO | — |
| 4 | `title` | text | YES | — |
| 5 | `amount` | numeric | YES | — |
| 6 | `currency` | text | YES | — |
| 7 | `category` | text | YES | — |
| 8 | `occurred_on` | date | YES | — |
| 9 | `data` | jsonb | NO | — |
| 10 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `saved_items_kind_check` (CHECK): `CHECK (kind = ANY (ARRAY['receipt'::text, 'bill'::text, 'notice'::text, 'ledger'::text]))`
- `saved_items_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `saved_items_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

**Indexes**

- `saved_items_pkey`: `CREATE UNIQUE INDEX saved_items_pkey ON public.saved_items USING btree (id)`
- `saved_items_user_created_idx`: `CREATE INDEX saved_items_user_created_idx ON public.saved_items USING btree (user_id, created_at DESC)`

**RLS policies**

- `Users can insert their own saved items` — PERMISSIVE, roles `{authenticated}`, command `INSERT`; USING: `—`; WITH CHECK: `(user_id = auth.uid())`
- `Users can update their own saved items` — PERMISSIVE, roles `{authenticated}`, command `UPDATE`; USING: `(user_id = auth.uid())`; WITH CHECK: `(user_id = auth.uid())`
- `own items delete` — PERMISSIVE, roles `{authenticated}`, command `DELETE`; USING: `(( SELECT auth.uid() AS uid) = user_id)`; WITH CHECK: `—`
- `own items read` — PERMISSIVE, roles `{authenticated}`, command `SELECT`; USING: `(( SELECT auth.uid() AS uid) = user_id)`; WITH CHECK: `—`

### `public.search_analytics` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('search_analytics_id_seq'::regclass)` |
| 2 | `normalizedTerm` | character varying | NO | — |
| 3 | `source` | character varying | NO | `'homepage'::character varying` |
| 4 | `searchCount` | integer | NO | `0` |
| 5 | `lastSearchedAt` | timestamp without time zone | NO | `now()` |
| 6 | `createdAt` | timestamp without time zone | NO | `now()` |
| 7 | `updatedAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `search_analytics_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `search_analytics_term_source_unique` (UNIQUE): `UNIQUE ("normalizedTerm", source)`

**Indexes**

- `search_analytics_pkey`: `CREATE UNIQUE INDEX search_analytics_pkey ON public.search_analytics USING btree (id)`
- `search_analytics_term_source_unique`: `CREATE UNIQUE INDEX search_analytics_term_source_unique ON public.search_analytics USING btree ("normalizedTerm", source)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.student_pro_entitlements` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('student_pro_entitlements_id_seq'::regclass)` |
| 2 | `userId` | integer | NO | — |
| 3 | `applicationId` | integer | NO | — |
| 4 | `plan` | text | NO | `'pro'::text` |
| 5 | `status` | text | NO | `'active'::text` |
| 6 | `dailyLimit` | integer | NO | `20` |
| 7 | `monthlyLimit` | integer | NO | `300` |
| 8 | `startsAt` | timestamp without time zone | NO | — |
| 9 | `expiresAt` | timestamp without time zone | NO | — |
| 10 | `createdAt` | timestamp without time zone | NO | `now()` |
| 11 | `updatedAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `student_pro_entitlements_applicationId_unique` (UNIQUE): `UNIQUE ("applicationId")`
- `student_pro_entitlements_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `student_pro_entitlements_userId_unique` (UNIQUE): `UNIQUE ("userId")`

**Indexes**

- `student_pro_entitlements_applicationId_unique`: `CREATE UNIQUE INDEX "student_pro_entitlements_applicationId_unique" ON public.student_pro_entitlements USING btree ("applicationId")`
- `student_pro_entitlements_pkey`: `CREATE UNIQUE INDEX student_pro_entitlements_pkey ON public.student_pro_entitlements USING btree (id)`
- `student_pro_entitlements_userId_unique`: `CREATE UNIQUE INDEX "student_pro_entitlements_userId_unique" ON public.student_pro_entitlements USING btree ("userId")`
- `student_pro_expiry_idx`: `CREATE INDEX student_pro_expiry_idx ON public.student_pro_entitlements USING btree (status, "expiresAt")`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.student_pro_usage_counters` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('student_pro_usage_counters_id_seq'::regclass)` |
| 2 | `userId` | integer | NO | — |
| 3 | `entitlementId` | integer | NO | — |
| 4 | `period` | text | NO | — |
| 5 | `periodStart` | timestamp without time zone | NO | — |
| 6 | `units` | integer | NO | `0` |
| 7 | `updatedAt` | timestamp without time zone | NO | `now()` |
| 8 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `student_pro_usage_counters_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `student_pro_usage_unique` (UNIQUE): `UNIQUE ("userId", "entitlementId", period, "periodStart")`

**Indexes**

- `student_pro_usage_counters_pkey`: `CREATE UNIQUE INDEX student_pro_usage_counters_pkey ON public.student_pro_usage_counters USING btree (id)`
- `student_pro_usage_unique`: `CREATE UNIQUE INDEX student_pro_usage_unique ON public.student_pro_usage_counters USING btree ("userId", "entitlementId", period, "periodStart")`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.student_scholarship_applications` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('student_scholarship_applications_id_seq'::regclass)` |
| 2 | `userId` | integer | NO | — |
| 3 | `language` | character varying | NO | `'bn'::character varying` |
| 4 | `country` | character varying | NO | — |
| 5 | `institution` | character varying | NO | — |
| 6 | `verificationMethod` | text | NO | `'manual_review'::text` |
| 7 | `evidenceReferenceHash` | character varying | YES | — |
| 8 | `ageAttested18Plus` | integer | NO | `0` |
| 9 | `status` | text | NO | `'pending'::text` |
| 10 | `reviewerId` | integer | YES | — |
| 11 | `reviewerNote` | character varying | YES | — |
| 12 | `reviewedAt` | timestamp without time zone | YES | — |
| 13 | `createdAt` | timestamp without time zone | NO | `now()` |
| 14 | `updatedAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `student_scholarship_applications_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `student_scholarship_applications_userId_unique` (UNIQUE): `UNIQUE ("userId")`

**Indexes**

- `student_scholarship_applications_pkey`: `CREATE UNIQUE INDEX student_scholarship_applications_pkey ON public.student_scholarship_applications USING btree (id)`
- `student_scholarship_applications_userId_unique`: `CREATE UNIQUE INDEX "student_scholarship_applications_userId_unique" ON public.student_scholarship_applications USING btree ("userId")`
- `student_scholarship_status_idx`: `CREATE INDEX student_scholarship_status_idx ON public.student_scholarship_applications USING btree (status, "createdAt")`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.student_scholarship_programs` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | — |
| 2 | `name` | character varying | NO | — |
| 3 | `maxSeats` | integer | NO | `100` |
| 4 | `approvedSeats` | integer | NO | `0` |
| 5 | `active` | integer | NO | `1` |
| 6 | `updatedAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `student_scholarship_programs_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `student_scholarship_programs_pkey`: `CREATE UNIQUE INDEX student_scholarship_programs_pkey ON public.student_scholarship_programs USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.usage_counters` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `scope` | text | NO | — |
| 2 | `bucket` | text | NO | — |
| 3 | `units` | bigint | NO | `0` |
| 4 | `updated_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `usage_counters_pkey` (PRIMARY KEY): `PRIMARY KEY (scope, bucket)`

**Indexes**

- `usage_counters_pkey`: `CREATE UNIQUE INDEX usage_counters_pkey ON public.usage_counters USING btree (scope, bucket)`

**RLS policies**

- `server_only_deny_browser` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.usage_logs` — TABLE

- RLS: enabled; FORCE RLS: yes

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | bigint | NO | — |
| 2 | `owner_id` | integer | NO | — |
| 3 | `service` | character varying | NO | — |
| 4 | `action` | character varying | NO | — |
| 5 | `quantity` | integer | NO | `0` |
| 6 | `outcome` | character varying | NO | — |
| 7 | `request_id` | uuid | YES | — |
| 8 | `resource_id` | bigint | YES | — |
| 9 | `metadata` | jsonb | NO | `'{}'::jsonb` |
| 10 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `usage_logs_outcome_check` (CHECK): `CHECK (outcome::text = ANY (ARRAY['success'::character varying, 'rejected'::character varying, 'failed'::character varying]::text[]))`
- `usage_logs_owner_id_fkey` (FOREIGN KEY): `FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE`
- `usage_logs_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `usage_logs_quantity_check` (CHECK): `CHECK (quantity >= 0)`

**Indexes**

- `usage_logs_idempotency_unique`: `CREATE UNIQUE INDEX usage_logs_idempotency_unique ON public.usage_logs USING btree (owner_id, service, action, request_id) WHERE (request_id IS NOT NULL)`
- `usage_logs_owner_service_created_idx`: `CREATE INDEX usage_logs_owner_service_created_idx ON public.usage_logs USING btree (owner_id, service, created_at DESC)`
- `usage_logs_pkey`: `CREATE UNIQUE INDEX usage_logs_pkey ON public.usage_logs USING btree (id)`
- `usage_logs_quota_lookup_idx`: `CREATE INDEX usage_logs_quota_lookup_idx ON public.usage_logs USING btree (owner_id, service, action, outcome, created_at DESC)`

**RLS policies**

- `usage_logs_no_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.user_plans` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `user_id` | uuid | NO | — |
| 2 | `plan` | text | NO | `'free'::text` |
| 3 | `expires_at` | timestamp with time zone | YES | — |
| 4 | `updated_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `user_plans_pkey` (PRIMARY KEY): `PRIMARY KEY (user_id)`
- `user_plans_plan_check` (CHECK): `CHECK (plan = ANY (ARRAY['free'::text, 'pro'::text]))`
- `user_plans_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

**Indexes**

- `user_plans_pkey`: `CREATE UNIQUE INDEX user_plans_pkey ON public.user_plans USING btree (user_id)`

**RLS policies**

- `own plan read` — PERMISSIVE, roles `{authenticated}`, command `SELECT`; USING: `(( SELECT auth.uid() AS uid) = user_id)`; WITH CHECK: `—`

### `public.users` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('users_id_seq'::regclass)` |
| 2 | `openId` | character varying | NO | — |
| 3 | `name` | text | YES | — |
| 4 | `email` | character varying | YES | — |
| 5 | `loginMethod` | character varying | YES | — |
| 6 | `role` | text | NO | `'user'::text` |
| 7 | `createdAt` | timestamp without time zone | NO | `now()` |
| 8 | `updatedAt` | timestamp without time zone | NO | `now()` |
| 9 | `lastSignedIn` | timestamp without time zone | NO | `now()` |

**Constraints**

- `users_openId_unique` (UNIQUE): `UNIQUE ("openId")`
- `users_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `users_openId_unique`: `CREATE UNIQUE INDEX "users_openId_unique" ON public.users USING btree ("openId")`
- `users_pkey`: `CREATE UNIQUE INDEX users_pkey ON public.users USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.v_daily_cost` — VIEW

- RLS: disabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `day` | date | YES | — |
| 2 | `action` | text | YES | — |
| 3 | `requests` | bigint | YES | — |
| 4 | `failures` | bigint | YES | — |
| 5 | `prompt_tokens` | bigint | YES | — |
| 6 | `completion_tokens` | bigint | YES | — |
| 7 | `audio_seconds` | numeric | YES | — |
| 8 | `est_llm_usd` | numeric | YES | — |
| 9 | `est_stt_usd` | numeric | YES | — |

**Constraints**

- None recorded

**Indexes**

- None recorded

**RLS policies**

- None recorded

### `public.waitlist_signups` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | integer | NO | `nextval('waitlist_signups_id_seq'::regclass)` |
| 2 | `email` | character varying | NO | — |
| 3 | `interest` | text | NO | `'both'::text` |
| 4 | `language` | character varying | NO | `'bn'::character varying` |
| 5 | `createdAt` | timestamp without time zone | NO | `now()` |

**Constraints**

- `waitlist_signups_email_unique` (UNIQUE): `UNIQUE (email)`
- `waitlist_signups_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `waitlist_signups_email_unique`: `CREATE UNIQUE INDEX waitlist_signups_email_unique ON public.waitlist_signups USING btree (email)`
- `waitlist_signups_pkey`: `CREATE UNIQUE INDEX waitlist_signups_pkey ON public.waitlist_signups USING btree (id)`

**RLS policies**

- `dsai_server_only_deny_direct_client_access` — RESTRICTIVE, roles `{anon,authenticated}`, command `ALL`; USING: `false`; WITH CHECK: `false`

### `public.workspace_members` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `workspace_id` | uuid | NO | — |
| 3 | `user_id` | uuid | NO | `auth.uid()` |
| 4 | `role` | text | NO | `'member'::text` |
| 5 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `workspace_members_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `workspace_members_role_check` (CHECK): `CHECK (role = ANY (ARRAY['owner'::text, 'member'::text]))`
- `workspace_members_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `workspace_members_workspace_id_fkey` (FOREIGN KEY): `FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE`
- `workspace_members_workspace_id_user_id_key` (UNIQUE): `UNIQUE (workspace_id, user_id)`

**Indexes**

- `workspace_members_pkey`: `CREATE UNIQUE INDEX workspace_members_pkey ON public.workspace_members USING btree (id)`
- `workspace_members_workspace_id_user_id_key`: `CREATE UNIQUE INDEX workspace_members_workspace_id_user_id_key ON public.workspace_members USING btree (workspace_id, user_id)`

**RLS policies**

- `insert_own_memberships` — PERMISSIVE, roles `{authenticated}`, command `INSERT`; USING: `—`; WITH CHECK: `((user_id = auth.uid()) AND (role = 'owner'::text))`
- `select_own_memberships` — PERMISSIVE, roles `{authenticated}`, command `SELECT`; USING: `(user_id = ( SELECT auth.uid() AS uid))`; WITH CHECK: `—`

### `public.workspaces` — TABLE

- RLS: enabled; FORCE RLS: no

| # | Column | Type | Nullable | Default |
|---:|---|---|---|---|
| 1 | `id` | uuid | NO | `gen_random_uuid()` |
| 2 | `name` | text | NO | — |
| 3 | `created_by` | uuid | NO | `auth.uid()` |
| 4 | `created_at` | timestamp with time zone | NO | `now()` |

**Constraints**

- `workspaces_created_by_fkey` (FOREIGN KEY): `FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE CASCADE`
- `workspaces_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**Indexes**

- `workspaces_pkey`: `CREATE UNIQUE INDEX workspaces_pkey ON public.workspaces USING btree (id)`

**RLS policies**

- `insert_own_workspaces` — PERMISSIVE, roles `{authenticated}`, command `INSERT`; USING: `—`; WITH CHECK: `(created_by = auth.uid())`
- `select_own_workspaces` — PERMISSIVE, roles `{authenticated}`, command `SELECT`; USING: `((created_by = auth.uid()) OR (EXISTS ( SELECT 1
   FROM workspace_members m
  WHERE ((m.workspace_id = workspaces.id) AND (m.user_id = auth.uid())))))`; WITH CHECK: `—`

## Important interpretation notes

- RLS enabled is not proof of a correct policy. Review each policy in context with table grants, SECURITY DEFINER functions, views, triggers and application service-role usage.
- A relation with RLS enabled but no applicable permissive policy may be effectively deny-by-default for client roles.
- This catalog snapshot does not include table contents, secrets, auth users, storage object names or provider credentials.
- Do not apply migrations until the 8-entry migration-history discrepancy is reconciled and a disposable database has replayed the complete migration set.
