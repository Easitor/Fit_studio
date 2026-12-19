-- Existing Supabase account table only. Verify search_path and grants first.
begin;
alter table fit_accounts
  add column if not exists auth_version integer not null default 0,
  add column if not exists sessions text not null default '[]',
  add column if not exists recovery_hash text;
grant delete on fit_accounts to service_role;
commit;
