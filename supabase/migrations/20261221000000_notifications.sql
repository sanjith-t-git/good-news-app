-- Notifications: which phones want them, for which stories, and who is due one now.
--
-- They work with and without an account, so everything hangs on the device, not on the user. A
-- device is known by the address its push service gave it (the endpoint), which only that browser
-- and we know. Nobody can read these tables through the API. A browser saves or removes its own
-- device through two functions, and has to show the device's secret (auth) to change it.
--
-- push_subscriptions, from the first schema, stays empty: it needs an account and holds no stories.

create table public.push_devices (
  id bigint generated always as identity primary key,
  -- Set while the reader is signed in, so that deleting the account also removes the device.
  user_id uuid references auth.users (id) on delete cascade,
  -- Only the push services of the browsers themselves. The pipeline sends requests to this address,
  -- so it must never be one that a stranger made up.
  endpoint text not null unique check (
    length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/[!-~]+$'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  time_zone text not null default 'UTC',
  -- Full hours on the reader's clock. The same hour twice means no quiet hours.
  quiet_start smallint not null default 22 check (quiet_start between 0 and 23),
  quiet_end smallint not null default 8 check (quiet_end between 0 and 23),
  max_per_day smallint not null default 3 check (max_per_day between 1 and 10),
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  last_success_at timestamptz
);

create index push_devices_user on public.push_devices (user_id);
create index push_devices_created on public.push_devices (created_at);

-- The followed stories a device wants to hear about. Muted ones are left out by the browser.
create table public.push_follows (
  device_id bigint not null references public.push_devices (id) on delete cascade,
  story_id bigint not null references public.stories (id) on delete cascade,
  -- Only news from after this moment counts: first the moment of following, then the latest news
  -- the reader was told about.
  news_after timestamptz not null default now(),
  last_sent_at timestamptz,
  primary key (device_id, story_id)
);

create index push_follows_story on public.push_follows (story_id);

alter table public.push_devices enable row level security;
alter table public.push_follows enable row level security;
revoke all on public.push_devices, public.push_follows from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- What a browser may do
-- ---------------------------------------------------------------------------

-- The public half of the key that signs our messages. A browser needs it to subscribe. The pipeline
-- writes it down when it holds the private half, so the site offers notifications only once there
-- is something that can send them.
create function public.push_key() returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.value from public.pipeline_state s where s.key = 'push_public_key';
$$;

-- Saves this device with the stories it wants to hear about: the whole list each time.
create function public.save_push_device(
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
  v_device bigint;
  v_auth text;
  v_zone text := coalesce(p_time_zone, 'UTC');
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
  -- Anyone may add a device, so a flood of made-up ones has to end somewhere.
  if v_device is null and (
    select count(*) from public.push_devices d where d.created_at > now() - interval '1 hour'
  ) >= 500 then
    raise exception 'too many new devices, try again later' using errcode = '54000';
  end if;

  insert into public.push_devices as d (
    user_id, endpoint, p256dh, auth, time_zone, quiet_start, quiet_end, max_per_day
  ) values (
    auth.uid(), p_endpoint, p_p256dh, p_auth, v_zone, p_quiet_start, p_quiet_end, p_max_per_day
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
  insert into public.push_follows (device_id, story_id)
  select v_device, s.id from public.stories s
  where s.id = any (p_story_ids) and s.status <> 'closed'
  on conflict do nothing;
end;
$$;

create function public.remove_push_device(p_endpoint text, p_auth text) returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.push_devices d where d.endpoint = p_endpoint and d.auth = p_auth;
$$;

-- ---------------------------------------------------------------------------
-- What the pipeline does
-- ---------------------------------------------------------------------------

-- Everyone who is due a notification at p_now, one row for each. The rules:
--   - news is an approved update, or the story being resolved, since the reader was last told
--   - it is at least 20 minutes old, so that an update and the ending approved in one review
--     arrive together, and at most 3 days, after which it is no longer news
--   - one notification for a story in 24 hours; what came in between goes into the next one
--   - no more than the reader's own limit in 24 hours, endings first, then the latest news
--   - nothing in the quiet hours on the reader's clock: it waits until they are over
create function public.push_due(p_now timestamptz default now(), p_limit integer default 1000)
returns table (
  device_id bigint, endpoint text, p256dh text, auth text, story_id bigint, title text,
  category public.story_category, update_text text, resolved boolean, through timestamptz
)
language sql
stable
set search_path = ''
as $$
  with news as (
    select s.id, s.title, s.category,
      (array_agg(u.update_text order by u.reviewed_at desc, u.id desc))[1] as update_text,
      case when s.status = 'resolved' then s.resolved_at end as ended,
      greatest(max(u.reviewed_at), case when s.status = 'resolved' then s.resolved_at end) as at
    from public.stories s
    join public.story_updates u on u.story_id = s.id and u.review_status = 'approved'
    where s.status <> 'closed'
    group by s.id
  ),
  due as (
    select d.id as device_id, d.endpoint, d.p256dh, d.auth, n.id as story_id, n.title, n.category,
      n.update_text, coalesce(n.ended > f.news_after, false) as resolved, n.at,
      d.max_per_day - (
        select count(*) from public.push_follows x
        where x.device_id = d.id and x.last_sent_at > p_now - interval '24 hours') as room
    from news n
    join public.push_follows f on f.story_id = n.id and f.news_after < n.at
    join public.push_devices d on d.id = f.device_id
    cross join lateral (
      select extract(hour from p_now at time zone d.time_zone)::integer as hour) clock
    where n.at between p_now - interval '3 days' and p_now - interval '20 minutes'
      and (f.last_sent_at is null or f.last_sent_at <= p_now - interval '24 hours')
      and not case
        when d.quiet_start <= d.quiet_end then clock.hour >= d.quiet_start and clock.hour < d.quiet_end
        else clock.hour >= d.quiet_start or clock.hour < d.quiet_end end
  ),
  ranked as (
    select due.*, row_number() over (
      partition by due.device_id order by due.resolved desc, due.at desc, due.story_id desc) as place
    from due
  )
  select r.device_id, r.endpoint, r.p256dh, r.auth, r.story_id, r.title, r.category,
    r.update_text, r.resolved, r.at
  from ranked r
  where r.place <= r.room
  order by r.at, r.device_id
  limit least(greatest(p_limit, 1), 1000);
$$;

create function public.push_sent(p_device_id bigint, p_story_id bigint, p_through timestamptz)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  update public.push_follows f
  set last_sent_at = now(), news_after = greatest(f.news_after, p_through)
  where f.device_id = p_device_id and f.story_id = p_story_id;
  update public.push_devices d set last_success_at = now() where d.id = p_device_id;
end;
$$;

-- The browser said no, or was removed: its push service answers that the address is gone.
create function public.push_gone(p_device_id bigint) returns void
language sql
volatile
set search_path = ''
as $$
  delete from public.push_devices d where d.id = p_device_id;
$$;

-- Daily: devices that haven't opened Goody for half a year.
create function public.forget_old_push_devices(p_days integer default 180) returns integer
language sql
volatile
set search_path = ''
as $$
  with gone as (
    delete from public.push_devices d
    where d.seen_at < now() - make_interval(days => greatest(p_days, 30))
    returning 1
  )
  select count(*)::integer from gone;
$$;

revoke execute on function public.push_key() from public;
revoke execute on function public.save_push_device(
  text, text, text, bigint[], text, integer, integer, integer) from public;
revoke execute on function public.remove_push_device(text, text) from public;
revoke execute on function public.push_due(timestamptz, integer) from public, anon, authenticated;
revoke execute on function public.push_sent(bigint, bigint, timestamptz)
  from public, anon, authenticated;
revoke execute on function public.push_gone(bigint) from public, anon, authenticated;
revoke execute on function public.forget_old_push_devices(integer)
  from public, anon, authenticated;
grant execute on function public.push_key() to anon, authenticated, service_role;
grant execute on function public.save_push_device(
  text, text, text, bigint[], text, integer, integer, integer) to anon, authenticated;
grant execute on function public.remove_push_device(text, text) to anon, authenticated;
grant execute on function public.push_due(timestamptz, integer) to service_role;
grant execute on function public.push_sent(bigint, bigint, timestamptz) to service_role;
grant execute on function public.push_gone(bigint) to service_role;
grant execute on function public.forget_old_push_devices(integer) to service_role;
grant select, insert, update, delete on public.push_devices, public.push_follows to service_role;
