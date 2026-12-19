-- The parts of a Supabase database the migrations rely on, so they can be
-- tested in an in-memory Postgres (PGlite) without Docker or a live project.
-- Mirrors Supabase: the three API roles, auth.users, auth.uid(), the
-- extensions schema and the realtime publication.
--
-- Default grants are set to the worst case in each direction, so the
-- migrations must handle both: anon and authenticated get everything on new
-- objects (older Supabase projects), while service_role gets nothing (newer
-- projects with automatic exposure turned off).

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  instance_id uuid,
  aud text,
  role text,
  email text,
  email_confirmed_at timestamptz,
  confirmation_token text,
  recovery_token text,
  email_change_token_new text,
  email_change text,
  raw_app_meta_data jsonb,
  raw_user_meta_data jsonb,
  is_anonymous boolean not null default false,
  confirmed_at timestamptz generated always as (email_confirmed_at) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create unique index users_email on auth.users (email);

create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  identity_data jsonb not null,
  email text generated always as (lower(identity_data ->> 'email')) stored,
  created_at timestamptz,
  unique (provider_id, provider)
);

create table auth.audit_log_entries (
  id uuid primary key default gen_random_uuid(),
  payload json,
  created_at timestamptz
);

-- Supabase reads the user id from the request's JWT claims.
create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      (current_setting('request.jwt.claims', true)::jsonb ->> 'sub')
    ),
    ''
  )::uuid
$$;

grant execute on function auth.uid() to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  grant all on tables to anon, authenticated;
alter default privileges for role postgres in schema public
  grant all on sequences to anon, authenticated;
alter default privileges for role postgres in schema public
  grant execute on functions to anon, authenticated;

create publication supabase_realtime;

-- Stand-ins for pg_cron, pg_net and Vault: they record calls instead of acting on them.
create schema cron;
create table cron.job (jobname text primary key, schedule text, command text);
create function cron.schedule(job_name text, schedule text, command text) returns bigint
language sql
as $$
  insert into cron.job values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command;
  select 1::bigint;
$$;

create schema net;
create table net.http_request_queue (
  id bigint generated always as identity primary key,
  url text, body jsonb, headers jsonb
);
create function net.http_post(
  url text, body jsonb default '{}', params jsonb default '{}',
  headers jsonb default '{}', timeout_milliseconds int default 2000
) returns bigint
language sql
as $$
  insert into net.http_request_queue (url, body, headers)
  values (http_post.url, http_post.body, http_post.headers) returning id;
$$;

create schema vault;
create table vault.decrypted_secrets (name text, decrypted_secret text);
