CREATE OR REPLACE FUNCTION public.validate_key_rate_limit()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count int;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  SELECT count(*) INTO v_count
  FROM public.key_audit_logs
  WHERE action = 'validate'
    AND user_id = auth.uid()
    AND created_at > now() - interval '1 minute';

  IF v_count >= 5 THEN
    RETURN false;
  END IF;

  INSERT INTO public.key_audit_logs (user_id, action, metadata)
  VALUES (auth.uid(), 'validate', '{}');

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.validate_key_rate_limit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_key_rate_limit() TO authenticated, service_role;
