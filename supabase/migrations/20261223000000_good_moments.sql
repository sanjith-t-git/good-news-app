-- The jar of good moments: saves the letters a reader wrote to their account, so that they survive a
-- lost phone and are on every device.
--
-- Letters are personal. Only the reader who wrote one can read it through the API. The pipeline's key
-- can't, because it has no use for them.

create table public.good_moments (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Made on the device, so that a letter can be sent again without becoming two.
  id uuid not null,
  day date,
  text text,
  more text,
  picture text check (picture ~ '^[a-z]{1,40}$'),
  -- Which envelope it is in.
  look integer check (look >= 0),
  changed_at timestamptz not null,
  -- A letter that was taken out leaves only this mark, and nothing of what it said. Without the mark,
  -- another device that still has the letter could not tell that it is gone.
  removed boolean not null default false,
  primary key (user_id, id),
  check (case when removed then num_nonnulls(day, text, more, picture, look) = 0
         else num_nulls(day, text, more, picture, look) = 0
              and char_length(text) between 1 and 110 and char_length(more) <= 70 end)
);

alter table public.good_moments enable row level security;
revoke all on public.good_moments from public, anon, authenticated, service_role;
grant select on public.good_moments to authenticated;

create policy "Users read their own good moments"
  on public.good_moments for select to authenticated
  using (user_id = (select auth.uid()));

-- Saves letters that were written, changed or taken out:
-- [{"id", "day", "text", "more", "picture", "look", "at"}, {"id", "at", "removed": true}].
-- Devices can report in any order, and more than once: the latest change to a letter is the one that
-- counts. A device whose clock runs ahead can't claim a time that hasn't come yet.
create function public.merge_moments(p_moments jsonb) returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if jsonb_typeof(p_moments) is distinct from 'array' then
    raise exception 'not a list of letters' using errcode = '22023';
  end if;
  if jsonb_array_length(p_moments) > 500 then
    raise exception 'too many letters' using errcode = '54000';
  end if;
  insert into public.good_moments as g
    (user_id, id, day, text, more, picture, look, changed_at, removed)
  select distinct on (w.id) v_user, w.id,
    case when not w.gone then w.day end, case when not w.gone then w.text end,
    case when not w.gone then w.more end, case when not w.gone then w.picture end,
    case when not w.gone then w.look end, w.changed_at, w.gone
  from (
    select r.*, coalesce(r.removed, false) as gone,
      date_trunc('milliseconds', case when r.at > now() then now() else r.at end) as changed_at
    from jsonb_to_recordset(p_moments) as r
      (id uuid, day date, text text, more text, picture text, look integer, at timestamptz, removed boolean)
  ) w
  -- Taking out a letter that never got here leaves nothing to remember.
  where not w.gone or exists (
    select 1 from public.good_moments h where h.user_id = v_user and h.id = w.id
  )
  order by w.id, w.changed_at desc
  on conflict (user_id, id) do update
    set day = excluded.day, text = excluded.text, more = excluded.more, picture = excluded.picture,
        look = excluded.look, changed_at = excluded.changed_at, removed = excluded.removed
    where excluded.changed_at > g.changed_at;
  if (select count(*) from public.good_moments g where g.user_id = v_user) > 10000 then
    raise exception 'too many letters' using errcode = '54000';
  end if;
end;
$$;

revoke execute on function public.merge_moments(jsonb) from public, anon, service_role;
grant execute on function public.merge_moments(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Backups: the two functions from the account backups, with the letters added. Older backups, which
-- have none, can still be restored.
-- ---------------------------------------------------------------------------

create or replace function public.export_accounts(p_token text) returns jsonb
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
    'good_moments', (select coalesce(jsonb_agg(to_jsonb(g)), '[]') from public.good_moments g),
    'push_subscriptions', (
      select coalesce(jsonb_agg(to_jsonb(p) - 'id'), '[]') from public.push_subscriptions p)
  );
end;
$$;

create or replace function public.restore_accounts(p_backup jsonb) returns jsonb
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
    'prediction_answers', 'house_items', 'passport_stamps', 'good_moments',
    'push_subscriptions'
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
