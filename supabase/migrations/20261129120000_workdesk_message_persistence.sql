-- Add first-class message records without removing the existing durable task queue.
-- Tasks remain the execution/audit unit; messages become the user-visible conversation unit.
-- This migration is additive and is NOT applied by this change.
BEGIN;

ALTER TABLE private.workdesk_text_tasks
  ADD COLUMN IF NOT EXISTS usage_json JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE private.workdesk_text_conversations
  ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS workdesk_text_tasks_id_user_unique
  ON private.workdesk_text_tasks (id, user_id);

CREATE TABLE IF NOT EXISTS private.workdesk_conversation_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL,
  task_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'completed'
    CHECK (status IN ('queued', 'running', 'streaming', 'completed', 'failed', 'cancelled')),
  provider TEXT,
  model TEXT,
  error_code TEXT,
  usage_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT workdesk_conversation_messages_task_role_unique UNIQUE (task_id, role),
  CONSTRAINT workdesk_conversation_messages_conversation_owner_fk
    FOREIGN KEY (conversation_id, user_id)
    REFERENCES private.workdesk_text_conversations (id, user_id)
    ON DELETE CASCADE,
  CONSTRAINT workdesk_conversation_messages_task_owner_fk
    FOREIGN KEY (task_id, user_id)
    REFERENCES private.workdesk_text_tasks (id, user_id)
    ON DELETE CASCADE
);

-- Backfill the user and assistant sides separately. This preserves historical tasks,
-- including tasks that were queued, cancelled, or failed before an assistant response.
INSERT INTO private.workdesk_conversation_messages
  (user_id, conversation_id, task_id, role, content, status, created_at, updated_at)
SELECT
  user_id, conversation_id, id, 'user', prompt, 'completed', created_at, created_at
FROM private.workdesk_text_tasks
ON CONFLICT (task_id, role) DO NOTHING;

INSERT INTO private.workdesk_conversation_messages
  (user_id, conversation_id, task_id, role, content, status, provider, model, error_code, created_at, updated_at)
SELECT
  user_id,
  conversation_id,
  id,
  'assistant',
  COALESCE(result_text, ''),
  CASE status
    WHEN 'completed' THEN 'completed'
    WHEN 'failed' THEN 'failed'
    WHEN 'cancelled' THEN 'cancelled'
    WHEN 'running' THEN 'running'
    ELSE 'queued'
  END,
  provider,
  model,
  error_code,
  created_at,
  updated_at
FROM private.workdesk_text_tasks
ON CONFLICT (task_id, role) DO NOTHING;

CREATE TABLE IF NOT EXISTS private.workdesk_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  task_id UUID NOT NULL,
  provider TEXT NOT NULL,
  model TEXT,
  input_tokens BIGINT CHECK (input_tokens IS NULL OR input_tokens >= 0),
  output_tokens BIGINT CHECK (output_tokens IS NULL OR output_tokens >= 0),
  total_tokens BIGINT CHECK (total_tokens IS NULL OR total_tokens >= 0),
  provider_cost_usd NUMERIC(20, 12) CHECK (provider_cost_usd IS NULL OR provider_cost_usd >= 0),
  billing_scope TEXT NOT NULL CHECK (billing_scope IN ('platform', 'byok')),
  reported BOOLEAN NOT NULL DEFAULT false,
  usage_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT workdesk_usage_events_task_unique UNIQUE (task_id),
  CONSTRAINT workdesk_usage_events_task_owner_fk
    FOREIGN KEY (task_id, user_id)
    REFERENCES private.workdesk_text_tasks (id, user_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS workdesk_conversation_messages_owner_conversation_created_idx
  ON private.workdesk_conversation_messages (user_id, conversation_id, created_at, id);
CREATE INDEX IF NOT EXISTS workdesk_conversation_messages_owner_created_idx
  ON private.workdesk_conversation_messages (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS workdesk_text_conversations_owner_pinned_updated_idx
  ON private.workdesk_text_conversations (user_id, pinned_at DESC, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS workdesk_usage_events_owner_created_idx
  ON private.workdesk_usage_events (user_id, created_at DESC);

ALTER TABLE private.workdesk_usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.workdesk_usage_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON private.workdesk_usage_events FROM PUBLIC, anon, authenticated;
REVOKE UPDATE, DELETE ON private.workdesk_usage_events FROM service_role;
GRANT SELECT, INSERT ON private.workdesk_usage_events TO service_role;

COMMENT ON TABLE private.workdesk_usage_events IS
  'Append-only provider-reported usage observations. Missing token/cost values remain NULL; no inferred billing is stored.';

ALTER TABLE private.workdesk_conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.workdesk_conversation_messages FORCE ROW LEVEL SECURITY;
REVOKE ALL ON private.workdesk_conversation_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON private.workdesk_conversation_messages TO service_role;

COMMENT ON TABLE private.workdesk_conversation_messages IS
  'Owner-scoped user-visible messages linked to durable WorkDesk task executions. Backend-only access.';
COMMENT ON COLUMN private.workdesk_conversation_messages.usage_json IS
  'Provider-reported usage metadata only; never populated from client-supplied token or cost claims.';

COMMIT;
