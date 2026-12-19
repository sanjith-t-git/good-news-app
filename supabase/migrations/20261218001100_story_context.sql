-- ---------------------------------------------------------------------------
-- "The story so far", written by the reviewer
-- ---------------------------------------------------------------------------
-- A few short paragraphs for the story page, in our own words, from the story's articles.
-- Paragraphs are split by blank lines. Null until one is written, and the page leaves it out.
-- The text is public and its writer reads web pages, so the checks here do not rely on the
-- writer: plain text only, no links, limited length, and only stories waiting in the queue.

alter table public.stories
  add column context text check (length(context) between 1 and 1600),
  add column context_checked_at timestamptz;

-- A story waits for text when it is new and nobody has looked yet, or when an update was
-- approved since. Only stories the site shows count: saved since the feel-good rule went live
-- (2026-12-18 21:00 UTC), or warm enough by score.
create function public.needs_context(s public.stories)
returns boolean
language sql
stable
set search_path = ''
as $$
  select s.status <> 'closed'
    and (
      (s.context_checked_at is null and s.first_seen_at > now() - interval '48 hours')
      or exists (
        select 1 from public.story_updates u
        where u.story_id = s.id and u.review_status = 'approved'
          and u.reviewed_at > now() - interval '48 hours'
          and (s.context_checked_at is null or u.reviewed_at > s.context_checked_at))
    )
    and exists (
      select 1 from public.articles a
      where a.story_id = s.id and a.is_good_news is true
        and (s.first_seen_at >= '2026-12-18T21:00:00Z' or a.feel_good_score >= 0.85));
$$;

-- Warmest first, with science and health picks (which have a low feel-good score by nature)
-- among them. Each story comes with its latest three articles.
create function public.context_queue(p_limit integer default 20)
returns table (
  story_id bigint, title text, status public.story_status, current_text text,
  updates jsonb, articles jsonb
)
language sql
stable
set search_path = ''
as $$
  select s.id, s.title, s.status, s.context,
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

-- p_text null means nothing could be written: the story leaves the queue and keeps any earlier
-- text. Returns false when the story is not waiting.
create function public.set_context(p_story_id bigint, p_text text)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
begin
  if p_text is not null then
    if length(p_text) not between 150 and 1600 then
      raise exception 'the text must be 150 to 1600 characters, not %', length(p_text)
        using errcode = '22023';
    end if;
    if array_length(regexp_split_to_array(p_text, E'\n\n'), 1) > 3 then
      raise exception 'the text must be at most three paragraphs' using errcode = '22023';
    end if;
    if p_text ~* '(https?:|www\.|[<>@]|\[[^]]*\]\()' or p_text ~ E'[\\x01-\\x09\\x0b-\\x1f]' then
      raise exception 'the text must be plain, without links, addresses or markup'
        using errcode = '22023';
    end if;
  end if;
  update public.stories s
  set context = coalesce(p_text, s.context), context_checked_at = now()
  where s.id = p_story_id and public.needs_context(s);
  return found;
end;
$$;

-- Token-checked versions for the scheduled reviewer (see the reviewer token migration).
create function public.reviewer_context_queue(p_token text, p_limit integer default 20)
returns setof jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return query select to_jsonb(q) from public.context_queue(p_limit) q;
end;
$$;

create function public.reviewer_set_context(p_token text, p_story_id bigint, p_text text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return public.set_context(p_story_id, p_text);
end;
$$;

revoke execute on function public.needs_context(public.stories) from public, anon, authenticated;
revoke execute on function public.context_queue(integer) from public, anon, authenticated;
revoke execute on function public.set_context(bigint, text) from public, anon, authenticated;
revoke execute on function public.reviewer_context_queue(text, integer) from public, authenticated;
revoke execute on function public.reviewer_set_context(text, bigint, text)
  from public, authenticated;
grant execute on function public.needs_context(public.stories) to service_role;
grant execute on function public.context_queue(integer) to service_role;
grant execute on function public.set_context(bigint, text) to service_role;
grant execute on function public.reviewer_context_queue(text, integer) to anon, service_role;
grant execute on function public.reviewer_set_context(text, bigint, text) to anon, service_role;
