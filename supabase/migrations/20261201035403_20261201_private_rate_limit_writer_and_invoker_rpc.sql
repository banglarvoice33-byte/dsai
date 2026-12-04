CREATE OR REPLACE FUNCTION private.record_validate_attempt()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authenticated user required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.key_audit_logs (user_id, action, metadata)
  VALUES (auth.uid(), 'validate', '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION private.record_validate_attempt() FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.record_validate_attempt() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.validate_key_rate_limit()
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  v_count integer;
  v_user_id uuid;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  SELECT count(*) INTO v_count
  FROM public.key_audit_logs
  WHERE action = 'validate'
    AND user_id = v_user_id
    AND created_at > now() - interval '1 minute';

  IF v_count >= 5 THEN
    RETURN false;
  END IF;

  PERFORM private.record_validate_attempt();
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_key_rate_limit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_key_rate_limit() TO authenticated, service_role;
