-- Fresh Supabase database only. Review before running. No existing table changes.
begin;
create table public.spaces (
  code text primary key check (code ~ '^[A-Z0-9]{8}$'),
  nickname text not null default ''
);
create table public.profiles (
  space_code text not null references public.spaces(code) on delete cascade,
  profile_id text not null,
  name text not null,
  kind text not null,
  owner text not null,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at bigint not null,
  primary key (space_code, profile_id)
);
alter table public.spaces enable row level security;
alter table public.profiles enable row level security;
revoke all on public.spaces, public.profiles from public, anon, authenticated;
grant select, insert, delete on public.spaces to service_role;
grant select, insert, update, delete on public.profiles to service_role;
commit;
