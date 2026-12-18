-- Story tracking: update and resolution signals, quiet stories and cleanup.
--
-- last_update_at now means the last meaningful update (or the story's start), which is
-- what the app shows and what the quiet rule uses. last_article_at is when any article
-- last joined, which is what the grouping window uses.

alter table public.stories
  add column last_article_at timestamptz not null default now(),
  -- The first article already reported a finished outcome ("library opens"). Such
  -- stories are one-off good news rather than stories to follow, and get no
  -- resolution suggestion.
  add column first_report_finished boolean not null default false;

update public.stories set last_article_at = last_update_at;

create index stories_last_article on public.stories (last_article_at desc)
  where status in ('new', 'developing', 'quiet');

alter table public.articles
  -- 1 minus the highest similarity to the story's earlier articles; null for a story's
  -- first article.
  add column novelty real check (novelty between 0 and 2),
  add column progress_score real check (progress_score between 0 and 1),
  add column resolution_score real check (resolution_score between 0 and 1);

-- Grouping now also matches quiet stories (news can bring them back), within a window
-- on the last article rather than the last meaningful update.
drop function public.match_active_stories(extensions.halfvec, integer, integer);

create function public.match_active_stories(
  query_embedding extensions.halfvec(384),
  match_count integer default 5,
  max_age_days integer default 90
)
returns table (
  story_id bigint,
  similarity real,
  country public.country_code,
  article_count integer,
  places text[],
  organizations text[]
)
language sql
stable
set search_path = ''
as $$
  with nearest as (
    select
      c.story_id,
      c.centroid operator(extensions.<=>) query_embedding as distance
    from public.story_centroids c
    join public.stories s on s.id = c.story_id
    where s.status in ('new', 'developing', 'quiet')
      and s.last_article_at > now() - make_interval(days => max_age_days)
    order by distance
    limit least(greatest(match_count, 1), 20)
  )
  select
    n.story_id,
    (1 - n.distance)::real as similarity,
    s.country,
    s.article_count,
    coalesce((
      select array_agg(distinct p)
      from public.articles a, unnest(a.places) as p
      where a.story_id = n.story_id
    ), '{}'),
    coalesce((
      select array_agg(distinct o)
      from public.articles a, unnest(a.organizations) as o
      where a.story_id = n.story_id
    ), '{}')
  from nearest n
  join public.stories s on s.id = n.story_id
  order by n.distance;
$$;

-- A new article's similarity to each earlier article of a story (most recent 200), with
-- each earlier article's own novelty and whether it is already part of an update, for the
-- novelty score and the several-outlets check.
create function public.story_article_similarities(
  p_story_id bigint,
  query_embedding extensions.halfvec(384),
  p_exclude_article bigint default null
)
returns table (
  article_id bigint,
  outlet text,
  published_at timestamptz,
  similarity real,
  novelty real,
  in_update boolean
)
language sql
stable
set search_path = ''
as $$
  select
    a.id,
    a.outlet,
    coalesce(a.published_at, a.fetched_at),
    (1 - (e.embedding operator(extensions.<=>) query_embedding))::real,
    a.novelty,
    exists (
      select 1 from public.story_updates u
      where u.story_id = p_story_id and a.id = any (u.article_ids)
    )
  from public.articles a
  join public.article_embeddings e on e.article_id = a.id
  where a.story_id = p_story_id
    and a.id is distinct from p_exclude_article
  order by coalesce(a.published_at, a.fetched_at) desc
  limit 200;
$$;

-- Daily: stories with no meaningful update for p_days become quiet.
create function public.mark_quiet_stories(p_days integer default 60)
returns integer
language sql
volatile
set search_path = ''
as $$
  with changed as (
    update public.stories
    set status = 'quiet'
    where status in ('new', 'developing')
      and last_update_at < now() - make_interval(days => p_days)
    returning 1
  )
  select count(*)::integer from changed;
$$;

-- Daily cleanup. Articles that never joined a story are deleted after p_orphan_days.
-- Embeddings and centroids are only needed while a story can still be matched, so they
-- are dropped once a story is finished (resolved, ended differently or closed) or has
-- had no article for p_inactive_days. Old pipeline run rows go after p_run_days.
create function public.cleanup_pipeline_data(
  p_orphan_days integer default 3,
  p_inactive_days integer default 120,
  p_run_days integer default 90
)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  n_articles integer;
  n_embeddings integer;
  n_centroids integer;
  n_runs integer;
begin
  delete from public.articles
  where story_id is null and fetched_at < now() - make_interval(days => p_orphan_days);
  get diagnostics n_articles = row_count;

  delete from public.article_embeddings e
  using public.articles a, public.stories s
  where e.article_id = a.id and a.story_id = s.id
    and (s.status in ('resolved', 'ended_differently', 'closed')
         or s.last_article_at < now() - make_interval(days => p_inactive_days));
  get diagnostics n_embeddings = row_count;

  delete from public.story_centroids c
  using public.stories s
  where c.story_id = s.id
    and (s.status in ('resolved', 'ended_differently', 'closed')
         or s.last_article_at < now() - make_interval(days => p_inactive_days));
  get diagnostics n_centroids = row_count;

  delete from public.pipeline_runs where started_at < now() - make_interval(days => p_run_days);
  get diagnostics n_runs = row_count;

  return jsonb_build_object(
    'articles', n_articles,
    'embeddings', n_embeddings,
    'centroids', n_centroids,
    'runs', n_runs
  );
end;
$$;

revoke execute on function public.match_active_stories(extensions.halfvec, integer, integer)
  from public, anon, authenticated;
revoke execute on function public.story_article_similarities(bigint, extensions.halfvec, bigint)
  from public, anon, authenticated;
revoke execute on function public.mark_quiet_stories(integer) from public, anon, authenticated;
revoke execute on function public.cleanup_pipeline_data(integer, integer, integer)
  from public, anon, authenticated;

grant execute on function public.match_active_stories(extensions.halfvec, integer, integer)
  to service_role;
grant execute on function public.story_article_similarities(bigint, extensions.halfvec, bigint)
  to service_role;
grant execute on function public.mark_quiet_stories(integer) to service_role;
grant execute on function public.cleanup_pipeline_data(integer, integer, integer)
  to service_role;

-- What a job produced beyond the fixed counters (the daily health summary, cleanup counts).
alter table public.pipeline_runs
  add column details jsonb not null default '{}' check (jsonb_typeof(details) = 'object');

-- ---------------------------------------------------------------------------
-- Update review queue
-- ---------------------------------------------------------------------------
-- The pipeline's update rule only proposes updates. A scheduled reviewer checks each
-- proposal against the story's earlier headlines and approves or rejects it. Only
-- approved updates are public and can be pushed; rejected ones leave their articles in the
-- story's sources list. Proposals nobody reviews within a day expire (daily job).

create type public.review_status as enum ('pending', 'approved', 'rejected', 'expired');

alter table public.story_updates
  add column review_status public.review_status not null default 'pending',
  add column review_note text check (length(review_note) <= 300),
  add column reviewed_at timestamptz;

create index story_updates_pending on public.story_updates (created_at)
  where review_status = 'pending';

drop policy "Updates of visible stories are public" on public.story_updates;

create policy "Approved updates of visible stories are public"
  on public.story_updates for select to anon, authenticated
  using (
    review_status = 'approved'
    and exists (select 1 from public.stories s where s.id = story_id)
  );

-- The reviewer's view of the queue: each pending update with its story, the articles it
-- is based on, and the story's earlier headlines to compare against.
create function public.update_review_queue(p_limit integer default 20)
returns table (
  update_id bigint,
  story_id bigint,
  story_title text,
  update_text text,
  created_at timestamptz,
  update_articles jsonb,
  earlier_headlines jsonb
)
language sql
stable
set search_path = ''
as $$
  select
    u.id,
    u.story_id,
    s.title,
    u.update_text,
    u.created_at,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', a.title, 'outlet', a.outlet, 'url', a.url,
        'description', a.description, 'published_at', a.published_at)
        order by a.published_at)
      from public.articles a
      where a.id = any (u.article_ids)
    ), '[]'),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', e.title, 'outlet', e.outlet, 'published_at', e.published_at)
        order by e.published_at)
      from (
        select a.title, a.outlet, coalesce(a.published_at, a.fetched_at) as published_at
        from public.articles a
        where a.story_id = u.story_id
          and not (a.id = any (u.article_ids))
          and coalesce(a.published_at, a.fetched_at) <= u.created_at
        order by coalesce(a.published_at, a.fetched_at) desc
        limit 15
      ) e
    ), '[]')
  from public.story_updates u
  join public.stories s on s.id = u.story_id
  where u.review_status = 'pending'
  order by u.created_at
  limit least(greatest(p_limit, 1), 100);
$$;

-- Record a decision. Only pending updates can be decided, so a decision is never
-- overwritten. An approval is what moves the story: last_update_at, and new or quiet
-- becomes developing. Returns false when the update was not pending.
create function public.review_update(p_update_id bigint, p_approve boolean, p_note text)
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
                      else status end
    where id = v_story;
  end if;
  return true;
end;
$$;

-- Daily: proposals left unreviewed for p_hours expire, so stale news is never pushed.
create function public.expire_pending_updates(p_hours integer default 24)
returns integer
language sql
volatile
set search_path = ''
as $$
  with changed as (
    update public.story_updates
    set review_status = 'expired', reviewed_at = now()
    where review_status = 'pending'
      and created_at < now() - make_interval(hours => p_hours)
    returning 1
  )
  select count(*)::integer from changed;
$$;

revoke execute on function public.update_review_queue(integer) from public, anon, authenticated;
revoke execute on function public.review_update(bigint, boolean, text)
  from public, anon, authenticated;
revoke execute on function public.expire_pending_updates(integer) from public, anon, authenticated;
grant execute on function public.update_review_queue(integer) to service_role;
grant execute on function public.review_update(bigint, boolean, text) to service_role;
grant execute on function public.expire_pending_updates(integer) to service_role;
