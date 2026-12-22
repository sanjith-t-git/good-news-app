-- How many people use Goody, whether they come back, and how many follow each story.
--
-- Nobody is told apart here. A browser remembers for itself when it was here first and last, and once
-- a day it says only "my first visit was 7 days ago, and my last one was 3 days ago". The database adds
-- one to a counter. That is enough to know how many different people came in any week or month, and
-- how many came back, without an id for anyone.

-- One row for each pair of numbers a day saw. On a first visit both are 0.
create table public.visit_days (
  day date not null,
  age smallint not null check (age between 0 and 400),
  gap smallint not null check (gap between 0 and age and (gap > 0 or age = 0)),
  visits integer not null check (visits > 0),
  primary key (day, age, gap)
);

-- Where first visits came from: the word after ?from= in a link that was shared, or the site it was on.
create table public.visit_sources (
  day date not null,
  source text not null check (source ~ '^[a-z0-9.-]{1,40}$'),
  visits integer not null check (visits > 0),
  primary key (day, source)
);

-- Which parts of Goody were used, at most once a day by each browser.
create table public.use_days (
  day date not null,
  what text not null check (what in (
    'story', 'reels', 'following', 'house', 'jar', 'passport', 'share', 'install', 'tour', 'tour_skipped', 'follows'
  )),
  uses integer not null check (uses > 0),
  primary key (day, what)
);

alter table public.visit_days enable row level security;
alter table public.visit_sources enable row level security;
alter table public.use_days enable row level security;
revoke all on public.visit_days, public.visit_sources, public.use_days from public, anon, authenticated;

-- Followers who have no account. follower_count holds the ones who have.
alter table public.stories
  add column device_follower_count integer not null default 0 check (device_follower_count >= 0);

-- Days are counted where Goody is run from, and lib/count.ts uses the same ones.
create function public.site_day() returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'America/Chicago')::date $$;

-- Anyone can call this, so made-up visits can't fill the database: a day has a fixed number of rows.
create function public.count_visit(p_age integer, p_gap integer, p_source text default null) returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_day date := public.site_day();
  v_age integer := least(greatest(coalesce(p_age, 0), 0), 400);
  v_gap integer := case when v_age = 0 then 0 else least(greatest(coalesce(p_gap, 1), 1), v_age) end;
  v_source text := lower(coalesce(p_source, 'direct'));
begin
  if exists (select 1 from public.visit_days d where d.day = v_day and d.age = v_age and d.gap = v_gap)
     or (select count(*) from public.visit_days d where d.day = v_day) < 3000 then
    insert into public.visit_days as d (day, age, gap, visits) values (v_day, v_age, v_gap, 1)
    on conflict (day, age, gap) do update set visits = d.visits + 1;
  end if;
  if v_age = 0 then
    if v_source !~ '^[a-z0-9.-]{1,40}$' or (
      not exists (select 1 from public.visit_sources s where s.day = v_day and s.source = v_source)
      and (select count(*) from public.visit_sources s where s.day = v_day) >= 40
    ) then
      v_source := 'other';
    end if;
    insert into public.visit_sources as s (day, source, visits) values (v_day, v_source, 1)
    on conflict (day, source) do update set visits = s.visits + 1;
  end if;
end;
$$;

create function public.count_use(p_what text) returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_what is null or p_what = 'follows' then
    raise exception 'not a part of the site' using errcode = '22023';
  end if;
  insert into public.use_days as u (day, what, uses) values (public.site_day(), p_what, 1)
  on conflict (day, what) do update set uses = u.uses + 1;
end;
$$;

-- A browser without an account says which stories it follows now and which it let go. It remembers what
-- it has said, so each follow is counted once. After 20,000 changes a day nothing more is counted.
create function public.count_follows(p_on bigint[], p_off bigint[]) returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_changes integer := cardinality(p_on) + cardinality(p_off);
begin
  if v_changes is null or v_changes > 400 then
    raise exception 'between 0 and 400 stories' using errcode = '54000';
  end if;
  if v_changes = 0 or coalesce(
    (select u.uses from public.use_days u where u.day = public.site_day() and u.what = 'follows'), 0
  ) >= 20000 then
    return;
  end if;
  insert into public.use_days as u (day, what, uses) values (public.site_day(), 'follows', v_changes)
  on conflict (day, what) do update set uses = u.uses + excluded.uses;
  update public.stories s
  set device_follower_count = greatest(
    s.device_follower_count + (s.id = any (p_on))::integer - (s.id = any (p_off))::integer, 0)
  where s.id = any (p_on || p_off) and s.status <> 'closed';
