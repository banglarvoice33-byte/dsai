CREATE OR REPLACE FUNCTION _record_validate_attempt()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 INSERT INTO key_audit_logs(user_id,action,metadata) VALUES(auth.uid(),'validate','{}');
$$;
REVOKE EXECUTE ON FUNCTION _record_validate_attempt() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION _record_validate_attempt() TO service_role;
CREATE OR REPLACE FUNCTION validate_key_rate_limit()
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE v_count int;
BEGIN
 IF auth.uid() IS NULL THEN RETURN false; END IF;
 SELECT count(*) INTO v_count FROM key_audit_logs
 WHERE action='validate' AND user_id=auth.uid() AND created_at>now()-interval '1 minute';
 IF v_count>=5 THEN RETURN false; END IF;
 PERFORM _record_validate_attempt();
 RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION validate_key_rate_limit() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION validate_key_rate_limit() TO authenticated,service_role;
