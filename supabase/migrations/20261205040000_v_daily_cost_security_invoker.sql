-- Records a change already applied to production via the dashboard.
-- Both statements are idempotent, so re-applying is a no-op.
alter view public.v_daily_cost set (security_invoker = true);
revoke select on public.v_daily_cost from anon, authenticated;
