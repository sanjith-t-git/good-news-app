-- ---------------------------------------------------------------------------
-- The reviewer settles where a story happens
-- ---------------------------------------------------------------------------
-- The pipeline guesses the country from place names, which are often wrong for small outlets. The
-- reviewer reads the article to write the story's text, so it confirms or corrects the country then.

-- The queue now shows the country as it stands.
drop function public.context_queue(integer);
create function public.context_queue(p_limit integer default 20)
returns table (
  story_id bigint, title text, status public.story_status, country text, current_text text,
  updates jsonb, articles jsonb
)
language sql
stable
set search_path = ''
as $$
  select s.id, s.title, s.status, s.country::text, s.context,
    coalesce((
      select jsonb_agg(u.update_text order by u.created_at)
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
  where public.needs_context(s)
  order by greatest(
      (select max(a.feel_good_score) from public.articles a where a.story_id = s.id),
      case when s.category in ('health_medicine', 'science_space') then 0.9 else 0 end
    ) desc, s.id desc
  limit least(greatest(p_limit, 1), 50);
$$;

-- Both null means that the story belongs to no single country. Only a story waiting for its text
-- can change, so this comes before set_context. Returns false when the story is not waiting.
create function public.set_country(p_story_id bigint, p_country text, p_region public.world_region)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
begin
  if (p_country is null) <> (p_region is null) then
    raise exception 'a country needs its region' using errcode = '22023';
  end if;
  update public.stories s
  set country = p_country, region = p_region
  where s.id = p_story_id and public.needs_context(s);
  return found;
end;
$$;

create function public.reviewer_set_country(
  p_token text, p_story_id bigint, p_country text, p_region public.world_region
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return public.set_country(p_story_id, p_country, p_region);
end;
$$;

revoke execute on function public.context_queue(integer) from public, anon, authenticated;
revoke execute on function public.set_country(bigint, text, public.world_region)
  from public, anon, authenticated;
revoke execute on function public.reviewer_set_country(text, bigint, text, public.world_region)
  from public, authenticated;
grant execute on function public.context_queue(integer) to service_role;
grant execute on function public.set_country(bigint, text, public.world_region) to service_role;
grant execute on function public.reviewer_set_country(text, bigint, text, public.world_region)
  to anon, service_role;
