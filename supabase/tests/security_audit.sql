-- Emits one row per finding: severity, code, object. Empty result = clean.
-- has_*_privilege() reports EFFECTIVE access (PUBLIC grants and inheritance included).
with allow(code, obj) as (values
  -- By design: invoker wrapper public.validate_key_rate_limit() calls it (migration 20261201035403).
  ('DEFINER_AUTHED_EXEC', 'private.record_validate_attempt()')
),
defs as (
  select p.oid,
         n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as sig,
         coalesce(p.proconfig, '{}'::text[]) as cfg,
         has_function_privilege('anon', p.oid, 'EXECUTE')          as anon_exec,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') as authed_exec
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.prosecdef and n.nspname in ('public', 'private')
),
rels as (
  select c.oid, n.nspname, c.relname, c.relkind, c.relrowsecurity,
         coalesce((select lower(o.option_value) in ('on','true','yes','1')
                   from pg_options_to_table(c.reloptions) o
                   where o.option_name = 'security_invoker'), false) as invoker
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private') and c.relkind in ('r','p','v','m','f')
),
findings as (
  select 'FAIL' sev, 'RLS_OFF' code, (nspname || '.' || relname) obj
    from rels where nspname = 'public' and relkind in ('r','p') and not relrowsecurity
  union all
  select 'FAIL', 'ANON_DATA_ACCESS', nspname || '.' || relname
    from rels where has_table_privilege('anon', oid, 'SELECT,INSERT,UPDATE,DELETE')
  union all
  select 'FAIL', 'PRIVATE_TABLE_CLIENT_ACCESS', nspname || '.' || relname
    from rels where nspname = 'private' and has_table_privilege('authenticated', oid, 'SELECT,INSERT,UPDATE,DELETE')
  union all
  select 'FAIL', 'VIEW_EXPOSED_NOT_INVOKER', nspname || '.' || relname
    from rels where relkind = 'v' and not invoker
      and (has_table_privilege('anon', oid, 'SELECT') or has_table_privilege('authenticated', oid, 'SELECT'))
  union all
  select 'FAIL', 'MATVIEW_CLIENT_READABLE', nspname || '.' || relname
    from rels where relkind = 'm'
      and (has_table_privilege('anon', oid, 'SELECT') or has_table_privilege('authenticated', oid, 'SELECT'))
  union all
  select 'FAIL', 'DEFINER_ANON_EXEC', sig from defs where anon_exec
  union all
  select 'FAIL', 'DEFINER_AUTHED_EXEC', sig from defs where authed_exec
  union all
  select 'FAIL', 'DEFINER_NO_SEARCH_PATH', sig
    from defs where not exists (select 1 from unnest(cfg) c where c like 'search_path=%')
  union all
  select 'FAIL', 'CLIENT_CAN_CREATE_IN_PUBLIC', 'public'
    where has_schema_privilege('anon', 'public', 'CREATE') or has_schema_privilege('authenticated', 'public', 'CREATE')
  union all
  select 'WARN', 'DEFINER_PATH_INCLUDES_PUBLIC', sig
    from defs where exists (select 1 from unnest(cfg) c
                            where c like 'search_path=%' and c ~ '(=|,)\s*"?public"?\s*(,|$)')
)
select f.sev, f.code, f.obj from findings f
where not exists (select 1 from allow a where a.code = f.code and a.obj = f.obj)
order by f.sev, f.code, f.obj;
