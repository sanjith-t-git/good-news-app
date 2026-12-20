-- ---------------------------------------------------------------------------
-- Joins checked by the reviewer, and splitting a wrong one off
-- ---------------------------------------------------------------------------
-- The reviewer used to see only one-article stories, so an article that the pipeline joined to
-- the wrong story stayed there: the live check of 2026-12-20 found Angel Tree and kettle
-- stories from different towns merged (Augusta with Ocala, Regina with Racine), and one
-- story's text described the wrong town. Now the reviewer also checks recent joins and can
-- split a wrongly joined article into a story of its own. Each split is logged with the moves.

alter table public.articles add column join_checked_at timestamptz;

-- Recent articles that joined an existing open story, not checked yet, each with the story's
-- first headline and its other latest four. Articles the reviewer moved in are left out.
create function public.join_queue(p_hours integer default 36, p_limit integer default 20)
returns table (article jsonb, story jsonb)
language sql
stable
set search_path = ''
as $$
  select
    jsonb_build_object(
      'id', a.id, 'title', a.title, 'outlet', a.outlet, 'url', a.url,
      'description', a.description,
      'published_at', coalesce(a.published_at, a.fetched_at)),
    jsonb_build_object(
      'story_id', s.id, 'title', s.title, 'country', s.country,
      'article_count', s.article_count,
      'headlines', (
        select jsonb_agg(jsonb_build_object(
          'title', h.title, 'outlet', h.outlet, 'published_at', h.at) order by h.at)
        from (
          select x.title, x.outlet, x.at
          from (
            select a2.title, a2.outlet, coalesce(a2.published_at, a2.fetched_at) as at,
                   a2.id = (select min(f.id) from public.articles f where f.story_id = s.id)
                     as is_first,
                   row_number() over (order by a2.id desc) as rn
            from public.articles a2
            where a2.story_id = s.id and a2.id <> a.id
          ) x
          where x.is_first or x.rn <= 4
        ) h
      ))
  from public.articles a
  join public.stories s on s.id = a.story_id
  where a.join_checked_at is null
    and a.fetched_at > now() - make_interval(hours => p_hours)
    and s.status in ('new', 'developing', 'quiet')
    and a.id > (select min(f.id) from public.articles f where f.story_id = s.id)
    and not exists (select 1 from public.grouping_moves m where m.article_id = a.id)
  order by a.fetched_at
  limit least(greatest(p_limit, 1), 50);
$$;

-- The join is right: take the article off the queue.
create function public.confirm_join(p_article_id bigint)
returns boolean
language sql
volatile
set search_path = ''
as $$
  with changed as (
    update public.articles set join_checked_at = now()
    where id = p_article_id and story_id is not null and join_checked_at is null
    returning 1
  )
  select exists (select 1 from changed);
$$;

-- Take a wrongly joined article out of its story into a new story of its own. Refused (an
-- error code in 'error') for the story's first article, which anchors it, for a finished or
-- closed story, and for an article that is part of an approved update. Pending updates that
-- include it are rejected. The old story's text is cleared, since it may describe the article
-- that left, and is written again if the story is still recent.
create function public.split_article(p_article_id bigint, p_note text)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_art public.articles;
  v_story public.stories;
  v_first bigint;
  v_at timestamptz;
  v_new bigint;
begin
  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'a note is required' using errcode = '22023';
  end if;
  select * into v_art from public.articles where id = p_article_id for update;
  if v_art.id is null or v_art.story_id is null then
    return jsonb_build_object('split', false, 'error', 'article not found or not in a story');
  end if;
  select * into v_story from public.stories where id = v_art.story_id for update;
  if v_story.status not in ('new', 'developing', 'quiet') then
    return jsonb_build_object('split', false, 'error', 'story is finished or closed');
  end if;
  select min(id) into v_first from public.articles where story_id = v_story.id;
  if v_first = v_art.id then
    return jsonb_build_object('split', false, 'error', 'the first article anchors the story');
  end if;
  if exists (
    select 1 from public.story_updates u
    where u.story_id = v_story.id and v_art.id = any(u.article_ids)
      and u.review_status = 'approved'
  ) then
    return jsonb_build_object('split', false, 'error', 'article is part of an approved update');
  end if;

  v_at := coalesce(v_art.published_at, v_art.fetched_at);
  insert into public.stories (
    title, country, region, category, status, first_seen_at, last_update_at, last_article_at,
    grouping_checked_at)
  values (
    left(v_art.title, 300), v_art.story_country,
    case when v_art.story_country is not distinct from v_story.country then v_story.region end,
    v_story.category, 'new', v_at, v_at, v_at, now())
  returning id into v_new;
  insert into public.story_centroids (story_id, centroid)
  select v_new, e.embedding from public.article_embeddings e where e.article_id = v_art.id;

  update public.articles set story_id = v_new, join_checked_at = now() where id = v_art.id;
  update public.story_updates
  set review_status = 'rejected', review_note = 'Article split into a story of its own',
      reviewed_at = now()
  where story_id = v_story.id and v_art.id = any(article_ids) and review_status = 'pending';
  update public.stories s
  set last_article_at = coalesce((
        select max(coalesce(a.published_at, a.fetched_at))
        from public.articles a where a.story_id = s.id), s.last_article_at),
      title = case when s.title = v_art.title
        then (select left(a.title, 300) from public.articles a where a.id = v_first)
        else s.title end,
      context = null,
      context_checked_at = null
  where s.id = v_story.id;

  insert into public.grouping_moves (article_id, from_story, to_story, note)
  values (v_art.id, v_story.id, v_new, left(trim(p_note), 300));
  return jsonb_build_object('split', true, 'new_story', v_new);
end;
$$;

-- Token-checked versions for the scheduled reviewer.
create function public.reviewer_join_queue(
  p_token text, p_hours integer default 36, p_limit integer default 20
)
returns setof jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return query select to_jsonb(q) from public.join_queue(p_hours, p_limit) q;
end;
$$;

create function public.reviewer_confirm_join(p_token text, p_article_id bigint)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return public.confirm_join(p_article_id);
end;
$$;

create function public.reviewer_split_article(p_token text, p_article_id bigint, p_note text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return public.split_article(p_article_id, p_note);
end;
$$;

revoke execute on function public.join_queue(integer, integer) from public, anon, authenticated;
revoke execute on function public.confirm_join(bigint) from public, anon, authenticated;
revoke execute on function public.split_article(bigint, text) from public, anon, authenticated;
revoke execute on function public.reviewer_join_queue(text, integer, integer)
  from public, authenticated;
revoke execute on function public.reviewer_confirm_join(text, bigint) from public, authenticated;
revoke execute on function public.reviewer_split_article(text, bigint, text)
  from public, authenticated;
grant execute on function public.join_queue(integer, integer) to service_role;
grant execute on function public.confirm_join(bigint) to service_role;
grant execute on function public.split_article(bigint, text) to service_role;
grant execute on function public.reviewer_join_queue(text, integer, integer)
  to anon, service_role;
grant execute on function public.reviewer_confirm_join(text, bigint) to anon, service_role;
grant execute on function public.reviewer_split_article(text, bigint, text)
  to anon, service_role;
