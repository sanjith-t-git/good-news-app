-- ---------------------------------------------------------------------------
-- How each story stands, judged by the reviewer
-- ---------------------------------------------------------------------------
-- Most stories are a single report of something that has already happened: a gift handed
-- over, an animal rescued, a prize won. There is nothing to follow, so the site shows them as
-- "Story completed" and offers no Follow button. Others have a next step to wait for (a goal
-- not yet reached, an appeal, a plan or a trial), and the reviewer writes one line on what to
-- watch for. The pipeline's own guess (first_report_finished) reads upbeat wording rather than
-- what is left to happen, so it is not used for this (docs/update-review-guide.md).
--
-- complete is null until the reviewer has looked: the site then shows the story as it always
-- has. An approved update on a completed story reopens it, and the reviewer looks again.

alter table public.stories
  add column complete boolean,
  add column watch_for text check (length(watch_for) between 10 and 160),
  add column outlook_checked_at timestamptz;

-- A story waits when it is open on the site and nobody has judged it, or when an update was
-- approved since it was last judged. Only stories the site shows count (as for story texts),
-- and only recent ones for a first look.
create function public.needs_outlook(s public.stories)
returns boolean
language sql
stable
set search_path = ''
as $$
  select s.status in ('new', 'developing', 'quiet')
    and (
      (s.outlook_checked_at is null and s.first_seen_at > now() - interval '14 days')
      or exists (
        select 1 from public.story_updates u
        where u.story_id = s.id and u.review_status = 'approved'
          and (s.outlook_checked_at is null or u.reviewed_at > s.outlook_checked_at))
    )
    and exists (
      select 1 from public.articles a
      where a.story_id = s.id and a.is_good_news is true
        and (s.first_seen_at >= '2026-12-18T21:00:00Z' or a.feel_good_score >= 0.85));
$$;

-- Stories with new updates first (their followers are waiting), then the most followed, then
-- the newest. Each comes with its approved updates and its latest three articles.
create function public.outlook_queue(p_limit integer default 20)
returns table (
  story_id bigint, title text, status public.story_status, complete boolean, watch_for text,
  first_seen_at timestamptz, follower_count integer, updates jsonb, articles jsonb
)
language sql
stable
set search_path = ''
as $$
  select s.id, s.title, s.status, s.complete, s.watch_for, s.first_seen_at, s.follower_count,
    coalesce((
      select jsonb_agg(jsonb_build_object('text', u.update_text, 'at', u.created_at)
                       order by u.created_at)
      from public.story_updates u
      where u.story_id = s.id and u.review_status = 'approved'), '[]'),
    (select jsonb_agg(jsonb_build_object(
        'title', x.title, 'outlet', x.outlet, 'url', x.url,
        'description', x.description, 'published_at', x.at) order by x.at desc)
     from (
       select a.title, a.outlet, a.url, a.description,
              coalesce(a.published_at, a.fetched_at) as at
       from public.articles a
       where a.story_id = s.id and a.is_good_news is true
       order by coalesce(a.published_at, a.fetched_at) desc, a.id desc
       limit 3) x)
  from public.stories s
  where public.needs_outlook(s)
  order by
    exists (select 1 from public.story_updates u
            where u.story_id = s.id and u.review_status = 'approved') desc,
    s.follower_count desc, s.id desc
  limit least(greatest(p_limit, 1), 50);
$$;

-- p_outlook is one of:
--   complete  the report is the whole story; nothing more is expected. Only for stories with
--             no approved update: a story whose update brought the ending is resolved.
--   open      something is still to happen; p_note says what to watch for.
--   resolved  an approved update brought the ending the story was waiting for.
-- Returns false when the story is not waiting.
create function public.set_outlook(p_story_id bigint, p_outlook text, p_note text default null)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_note text := nullif(trim(p_note), '');
  v_updated boolean;
