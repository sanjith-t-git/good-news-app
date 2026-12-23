-- Smaller doors: what strangers and readers can write is limited, so nobody can fill the database, and
-- visitors read only the columns the site shows.

-- ---------------------------------------------------------------------------
-- Tables and settings from the first schema that the site never came to use
-- ---------------------------------------------------------------------------

-- Any signed-in reader could add rows here without end. The site counts with count_visit() and
-- count_use(), and phones are kept in push_devices.
revoke all on public.events, public.push_subscriptions from anon, authenticated;

-- Notification settings belong to the device now, and there is no page for the others. The lists had
-- no limit. What a reader can still change: sounds, theme and settings_at.
revoke update (
  display_name, interest_categories, interest_regions, time_zone, notifications_enabled,
  quiet_start, quiet_end, max_per_day
) on public.profiles from authenticated;

-- ---------------------------------------------------------------------------
-- Phones
-- ---------------------------------------------------------------------------

-- As before, but with an end to it. Anyone can make up a device, so there are limits for each hour and
-- in all. The ones for readers without an account are lower, so that a flood of made-up devices leaves
-- room for readers who are signed in. An account keeps its ten latest devices.
create or replace function public.save_push_device(
  p_endpoint text, p_p256dh text, p_auth text, p_story_ids bigint[],
  p_time_zone text default 'UTC', p_quiet_start integer default 22,
  p_quiet_end integer default 8, p_max_per_day integer default 3
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_device bigint;
  v_auth text;
  v_zone text := coalesce(p_time_zone, 'UTC');
  v_all integer;
  v_all_strangers integer;
  v_hour integer;
  v_hour_strangers integer;
  v_room integer;
begin
  if p_story_ids is null or cardinality(p_story_ids) > 200 then
    raise exception 'between 0 and 200 stories' using errcode = '54000';
  end if;
  -- An unknown time zone would stop the sending for everyone, so it is tried out here.
  begin
    perform now() at time zone v_zone;
    if length(v_zone) > 64 then v_zone := 'UTC'; end if;
  exception when others then
    v_zone := 'UTC';
  end;

  select d.id, d.auth into v_device, v_auth
  from public.push_devices d where d.endpoint = p_endpoint for update;
  if v_device is not null and v_auth is distinct from p_auth then
    raise exception 'not this device' using errcode = '42501';
  end if;

  if v_device is null then
    select count(*), count(*) filter (where d.user_id is null),
      count(*) filter (where d.created_at > now() - interval '1 hour'),
      count(*) filter (where d.created_at > now() - interval '1 hour' and d.user_id is null)
    into v_all, v_all_strangers, v_hour, v_hour_strangers
    from public.push_devices d;
    if v_all >= 20000 or v_hour >= 500
       or (v_user is null and (v_all_strangers >= 15000 or v_hour_strangers >= 200)) then
      raise exception 'too many new devices, try again later' using errcode = '54000';
    end if;
    delete from public.push_devices d
    where d.id in (
      select o.id from public.push_devices o
      where o.user_id = v_user order by o.seen_at desc, o.id desc offset 9);
  end if;

  insert into public.push_devices as d (
    user_id, endpoint, p256dh, auth, time_zone, quiet_start, quiet_end, max_per_day
  ) values (
    v_user, p_endpoint, p_p256dh, p_auth, v_zone, p_quiet_start, p_quiet_end, p_max_per_day
  )
  on conflict (endpoint) do update
  set user_id = excluded.user_id, p256dh = excluded.p256dh, time_zone = excluded.time_zone,
      quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end,
      max_per_day = excluded.max_per_day, seen_at = now()
  where d.auth = excluded.auth
  returning d.id into v_device;
  if v_device is null then
    raise exception 'not this device' using errcode = '42501';
  end if;

  delete from public.push_follows f
  where f.device_id = v_device and f.story_id <> all (p_story_ids);
  -- Half a million rows are about 45 MB. Beyond that no story is added until some are gone.
  select 500000 - count(*) into v_room from (select 1 from public.push_follows limit 500000) x;
  insert into public.push_follows (device_id, story_id)
  select v_device, s.id from public.stories s
  where s.id = any (p_story_ids) and s.status <> 'closed'
    and not exists (
      select 1 from public.push_follows f where f.device_id = v_device and f.story_id = s.id)
  limit v_room
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Followers without an account
-- ---------------------------------------------------------------------------

-- What was counted for each story today, and how far it may go. Only two days are kept.
create table public.follow_days (
  day date not null,
  story_id bigint not null references public.stories (id) on delete cascade,
  ups integer not null default 0,
  downs integer not null default 0,
  most_ups integer not null,
  most_downs integer not null,
  primary key (day, story_id)
);
create index follow_days_story on public.follow_days (story_id);
alter table public.follow_days enable row level security;
revoke all on public.follow_days from public, anon, authenticated;

-- Nobody has to say who they are, so these numbers can't be proven. But one story's number can no longer
-- move far in a day: up by 100 or half of what it had, down by 10 or a quarter. This takes the place of
-- the limit of 20,000 changes a day for all stories together, which one person could use up for everyone.
create or replace function public.count_follows(p_on bigint[], p_off bigint[]) returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_day date := public.site_day();
  v_on bigint[] := array_remove(p_on, null);
  v_off bigint[] := array_remove(p_off, null);
  v_changes integer := cardinality(v_on) + cardinality(v_off);
begin
  if v_changes is null or v_changes > 400 then
    raise exception 'between 0 and 400 stories' using errcode = '54000';
  end if;
  delete from public.follow_days d where d.day < v_day - 1;
  with asked as (
    select s.id, (s.id = any (v_on))::integer as up, (s.id = any (v_off))::integer as down,
      s.device_follower_count as had
    from public.stories s
    where s.id = any (v_on || v_off) and s.status <> 'closed'
      and (s.id = any (v_on)) <> (s.id = any (v_off))
    order by s.id
  ),
  counted as (
    insert into public.follow_days as d (day, story_id, ups, downs, most_ups, most_downs)
    select v_day, a.id, a.up, a.down, greatest(100, a.had / 2), greatest(10, a.had / 4) from asked a
    on conflict (day, story_id) do update
    set ups = d.ups + excluded.ups, downs = d.downs + excluded.downs
    where d.ups + excluded.ups <= d.most_ups and d.downs + excluded.downs <= d.most_downs
    returning d.story_id
  )
  update public.stories s
  set device_follower_count = greatest(s.device_follower_count + a.up - a.down, 0)
  from counted c join asked a on a.id = c.story_id
  where s.id = c.story_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- The outlets' own words
-- ---------------------------------------------------------------------------

-- The site shows one sentence of an outlet's preview text at most, but the whole text could be read
-- through the API. This picks that sentence with the same rules as blurb() in web/lib/present.ts, and
-- only the sentence is public. The pipeline and the reviewer keep the whole text for their work.
create function public.first_sentence(p_text text, p_title text) returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  t text := btrim(regexp_replace(p_text, '\s+', ' ', 'g'));
  title text := ' ' || btrim(regexp_replace(lower(coalesce(p_title, '')), '[^[:alnum:]]+', ' ', 'g')) || ' ';
  echo text[];
  first integer := 1;
  next integer;
begin
  -- A few words copied from the headline, and a summary with a hole in it.
  echo := regexp_match(t, '^([^:.!?]{4,80}): +([^ ].*)$');
  if echo is not null
     and strpos(title, ' ' || btrim(regexp_replace(lower(echo[1]), '[^[:alnum:]]+', ' ', 'g')) || ' ') > 0 then
    if echo[2] ~ ' \.( |$)' then return null; end if;
    t := echo[2];
  end if;
  -- "AUSTIN, Texas (AP) - "
  t := btrim(regexp_replace(
    t, '^[A-Z][A-Za-z0-9_ .,''’]{1,40}(\([A-Z0-9 ./-]{2,20}\))? ?[–—-]{1,2} (?=[A-Z])', ''));
  if t is null or length(t) < 20
     or strpos(title, btrim(regexp_replace(lower(t), '[^[:alnum:]]+', ' ', 'g'))) > 0 then
    return null;
  end if;
  loop
    first := regexp_instr(t, '[.!?]["''”’)]*(?= [^[:lower:]]|$)', first);
    exit when first = 0;
    next := regexp_instr(t, '[.!?]["''”’)]*(?= [^[:lower:]]|$)', first, 1, 1);
    exit when next - 1 > 320;
    if next - 1 >= 40 and left(t, next - 1) !~ '\.{3}$'
       and left(t, first) !~ '(^|[ (.])([[:upper:]]|Mr|Mrs|Ms|Dr|St|Ste|Mt|Ft|Jr|Sr|Sgt|Lt|Capt|Col|Gen|Gov|Sen|Rep|Rev|Prof|No|vs|Inc|Co|Ltd|Jan|Feb|Aug|Sept?|Oct|Nov|Dec)\.$' then
      return left(t, next - 1);
    end if;
    first := next;
  end loop;
  -- A line without a full stop counts when it is short and wasn't cut off.
  return case when length(t) <= 120 and t !~ '(\.{3}|…)$' then t end;
end;
$$;
revoke execute on function public.first_sentence(text, text) from public, anon, authenticated;
grant execute on function public.first_sentence(text, text) to service_role;

alter table public.articles
  add column opening text generated always as (public.first_sentence(description, title)) stored;
alter table public.stories
  add column opening text generated always as (public.first_sentence(description, title)) stored;

-- Only what the site asks for. A column added later stays private until it is granted.
revoke select on public.articles, public.stories from anon, authenticated;
grant select (id, story_id, url, outlet, title, opening, published_at, feel_good_score)
  on public.articles to anon, authenticated;
grant select (
  id, title, opening, context, category, country, region, status, complete, watch_for,
  follower_count, device_follower_count, first_seen_at, last_update_at
) on public.stories to anon, authenticated;
