-- ---------------------------------------------------------------------------
-- Grouping by the reviewer
-- ---------------------------------------------------------------------------
-- The pipeline's anchored grouping keeps joins precise but leaves many real follow-ups in a
-- story of their own (docs/story-tracking-report.md, section 7). The scheduled reviewer checks
-- recent one-article stories against their nearest earlier stories and moves the article when
-- it is clearly the same story. Each move is logged. A moved article that arrives 12 hours or
-- more after the story's previous article becomes a proposed update, reviewed in the same run.

alter table public.stories add column grouping_checked_at timestamptz;

create index stories_grouping_unchecked on public.stories (first_seen_at)
  where grouping_checked_at is null and article_count = 1;

create table public.grouping_moves (
  id bigint generated always as identity primary key,
  article_id bigint not null references public.articles (id) on delete cascade,
  from_story bigint not null,
  to_story bigint not null references public.stories (id) on delete cascade,
  note text not null check (length(note) between 1 and 300),
  proposed_update bigint references public.story_updates (id) on delete set null,
  moved_at timestamptz not null default now()
);

alter table public.grouping_moves enable row level security;
revoke all on public.grouping_moves from public, anon, authenticated;

-- Recent one-article stories nobody has checked, each with its article and its three nearest
-- earlier open stories (by the closest article in each), shown by their first headline and
-- latest four.
create function public.grouping_queue(p_hours integer default 36, p_limit integer default 20)
returns table (
  story_id bigint,
  article jsonb,
  candidates jsonb
)
language sql
stable
set search_path = ''
as $$
  select
    s.id,
    jsonb_build_object(
      'id', a.id, 'title', a.title, 'outlet', a.outlet, 'url', a.url,
      'description', a.description,
      'published_at', coalesce(a.published_at, a.fetched_at)),
    coalesce((
      select jsonb_agg(c.cand order by c.similarity desc)
      from (
        select
          near.story_id,
          max(near.similarity) as similarity,
          jsonb_build_object(
            'story_id', near.story_id,
            'title', max(cs.title),
            'article_count', max(cs.article_count),
            'headlines', (
              select jsonb_agg(jsonb_build_object(
                'title', h.title, 'outlet', h.outlet, 'published_at', h.at) order by h.at)
              from (
                select x.title, x.outlet, x.at, x.rn, x.n
                from (
                  select a2.title, a2.outlet, coalesce(a2.published_at, a2.fetched_at) as at,
                         row_number() over (order by coalesce(a2.published_at, a2.fetched_at)) as rn,
                         count(*) over () as n
                  from public.articles a2
                  where a2.story_id = near.story_id
                ) x
                where x.rn = 1 or x.rn > x.n - 4
              ) h
            )
          ) as cand
        from (
          select a3.story_id,
                 1 - (e3.embedding operator(extensions.<=>) e.embedding) as similarity
          from public.article_embeddings e3
          join public.articles a3 on a3.id = e3.article_id
          where a3.story_id is not null
            and a3.story_id <> s.id
          order by e3.embedding operator(extensions.<=>) e.embedding
          limit 60
        ) near
        join public.stories cs on cs.id = near.story_id
        where cs.status in ('new', 'developing', 'quiet')
          and cs.first_seen_at <= s.first_seen_at
        group by near.story_id
        order by max(near.similarity) desc
        limit 3
      ) c
    ), '[]')
  from public.stories s
  join public.articles a on a.story_id = s.id
  join public.article_embeddings e on e.article_id = a.id
  where s.grouping_checked_at is null
    and s.article_count = 1
    and s.status = 'new'
    and s.first_seen_at > now() - make_interval(hours => p_hours)
  order by s.first_seen_at
  limit least(greatest(p_limit, 1), 50);
$$;

-- Leave a one-article story as it is (it is a story of its own).
create function public.keep_story(p_story_id bigint)
returns boolean
language sql
volatile
set search_path = ''
as $$
  with changed as (
    update public.stories set grouping_checked_at = now()
    where id = p_story_id and grouping_checked_at is null
    returning 1
  )
  select exists (select 1 from changed);
$$;

-- Move the only article of a recent one-article story into an earlier open story, then delete
-- the emptied story. Refused (returns an error code in 'error') when the source story is not a
-- one-article story, has followers or other links, or the target is closed or newer.
create function public.move_article(p_article_id bigint, p_to_story bigint, p_note text)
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
     or exists (select 1 from public.follows where story_id = v_src.id) then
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

-- Token-checked versions for the scheduled reviewer (see the reviewer token migration).
create function public.reviewer_grouping_queue(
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
  return query select to_jsonb(q) from public.grouping_queue(p_hours, p_limit) q;
end;
$$;

create function public.reviewer_move_article(
  p_token text, p_article_id bigint, p_to_story bigint, p_note text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return public.move_article(p_article_id, p_to_story, p_note);
end;
$$;

create function public.reviewer_keep_story(p_token text, p_story_id bigint)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return public.keep_story(p_story_id);
end;
$$;

revoke execute on function public.grouping_queue(integer, integer) from public, anon, authenticated;
revoke execute on function public.keep_story(bigint) from public, anon, authenticated;
revoke execute on function public.move_article(bigint, bigint, text) from public, anon, authenticated;
revoke execute on function public.reviewer_grouping_queue(text, integer, integer)
  from public, authenticated;
revoke execute on function public.reviewer_move_article(text, bigint, bigint, text)
  from public, authenticated;
revoke execute on function public.reviewer_keep_story(text, bigint) from public, authenticated;
grant execute on function public.grouping_queue(integer, integer) to service_role;
grant execute on function public.keep_story(bigint) to service_role;
grant execute on function public.move_article(bigint, bigint, text) to service_role;
grant execute on function public.reviewer_grouping_queue(text, integer, integer)
  to anon, service_role;
grant execute on function public.reviewer_move_article(text, bigint, bigint, text)
  to anon, service_role;
grant execute on function public.reviewer_keep_story(text, bigint) to anon, service_role;