begin
  if p_outlook not in ('complete', 'open', 'resolved') then
    raise exception 'the outlook must be complete, open or resolved, not %', p_outlook
      using errcode = '22023';
  end if;
  if p_outlook = 'open' then
    if v_note is null or length(v_note) not between 10 and 160 then
      raise exception 'an open story needs a line of 10 to 160 characters on what to watch for'
        using errcode = '22023';
    end if;
    if v_note ~* '(https?:|www\.|[<>@]|\[[^]]*\]\()' or v_note ~ E'[\\x01-\\x1f]' then
      raise exception 'the line must be plain, without links, addresses or markup'
        using errcode = '22023';
    end if;
  end if;
  select exists (
    select 1 from public.story_updates u
    where u.story_id = p_story_id and u.review_status = 'approved') into v_updated;
  if p_outlook = 'complete' and v_updated then
    raise exception 'story % has an approved update: if that update ended it, it is resolved',
      p_story_id using errcode = '22023';
  end if;
  if p_outlook = 'resolved' and not v_updated then
    raise exception 'story % has no approved update: a single finished report is complete',
      p_story_id using errcode = '22023';
  end if;

  update public.stories s
  set complete = (p_outlook = 'complete'),
      watch_for = case p_outlook when 'open' then v_note when 'complete' then null
                                 else s.watch_for end,
      status = case when p_outlook = 'resolved' then 'resolved'::public.story_status
                    else s.status end,
      resolved_at = case when p_outlook = 'resolved' then now() else s.resolved_at end,
      outlook_checked_at = now()
  where s.id = p_story_id and public.needs_outlook(s);
  return found;
end;
$$;

-- An approved update on a completed story reopens it: it was not the whole story after all.
create or replace function public.review_update(p_update_id bigint, p_approve boolean, p_note text)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_story bigint;
  v_created timestamptz;
begin
  update public.story_updates
  set review_status = case when p_approve then 'approved' else 'rejected' end::public.review_status,
      review_note = left(p_note, 300),
      reviewed_at = now()
  where id = p_update_id and review_status = 'pending'
  returning story_id, created_at into v_story, v_created;
  if not found then
    return false;
  end if;
  if p_approve then
    update public.stories
    set last_update_at = greatest(last_update_at, v_created),
        status = case when status in ('new', 'quiet') then 'developing'::public.story_status
                      else status end,
        complete = case when complete then null else complete end
    where id = v_story;
  end if;
  return true;
end;
$$;

-- A completed story is not "quiet": nobody is waiting for news of it.
create or replace function public.mark_quiet_stories(p_days integer default 60)
returns integer
language sql
volatile
set search_path = ''
as $$
  with changed as (
    update public.stories
    set status = 'quiet'
    where status in ('new', 'developing')
      and complete is not true
      and last_update_at < now() - make_interval(days => p_days)
    returning 1
  )
  select count(*)::integer from changed;
$$;

-- Token-checked versions for the scheduled reviewer (see the reviewer token migration).
create function public.reviewer_outlook_queue(p_token text, p_limit integer default 20)
returns setof jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return query select to_jsonb(q) from public.outlook_queue(p_limit) q;
end;
$$;

create function public.reviewer_set_outlook(
  p_token text, p_story_id bigint, p_outlook text, p_note text default null
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return public.set_outlook(p_story_id, p_outlook, p_note);
end;
$$;

revoke execute on function public.needs_outlook(public.stories) from public, anon, authenticated;
revoke execute on function public.outlook_queue(integer) from public, anon, authenticated;
revoke execute on function public.set_outlook(bigint, text, text) from public, anon, authenticated;
revoke execute on function public.review_update(bigint, boolean, text)
  from public, anon, authenticated;
revoke execute on function public.mark_quiet_stories(integer) from public, anon, authenticated;
revoke execute on function public.reviewer_outlook_queue(text, integer) from public, authenticated;
revoke execute on function public.reviewer_set_outlook(text, bigint, text, text)
  from public, authenticated;
grant execute on function public.needs_outlook(public.stories) to service_role;
grant execute on function public.outlook_queue(integer) to service_role;
grant execute on function public.set_outlook(bigint, text, text) to service_role;
grant execute on function public.review_update(bigint, boolean, text) to service_role;
grant execute on function public.mark_quiet_stories(integer) to service_role;
grant execute on function public.reviewer_outlook_queue(text, integer) to anon, service_role;
grant execute on function public.reviewer_set_outlook(text, bigint, text, text)
  to anon, service_role;
