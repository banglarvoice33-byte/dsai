-- Durable, owner-scoped WorkDesk conversations.
-- Existing tasks are backfilled into one-message conversations so history remains intact.
BEGIN;

CREATE TABLE IF NOT EXISTS private.workdesk_text_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'নতুন কথোপকথন'
    CHECK (char_length(title) BETWEEN 1 AND 160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);

ALTER TABLE private.workdesk_text_tasks
  ADD COLUMN IF NOT EXISTS conversation_id UUID;

UPDATE private.workdesk_text_tasks
SET conversation_id = gen_random_uuid()
WHERE conversation_id IS NULL;

INSERT INTO private.workdesk_text_conversations (id, user_id, title, created_at, updated_at)
SELECT
  conversation_id,
  user_id,
  left(regexp_replace(prompt, '\\s+', ' ', 'g'), 160),
  min(created_at),
  max(updated_at)
FROM private.workdesk_text_tasks
WHERE conversation_id IS NOT NULL
GROUP BY conversation_id, user_id, prompt
ON CONFLICT (id) DO NOTHING;

ALTER TABLE private.workdesk_text_tasks
  ALTER COLUMN conversation_id SET NOT NULL;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'workdesk_text_tasks_conversation_owner_fk'
      AND conrelid = 'private.workdesk_text_tasks'::regclass
  ) THEN
    ALTER TABLE private.workdesk_text_tasks
      ADD CONSTRAINT workdesk_text_tasks_conversation_owner_fk
      FOREIGN KEY (conversation_id, user_id)
      REFERENCES private.workdesk_text_conversations (id, user_id)
      ON DELETE CASCADE
      NOT VALID;
  END IF;
END;
$migration$;

ALTER TABLE private.workdesk_text_tasks
  VALIDATE CONSTRAINT workdesk_text_tasks_conversation_owner_fk;

CREATE INDEX IF NOT EXISTS workdesk_text_tasks_conversation_created_idx
  ON private.workdesk_text_tasks (user_id, conversation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS workdesk_text_conversations_user_updated_idx
  ON private.workdesk_text_conversations (user_id, updated_at DESC);

ALTER TABLE private.workdesk_text_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.workdesk_text_conversations FORCE ROW LEVEL SECURITY;

REVOKE ALL ON private.workdesk_text_conversations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON private.workdesk_text_conversations TO service_role;

COMMENT ON TABLE private.workdesk_text_conversations IS
  'Owner-scoped durable WorkDesk conversations. Messages are immutable task prompt/result pairs; backend-only access.';

COMMIT;
