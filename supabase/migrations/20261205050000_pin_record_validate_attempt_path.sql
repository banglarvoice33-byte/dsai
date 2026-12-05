-- Pin search_path on the rate-limit writer. Grants stay as designed:
-- public.validate_key_rate_limit() is SECURITY INVOKER and calls this function
-- (see 20261201035403). The re-asserts below are idempotent.
alter function private.record_validate_attempt() set search_path = '';
revoke all on function private.record_validate_attempt() from public, anon;
grant execute on function private.record_validate_attempt() to authenticated, service_role;
