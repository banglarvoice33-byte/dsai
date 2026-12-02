-- Prevent authenticated clients from assigning themselves owner membership
-- in arbitrary workspaces. Membership mutations must be performed only by
-- trusted server-side code after validating the workspace owner's authority.
--
-- The workspace membership table is present in some existing deployments but
-- is not part of every clean-install migration snapshot. Keep this migration
-- safe on a fresh database while hardening the table whenever it exists.
DO $$
BEGIN
  IF to_regclass('public.workspace_members') IS NOT NULL THEN
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE ON TABLE public.workspace_members FROM anon, authenticated';
    EXECUTE 'DROP POLICY IF EXISTS insert_own_memberships ON public.workspace_members';
  END IF;
END
$$;