end;
$$;

-- How many people follow a story, not counting the one who asks. p_counted says whether this browser is
-- among the followers without an account.
create function public.other_followers(p_story bigint, p_counted boolean default false) returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    s.follower_count + s.device_follower_count - coalesce(p_counted, false)::integer
    - exists (select 1 from public.follows f where f.story_id = s.id and f.user_id = auth.uid())::integer, 0)
  from public.stories s
  where s.id = p_story and s.status <> 'closed'
$$;

-- Everything on the numbers page, for admins only.
create function public.site_numbers() returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := public.site_day();
begin
  if not public.is_admin() then
    raise exception 'only for the people who run Goody' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'today', v_today,
    'days', (
      select jsonb_agg(jsonb_build_object('day', c.day::date, 'all', c.people, 'new', c.fresh) order by c.day)
      from (
        select d.day, coalesce(sum(v.visits), 0) as people, coalesce(sum(v.visits) filter (where v.age = 0), 0) as fresh
        from generate_series(v_today - 29, v_today, interval '1 day') as d (day)
        left join public.visit_days v on v.day = d.day::date
        group by d.day
      ) c),
    -- Someone counts once in a stretch of days: at their first visit in it, which is the one whose
    -- last visit before was earlier than the stretch.
    'week', (
      select coalesce(sum(v.visits), 0) from public.visit_days v
      where v.day > v_today - 7 and (v.age = 0 or v.day - v.gap <= v_today - 7)),
    'week_before', (
      select coalesce(sum(v.visits), 0) from public.visit_days v
      where v.day > v_today - 14 and v.day <= v_today - 7 and (v.age = 0 or v.day - v.gap <= v_today - 14)),
    'month', (
      select coalesce(sum(v.visits), 0) from public.visit_days v
      where v.day > v_today - 30 and (v.age = 0 or v.day - v.gap <= v_today - 30)),
    'ever', (select coalesce(sum(v.visits), 0) from public.visit_days v where v.age = 0),
    -- Of the people whose first visit was long enough ago, how many came back. Each is counted once.
    'returned', (
      select jsonb_object_agg(r.name, jsonb_build_object(
        'of', (select coalesce(sum(v.visits), 0) from public.visit_days v
               where v.age = 0 and v.day <= v_today - r.last - 1),
        'came', (select coalesce(sum(v.visits), 0) from public.visit_days v
                 where v.age between r.first and r.last and v.age - v.gap < r.first
                   and v.day - v.age <= v_today - r.last - 1)))
      from (values ('next_day', 1, 1), ('first_week', 1, 7), ('second_week', 8, 14)) as r (name, first, last)),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('source', c.source, 'visits', c.n) order by c.n desc, c.source), '[]')
      from (select s.source, sum(s.visits) as n from public.visit_sources s
            where s.day > v_today - 30 group by s.source order by 2 desc, 1 limit 12) c),
    'uses', (
      select coalesce(jsonb_object_agg(c.what, c.n), '{}')
      from (select u.what, sum(u.uses) as n from public.use_days u
            where u.day > v_today - 7 and u.what <> 'follows' group by u.what) c),
    'stories', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'title', c.title, 'status', c.status, 'followers', c.n, 'accounts', c.follower_count
      ) order by c.n desc, c.id desc), '[]')
      from (select s.id, s.title, s.status, s.follower_count, s.follower_count + s.device_follower_count as n
            from public.stories s where s.follower_count + s.device_follower_count > 0
            order by 5 desc, 1 desc limit 50) c),
    'accounts', (select count(*) from auth.users),
    'notified', (select count(*) from public.push_devices)
  );
end;
$$;

revoke execute on function public.site_day() from public, anon, authenticated;
revoke execute on function public.count_visit(integer, integer, text) from public;
revoke execute on function public.count_use(text) from public;
revoke execute on function public.count_follows(bigint[], bigint[]) from public;
revoke execute on function public.other_followers(bigint, boolean) from public;
revoke execute on function public.site_numbers() from public, anon;
grant execute on function public.count_visit(integer, integer, text) to anon, authenticated;
grant execute on function public.count_use(text) to anon, authenticated;
grant execute on function public.count_follows(bigint[], bigint[]) to anon, authenticated;
grant execute on function public.other_followers(bigint, boolean) to anon, authenticated;
grant execute on function public.site_numbers() to authenticated;
