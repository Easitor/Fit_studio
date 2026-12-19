create table if not exists fit_accounts (
  id uuid primary key,
  email text not null unique,
  password_hash text not null,
  auth_version integer not null default 0,
  sessions text not null default '[]',
  recovery_hash text,
  revision integer not null default 0,
  document jsonb not null default '{}'
);

alter table fit_accounts enable row level security;
revoke all on fit_accounts from PUBLIC, anon, authenticated;
grant select, insert, update, delete on fit_accounts to service_role;
