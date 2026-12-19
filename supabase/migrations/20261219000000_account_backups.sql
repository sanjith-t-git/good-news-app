-- Backups of what readers keep in their accounts.
--
-- A job outside this project asks for export_accounts() once a day. It holds a backup token that
-- can do this one thing: it reads nothing else and changes nothing. Only the token's SHA-256 hash
-- is stored here, and revoking it takes effect on the next request.
-- restore_accounts() puts a backup back. No API role may call it.

create table public.backup_tokens (
  id bigint generated always as identity primary key,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  label text not null check (length(label) <= 60),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

alter table public.backup_tokens enable row level security;
revoke all on public.backup_tokens from public, anon, authenticated;

-- Everything needed to rebuild the accounts. Usage events are left out on purpose, and so are
-- sign-in sessions: readers sign in again after a restore. Stories are included only when an
-- account points at them.
create function public.export_accounts(p_token text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_token is null or length(p_token) < 32 or not exists (
    select 1 from public.backup_tokens t
    where t.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
      and t.revoked_at is null
  ) then
    raise exception 'invalid backup token' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'version', 1,
    'made_at', now(),
    'users', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', u.id, 'aud', u.aud, 'role', u.role, 'email', u.email,
        'email_confirmed_at', u.email_confirmed_at,
        'raw_app_meta_data', u.raw_app_meta_data, 'raw_user_meta_data', u.raw_user_meta_data,
        'created_at', u.created_at, 'updated_at', u.updated_at, 'is_anonymous', u.is_anonymous
      )), '[]') from auth.users u),
    'identities', (
      select coalesce(jsonb_agg(to_jsonb(i) - 'email'), '[]') from auth.identities i),
    'stories', (
      select coalesce(jsonb_agg(to_jsonb(s) || '{"follower_count": 0, "article_count": 0}'), '[]')
      from public.stories s
      where s.id in (
        select f.story_id from public.follows f
        union select v.story_id from public.seen_stories v
        union select p.first_story_id from public.passport_stamps p
        union select q.story_id from public.questions q
        union select o.story_id from public.souvenirs o)),
    'questions', (select coalesce(jsonb_agg(to_jsonb(q)), '[]') from public.questions q),
    'souvenirs', (
      select coalesce(jsonb_agg(to_jsonb(o) - 'created_by'), '[]') from public.souvenirs o),
    'profiles', (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from public.profiles p),
    'follows', (select coalesce(jsonb_agg(to_jsonb(f)), '[]') from public.follows f),
    'seen_stories', (select coalesce(jsonb_agg(to_jsonb(v)), '[]') from public.seen_stories v),
    'prediction_answers', (
      select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.prediction_answers a),
    'house_items', (select coalesce(jsonb_agg(to_jsonb(h)), '[]') from public.house_items h),
    'passport_stamps', (
      select coalesce(jsonb_agg(to_jsonb(p)), '[]') from public.passport_stamps p),
    'push_subscriptions', (
      select coalesce(jsonb_agg(to_jsonb(p) - 'id'), '[]') from public.push_subscriptions p)
  );
end;
$$;

-- Adds rows that are missing. Columns the backup doesn't know get their usual value.
create function public.restore_rows(p_table regclass, p_rows jsonb) returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_columns text;
  v_count integer;
begin
  select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_columns
  from pg_catalog.pg_attribute a
  where a.attrelid = p_table and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
    and (p_rows -> 0) ? a.attname;
  if v_columns is null then
    return 0;
  end if;
  execute format(
    'insert into %1$s (%2$s) overriding system value
     select %2$s from jsonb_populate_recordset(null::%1$s, $1) on conflict do nothing',
    p_table, v_columns
  ) using p_rows;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Puts back what is missing and leaves what is there alone, so it is safe to run twice. Someone
-- who has signed up again in the meantime gets their old things in their new account. Accounts
-- deleted after the backup was made come back too, and have to be deleted again.
create function public.restore_accounts(p_backup jsonb) returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_known uuid[];
  v_new uuid[];
  v_ids jsonb;
  v_rows jsonb;
  v_name text;
  v_done jsonb := '{}';
begin
  if p_backup ->> 'version' is distinct from '1' then
    raise exception 'this is not a backup made by export_accounts()';
  end if;

  select coalesce(array_agg(u.id), '{}') into v_known from auth.users u;
  select coalesce(jsonb_agg(r || '{"instance_id": "00000000-0000-0000-0000-000000000000",
    "confirmation_token": "", "recovery_token": "", "email_change_token_new": "",
    "email_change": ""}'), '[]') into v_rows
  from jsonb_array_elements(p_backup -> 'users') r;
  v_done := v_done || jsonb_build_object('users', public.restore_rows('auth.users', v_rows));

  -- Old id -> the id to use now: the same one, or that of the account with the same email.
  select coalesce(jsonb_object_agg(r ->> 'id', u.id), '{}') into v_ids
  from jsonb_array_elements(p_backup -> 'users') r
  join auth.users u on u.id = (r ->> 'id')::uuid
    or (u.email = r ->> 'email'
        and not exists (select 1 from auth.users same where same.id = (r ->> 'id')::uuid));

  -- New users were just given an empty profile. Theirs is in the backup.
  select coalesce(array_agg(u.id), '{}') into v_new from auth.users u where u.id <> all (v_known);
  delete from public.profiles p
  where p.user_id = any (v_new)
    and exists (select 1 from jsonb_array_elements(p_backup -> 'profiles') r
                where r ->> 'user_id' = p.user_id::text);

  alter table public.follows disable trigger follows_limit;
  foreach v_name in array array[
    'identities', 'stories', 'questions', 'souvenirs', 'profiles', 'follows', 'seen_stories',
    'prediction_answers', 'house_items', 'passport_stamps', 'push_subscriptions'
  ] loop
    select coalesce(jsonb_agg(
      case when r ? 'user_id' then r || jsonb_build_object('user_id', v_ids -> (r ->> 'user_id'))
      else r end), '[]') into v_rows
    from jsonb_array_elements(p_backup -> v_name) r
    where not r ? 'user_id' or v_ids ? (r ->> 'user_id');
    v_done := v_done || jsonb_build_object(v_name, public.restore_rows(
      (case v_name when 'identities' then 'auth.' else 'public.' end || v_name)::regclass, v_rows));
  end loop;
  alter table public.follows enable trigger follows_limit;

  -- New rows continue after the restored ones.
  foreach v_name in array array['stories', 'questions', 'souvenirs'] loop
    execute format(
      'select setval(pg_get_serial_sequence(%L, ''id''),
         greatest((select max(id) from public.%I), nextval(pg_get_serial_sequence(%L, ''id''))))',
      'public.' || v_name, v_name, 'public.' || v_name);
  end loop;
  return v_done;
end;
$$;

revoke execute on function public.export_accounts(text) from public, authenticated, service_role;
revoke execute on function public.restore_rows(regclass, jsonb)
  from public, anon, authenticated, service_role;
revoke execute on function public.restore_accounts(jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.export_accounts(text) to anon;
