CREATE OR REPLACE FUNCTION list_my_keys()
RETURNS TABLE(key_id uuid,provider text,status text,fingerprint_last4 text,key_version int,source text,workspace_name text,created_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT k.id,k.provider,k.status,k.fingerprint_last4,k.key_version,'own'::text,NULL::text,k.created_at
 FROM api_keys k WHERE k.user_id=auth.uid() AND k.workspace_id IS NULL
 UNION ALL
 SELECT k.id,k.provider,k.status,k.fingerprint_last4,k.key_version,'delegated'::text,w.name,k.created_at
 FROM key_delegations d JOIN api_keys k ON k.id=d.key_id JOIN workspaces w ON w.id=k.workspace_id
 WHERE d.user_id=auth.uid() AND d.status='active' AND k.status='active';
$$;
REVOKE EXECUTE ON FUNCTION list_my_keys() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION list_my_keys() TO authenticated;
REVOKE EXECUTE ON FUNCTION log_key_use(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION log_key_use(uuid,text) TO service_role;
REVOKE ALL ON workspaces FROM anon;
REVOKE ALL ON workspace_members FROM anon;
REVOKE ALL ON api_keys FROM anon;
REVOKE ALL ON key_delegations FROM anon;
REVOKE ALL ON key_audit_logs FROM anon;
REVOKE ALL ON conversations FROM anon;
REVOKE ALL ON messages FROM anon;
REVOKE ALL ON inference_usage FROM anon;
