-- Prevent authenticated clients from assigning themselves owner membership
-- in arbitrary workspaces. Membership mutations must be performed only by
-- trusted server-side code after validating the workspace owner's authority.
--
-- Keep owner-scoped membership reads available to authenticated members.
REVOKE INSERT, UPDATE, DELETE
ON TABLE public.workspace_members
FROM anon, authenticated;

DROP POLICY IF EXISTS insert_own_memberships
ON public.workspace_members;
