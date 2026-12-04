-- Harden BYOK workspace policies and prevent ciphertext reads through PostgREST.
DROP POLICY IF EXISTS "select_own_memberships" ON public.workspace_members;
CREATE POLICY "select_own_memberships" ON public.workspace_members
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE SELECT ON public.api_keys FROM authenticated;
GRANT SELECT (
  id, user_id, workspace_id, provider, key_version,
  fingerprint_last4, status, created_at, updated_at
) ON public.api_keys TO authenticated;

-- Keep list_my_keys invoker-safe and limited to explicitly granted display columns.
CREATE OR REPLACE FUNCTION public.list_my_keys()
RETURNS TABLE (
  key_id uuid,
  provider text,
  status text,
  fingerprint_last4 text,
  key_version int,
  source text,
  workspace_name text,
  created_at timestamptz
)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public AS $$
  SELECT k.id, k.provider, k.status, k.fingerprint_last4, k.key_version,
         'own'::text, NULL::text, k.created_at
  FROM public.api_keys k
  WHERE k.user_id = auth.uid() AND k.workspace_id IS NULL
  UNION ALL
  SELECT k.id, k.provider, k.status, k.fingerprint_last4, k.key_version,
         'delegated'::text, w.name, k.created_at
  FROM public.key_delegations d
  JOIN public.api_keys k ON k.id = d.key_id
  JOIN public.workspaces w ON w.id = k.workspace_id
  WHERE d.user_id = auth.uid() AND d.status = 'active'
    AND k.status = 'active';
$$;
REVOKE EXECUTE ON FUNCTION public.list_my_keys() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_keys() TO authenticated, service_role;
