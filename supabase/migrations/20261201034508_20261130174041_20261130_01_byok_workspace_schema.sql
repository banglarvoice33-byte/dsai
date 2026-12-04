CREATE TABLE IF NOT EXISTS workspaces (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS workspace_members (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner','member')), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (workspace_id,user_id)
);
CREATE TABLE IF NOT EXISTS api_keys (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 workspace_id uuid REFERENCES workspaces(id) ON DELETE CASCADE,
 provider text NOT NULL CHECK (provider IN ('openai','anthropic','openrouter','google','other')),
 encrypted_key bytea NOT NULL, iv bytea NOT NULL, auth_tag bytea NOT NULL, wrapped_dek bytea,
 key_version int NOT NULL DEFAULT 1, fingerprint_last4 text,
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked','expired')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (user_id,provider), UNIQUE (workspace_id,provider)
);
CREATE TABLE IF NOT EXISTS key_delegations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key_id uuid NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
 user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
 permissions jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (key_id,user_id)
);
CREATE TABLE IF NOT EXISTS key_audit_logs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 key_id uuid REFERENCES api_keys(id) ON DELETE SET NULL,
 action text NOT NULL CHECK (action IN ('create','validate','rotate','revoke','use')),
 actor_ip text, metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 title text NOT NULL DEFAULT 'New conversation', last_activity_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL CHECK (role IN ('user','assistant')), content text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','pending','failed')),
 model_label text, raw_error_code text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS inference_usage (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 conversation_id uuid REFERENCES conversations(id) ON DELETE SET NULL, message_id uuid REFERENCES messages(id) ON DELETE SET NULL,
 provider text, model_label text, outcome text NOT NULL DEFAULT 'pending' CHECK (outcome IN ('completed','pending','failed')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_conversations_user_activity ON conversations(user_id,last_activity_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id,created_at);
CREATE INDEX IF NOT EXISTS idx_usage_user_time ON inference_usage(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user_time ON key_audit_logs(user_id,created_at DESC);
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE key_delegations ENABLE ROW LEVEL SECURITY;
ALTER TABLE key_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE inference_usage ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "select_own_workspaces" ON workspaces;
CREATE POLICY "select_own_workspaces" ON workspaces FOR SELECT TO authenticated USING (
 created_by=auth.uid() OR EXISTS (SELECT 1 FROM workspace_members m WHERE m.workspace_id=workspaces.id AND m.user_id=auth.uid())
);
DROP POLICY IF EXISTS "insert_own_workspaces" ON workspaces;
CREATE POLICY "insert_own_workspaces" ON workspaces FOR INSERT TO authenticated WITH CHECK (created_by=auth.uid());
DROP POLICY IF EXISTS "select_own_memberships" ON workspace_members;
CREATE POLICY "select_own_memberships" ON workspace_members FOR SELECT TO authenticated USING (
 user_id=auth.uid() OR EXISTS (SELECT 1 FROM workspace_members o WHERE o.workspace_id=workspace_members.workspace_id AND o.user_id=auth.uid() AND o.role='owner')
);
DROP POLICY IF EXISTS "insert_own_memberships" ON workspace_members;
CREATE POLICY "insert_own_memberships" ON workspace_members FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid() AND role='owner');
DROP POLICY IF EXISTS "select_own_api_keys" ON api_keys;
CREATE POLICY "select_own_api_keys" ON api_keys FOR SELECT TO authenticated USING (
 user_id=auth.uid() OR EXISTS (SELECT 1 FROM workspace_members m WHERE m.workspace_id=api_keys.workspace_id AND m.user_id=auth.uid())
);
DROP POLICY IF EXISTS "insert_own_api_keys" ON api_keys;
CREATE POLICY "insert_own_api_keys" ON api_keys FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid() AND workspace_id IS NULL);
DROP POLICY IF EXISTS "update_own_api_keys" ON api_keys;
CREATE POLICY "update_own_api_keys" ON api_keys FOR UPDATE TO authenticated USING (user_id=auth.uid() AND workspace_id IS NULL) WITH CHECK (user_id=auth.uid() AND workspace_id IS NULL);
DROP POLICY IF EXISTS "delete_own_api_keys" ON api_keys;
CREATE POLICY "delete_own_api_keys" ON api_keys FOR DELETE TO authenticated USING (user_id=auth.uid() AND workspace_id IS NULL);
REVOKE UPDATE ON api_keys FROM authenticated;
GRANT UPDATE(status,fingerprint_last4,updated_at) ON api_keys TO authenticated;
DROP POLICY IF EXISTS "select_own_delegations" ON key_delegations;
CREATE POLICY "select_own_delegations" ON key_delegations FOR SELECT TO authenticated USING (user_id=auth.uid() OR granted_by=auth.uid());
DROP POLICY IF EXISTS "insert_own_delegations" ON key_delegations;
CREATE POLICY "insert_own_delegations" ON key_delegations FOR INSERT TO authenticated WITH CHECK (granted_by=auth.uid());
DROP POLICY IF EXISTS "update_own_delegations" ON key_delegations;
CREATE POLICY "update_own_delegations" ON key_delegations FOR UPDATE TO authenticated USING (granted_by=auth.uid()) WITH CHECK (granted_by=auth.uid());
DROP POLICY IF EXISTS "select_own_audit" ON key_audit_logs;
CREATE POLICY "select_own_audit" ON key_audit_logs FOR SELECT TO authenticated USING (user_id=auth.uid());
DROP POLICY IF EXISTS "select_own_conversations" ON conversations;
CREATE POLICY "select_own_conversations" ON conversations FOR SELECT TO authenticated USING (user_id=auth.uid());
DROP POLICY IF EXISTS "insert_own_conversations" ON conversations;
CREATE POLICY "insert_own_conversations" ON conversations FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid());
DROP POLICY IF EXISTS "update_own_conversations" ON conversations;
CREATE POLICY "update_own_conversations" ON conversations FOR UPDATE TO authenticated USING (user_id=auth.uid()) WITH CHECK (user_id=auth.uid());
DROP POLICY IF EXISTS "delete_own_conversations" ON conversations;
CREATE POLICY "delete_own_conversations" ON conversations FOR DELETE TO authenticated USING (user_id=auth.uid());
DROP POLICY IF EXISTS "select_own_messages" ON messages;
CREATE POLICY "select_own_messages" ON messages FOR SELECT TO authenticated USING (user_id=auth.uid());
DROP POLICY IF EXISTS "insert_own_messages" ON messages;
CREATE POLICY "insert_own_messages" ON messages FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid() AND role='user');
DROP POLICY IF EXISTS "update_own_messages" ON messages;
CREATE POLICY "update_own_messages" ON messages FOR UPDATE TO authenticated USING (user_id=auth.uid() AND role='user') WITH CHECK (user_id=auth.uid() AND role='user');
DROP POLICY IF EXISTS "delete_own_messages" ON messages;
CREATE POLICY "delete_own_messages" ON messages FOR DELETE TO authenticated USING (user_id=auth.uid());
REVOKE UPDATE ON messages FROM authenticated;
GRANT UPDATE(content,status,model_label) ON messages TO authenticated;
DROP POLICY IF EXISTS "select_own_usage" ON inference_usage;
CREATE POLICY "select_own_usage" ON inference_usage FOR SELECT TO authenticated USING (user_id=auth.uid());
GRANT SELECT,INSERT,UPDATE,DELETE ON workspaces TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON workspace_members TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON api_keys TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON key_delegations TO authenticated;
GRANT SELECT ON key_audit_logs TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON conversations TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON messages TO authenticated;
GRANT SELECT ON inference_usage TO authenticated;
