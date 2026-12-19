-- Accounts: what a signed-in reader keeps across devices, and a way to erase it all.
--
-- The app only ever saves: the sign-in itself (held by Supabase Auth), followed stories, seen
-- stories and a few settings. Every row belongs to one user and goes when that user goes.

-- ---------------------------------------------------------------------------
-- Seen stories. Users read their own. New rows come only from merge_seen(), which keeps the list
-- to a fixed length.
-- ---------------------------------------------------------------------------

create table public.seen_stories (
  user_id uuid not null references auth.users (id) on delete cascade,
  story_id bigint not null references public.stories (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, story_id)
);

create index seen_stories_story on public.seen_stories (story_id);

alter table public.seen_stories enable row level security;
revoke all on public.seen_stories from public, anon, authenticated;
grant select on public.seen_stories to authenticated;

create policy "Users read their own seen stories"
  on public.seen_stories for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Settings. settings_at is empty until the reader's first device has sent its own.
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column sounds boolean not null default true,
  add column theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  add column settings_at timestamptz;

grant update (sounds, theme, settings_at) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Follows: at most 500 each.
-- ---------------------------------------------------------------------------

create function public.limit_follows() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.follows f where f.user_id = new.user_id) >= 500 then
    raise exception 'too many follows' using errcode = '54000';
  end if;
  return new;
end;
$$;

create trigger follows_limit
  before insert on public.follows
  for each row execute function public.limit_follows();

-- Adds stories to the caller's follows. p_ids runs from newest to oldest, and stories that are
-- gone or already followed are skipped. followed_at can't be set from the app, so this function
-- sets it to keep the order.
create function public.merge_follows(p_ids bigint[]) returns void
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
  v_room := 500 - (select count(*) from public.follows f where f.user_id = v_user);
  insert into public.follows (user_id, story_id, followed_at)
  select v_user, s.id, now() - min(w.place) * interval '1 millisecond'
  from unnest(p_ids) with ordinality as w (id, place)
  join public.stories s on s.id = w.id and s.status <> 'closed'
  where not exists (
    select 1 from public.follows f where f.user_id = v_user and f.story_id = s.id
  )
  group by s.id
  order by min(w.place)
  limit greatest(v_room, 0)
  on conflict do nothing;
end;
$$;

-- Adds stories to the caller's seen list. p_ids runs from oldest to latest. Only the latest 2000
-- are kept.
create function public.merge_seen(p_ids bigint[]) returns void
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
  if cardinality(p_ids) > 2000 then
    raise exception 'too many stories' using errcode = '54000';
  end if;
  insert into public.seen_stories (user_id, story_id, seen_at)
  select v_user, s.id, now() + max(w.place) * interval '1 microsecond'
  from unnest(p_ids) with ordinality as w (id, place)
  join public.stories s on s.id = w.id
  group by s.id
  on conflict do nothing;
  delete from public.seen_stories d
  where d.user_id = v_user
    and d.story_id in (
      select o.story_id from public.seen_stories o
      where o.user_id = v_user
      order by o.seen_at desc, o.story_id desc
      offset 2000
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- Delete my account. Everything else goes with the user through "on delete cascade", except the
-- sign-in log, which holds the email address without pointing at the user.
-- It takes no argument, so nobody can name another account.
-- ---------------------------------------------------------------------------

create function public.delete_my_account() returns void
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
  delete from auth.audit_log_entries where payload ->> 'actor_id' = v_user::text;
  delete from auth.users where id = v_user;
end;
$$;

revoke execute on function public.limit_follows() from public, anon, authenticated;
revoke execute on function public.merge_follows(bigint[]) from public, anon;
revoke execute on function public.merge_seen(bigint[]) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.merge_follows(bigint[]) to authenticated;
grant execute on function public.merge_seen(bigint[]) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
