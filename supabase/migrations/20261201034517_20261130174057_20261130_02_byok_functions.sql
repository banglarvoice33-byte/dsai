CREATE OR REPLACE FUNCTION has_active_provider_key(p_provider text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM api_keys WHERE user_id=auth.uid() AND provider=p_provider AND status='active')
 OR EXISTS(SELECT 1 FROM key_delegations d JOIN api_keys k ON k.id=d.key_id
 WHERE d.user_id=auth.uid() AND d.status='active' AND k.status='active' AND k.provider=p_provider);
$$;
CREATE OR REPLACE FUNCTION list_my_keys()
RETURNS TABLE(key_id uuid,provider text,status text,fingerprint_last4 text,key_version int,source text,workspace_name text,created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT k.id,k.provider,k.status,k.fingerprint_last4,k.key_version,'own'::text,NULL::text,k.created_at
 FROM api_keys k WHERE k.user_id=auth.uid() AND k.workspace_id IS NULL
 UNION ALL
 SELECT k.id,k.provider,k.status,k.fingerprint_last4,k.key_version,'delegated'::text,w.name,k.created_at
 FROM key_delegations d JOIN api_keys k ON k.id=d.key_id JOIN workspaces w ON w.id=k.workspace_id
 WHERE d.user_id=auth.uid() AND d.status='active' AND k.status='active';
$$;
CREATE OR REPLACE FUNCTION validate_key_rate_limit()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_count int;
BEGIN
 IF auth.uid() IS NULL THEN RETURN false; END IF;
 SELECT count(*) INTO v_count FROM key_audit_logs WHERE action='validate' AND user_id=auth.uid() AND created_at>now()-interval '1 minute';
 IF v_count>=5 THEN RETURN false; END IF;
 INSERT INTO key_audit_logs(user_id,action,metadata) VALUES(auth.uid(),'validate','{}');
 RETURN true;
END;
$$;
CREATE OR REPLACE FUNCTION log_key_use(p_key_id uuid,p_provider text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 INSERT INTO key_audit_logs(user_id,key_id,action,metadata) VALUES(auth.uid(),p_key_id,'use',jsonb_build_object('provider',p_provider));
END;
$$;
REVOKE EXECUTE ON FUNCTION has_active_provider_key(text) FROM PUBLIC,anon;
REVOKE EXECUTE ON FUNCTION list_my_keys() FROM PUBLIC,anon;
REVOKE EXECUTE ON FUNCTION validate_key_rate_limit() FROM PUBLIC,anon;
REVOKE EXECUTE ON FUNCTION log_key_use(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION has_active_provider_key(text) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION list_my_keys() TO authenticated;
GRANT EXECUTE ON FUNCTION validate_key_rate_limit() TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION log_key_use(uuid,text) TO service_role;
