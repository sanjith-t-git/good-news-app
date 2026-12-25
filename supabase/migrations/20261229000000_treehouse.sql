-- The treehouse: saves the stories a reader kept and the acorns they found to their account, so that they
-- are on every device and survive a lost phone.

-- ---------------------------------------------------------------------------
-- Kept stories. Readers see and take out their own. New rows come only from merge_keeps().
-- ---------------------------------------------------------------------------

create table public.kept_stories (
  user_id uuid not null references auth.users (id) on delete cascade,
  story_id bigint not null references public.stories (id) on delete cascade,
  -- The day on the reader's own calendar. The keepsake stands in the room of that month.
  kept_on date not null,
  -- Only for the order of the list.
  added_at timestamptz not null default now(),
  primary key (user_id, story_id)
);

create index kept_stories_story on public.kept_stories (story_id);

alter table public.kept_stories enable row level security;
revoke all on public.kept_stories from public, anon, authenticated;
grant select, delete on public.kept_stories to authenticated;

create policy "Users read their own kept stories"
  on public.kept_stories for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users take out their own kept stories"
  on public.kept_stories for delete to authenticated
  using (user_id = (select auth.uid()));

-- p_ids runs from newest to oldest, and p_days says when each was kept. Stories that are gone are
-- skipped, and so is what goes beyond 500. When two devices kept the same story, the earlier day counts.
-- A day can't be before the story was here or after tomorrow, which it already is somewhere.
create function public.merge_keeps(p_ids bigint[], p_days date[]) returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_room integer;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if cardinality(p_ids) > 500 then
    raise exception 'too many stories' using errcode = '54000';
  end if;
  if cardinality(p_ids) is distinct from cardinality(p_days) then
    raise exception 'every story needs a day' using errcode = '22023';
  end if;
  -- One device at a time, so that two together can't go beyond the limit.
  perform 1 from public.profiles p where p.user_id = v_user for update;
  update public.kept_stories k set kept_on = w.day
  from (
    select s.id, min(greatest(u.day, s.first_seen_at::date - 1)) as day
    from unnest(p_ids, p_days) as u (id, day)
    join public.stories s on s.id = u.id
    group by s.id
  ) w
  where k.user_id = v_user and k.story_id = w.id and w.day < k.kept_on;
  v_room := 500 - (select count(*) from public.kept_stories k where k.user_id = v_user);
  insert into public.kept_stories (user_id, story_id, kept_on, added_at)
  select v_user, s.id,
    min(least(greatest(coalesce(u.day, current_date), s.first_seen_at::date - 1), current_date + 1)),
    now() - min(u.place) * interval '1 microsecond'
  from rows from (unnest(p_ids), unnest(p_days)) with ordinality as u (id, day, place)
  join public.stories s on s.id = u.id and s.status <> 'closed'
  where not exists (
    select 1 from public.kept_stories k where k.user_id = v_user and k.story_id = s.id
  )
  group by s.id
  order by min(u.place)
  limit greatest(v_room, 0)
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Found acorns: at most one a day, so the days are all there is to know.
-- ---------------------------------------------------------------------------

create table public.found_acorns (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);

alter table public.found_acorns enable row level security;
revoke all on public.found_acorns from public, anon, authenticated;
grant select on public.found_acorns to authenticated;

create policy "Users read their own acorns"
  on public.found_acorns for select to authenticated
  using (user_id = (select auth.uid()));

-- Days from before there were acorns, or that haven't come yet, are left out.
create function public.merge_acorns(p_days date[]) returns void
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
  if cardinality(p_days) > 5000 then
    raise exception 'too many days' using errcode = '54000';
  end if;
  insert into public.found_acorns (user_id, day)
  select distinct v_user, d.day from unnest(p_days) as d (day)
  where d.day between date '2026-12-01' and current_date + 1
  on conflict do nothing;
end;
$$;

revoke execute on function public.merge_keeps(bigint[], date[]) from public, anon;
revoke execute on function public.merge_acorns(date[]) from public, anon;
grant execute on function public.merge_keeps(bigint[], date[]) to authenticated;
grant execute on function public.merge_acorns(date[]) to authenticated;

-- ---------------------------------------------------------------------------
-- A story that somebody kept is not folded into another one, like one that somebody follows.
-- ---------------------------------------------------------------------------

create or replace function public.move_article(p_article_id bigint, p_to_story bigint, p_note text)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_from bigint;
  v_at timestamptz;
  v_title text;
  v_src public.stories;
  v_dst public.stories;
  v_prev timestamptz;
  v_update bigint;
begin
  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'a note is required' using errcode = '22023';
  end if;
  select story_id, coalesce(published_at, fetched_at), title into v_from, v_at, v_title
  from public.articles where id = p_article_id for update;
  if v_from is null then
    return jsonb_build_object('moved', false, 'error', 'article not found or not in a story');
  end if;
  select * into v_src from public.stories where id = v_from for update;
  select * into v_dst from public.stories where id = p_to_story for update;
  if v_dst.id is null or v_dst.id = v_src.id then
    return jsonb_build_object('moved', false, 'error', 'target story not found');
  end if;
  if v_src.article_count <> 1 or v_src.status <> 'new' or v_src.follower_count > 0
     or v_src.is_featured or exists (select 1 from public.story_updates where story_id = v_src.id)
     or exists (select 1 from public.follows where story_id = v_src.id)
     or exists (select 1 from public.kept_stories where story_id = v_src.id) then
    return jsonb_build_object('moved', false, 'error', 'source story is not a plain one-article story');
  end if;
  if v_dst.status not in ('new', 'developing', 'quiet') or v_dst.first_seen_at > v_src.first_seen_at then
    return jsonb_build_object('moved', false, 'error', 'target story is closed or newer');
  end if;

  select max(coalesce(published_at, fetched_at)) into v_prev
  from public.articles where story_id = v_dst.id;

  update public.articles set story_id = v_dst.id where id = p_article_id;
  update public.stories
  set last_article_at = greatest(coalesce(last_article_at, v_at), v_at)
  where id = v_dst.id;

  if v_prev is not null and v_at >= v_prev + interval '12 hours' then
    insert into public.story_updates (story_id, article_ids, update_text)
    values (v_dst.id, array[p_article_id],
            case when length(v_title) <= 140 then v_title else left(v_title, 139) || '…' end)
    returning id into v_update;
  end if;

  insert into public.grouping_moves (article_id, from_story, to_story, note, proposed_update)
  values (p_article_id, v_src.id, v_dst.id, left(trim(p_note), 300), v_update);
  delete from public.stories where id = v_src.id;

  return jsonb_build_object('moved', true, 'to_story', v_dst.id, 'proposed_update', v_update);
end;
$$;

-- ---------------------------------------------------------------------------
-- Backups: the two functions as they were, with the treehouse added. Older backups, which have none, can
-- still be restored.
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
        union select k.story_id from public.kept_stories k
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
    'kept_stories', (select coalesce(jsonb_agg(to_jsonb(k)), '[]') from public.kept_stories k),
    'found_acorns', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.found_acorns a),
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
    'prediction_answers', 'house_items', 'passport_stamps', 'kept_stories', 'found_acorns',
    'good_moments', 'push_subscriptions'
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
