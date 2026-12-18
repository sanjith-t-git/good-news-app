-- Story matching for the pipeline's grouping step.
--
-- The pipeline asks for the few active stories nearest to a new article instead of
-- downloading every centroid, which keeps API egress small. The function also returns
-- what the merge guard needs: the story's country and the specific places and
-- organizations its articles mention. Service role only.

create function public.match_active_stories(
  query_embedding extensions.halfvec(384),
  match_count integer default 5,
  max_age_days integer default 30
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
    where s.status in ('new', 'developing')
      and s.last_update_at > now() - make_interval(days => max_age_days)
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

revoke execute on function public.match_active_stories(extensions.halfvec, integer, integer)
  from public, anon, authenticated;
grant execute on function public.match_active_stories(extensions.halfvec, integer, integer)
  to service_role;
