-- ---------------------------------------------------------------------------
-- Science and health picks, checked by the reviewer
-- ---------------------------------------------------------------------------
-- The science model finds real advances but only about half of its picks are ones
-- (docs/model-report.md, section 12), so a pick is not stored as an article at once. It waits
-- here until the reviewer says yes or no. The next pipeline run turns each approved pick into
-- an article and a story. Picks nobody reviews within 36 hours expire (daily job).

create table public.science_candidates (
  id bigint generated always as identity primary key,
  url text not null unique,
  -- The headline without outlet suffix, in lower case: one syndicated text is one pick.
  title_key text not null unique check (length(title_key) between 1 and 500),
  title text not null check (length(title) between 1 and 500),
  outlet text not null,
  description text,
  published_at timestamptz not null,
  science_score real not null check (science_score between 0 and 1),
  is_health boolean not null default false,
  -- What the pipeline needs to write the article once approved (its GDELT fields and scores).
  record jsonb not null,
  status public.review_status not null default 'pending',
  category public.story_category,
  review_note text check (length(review_note) <= 300),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  published_article_at timestamptz,
  constraint approved_has_category check (
    status <> 'approved' or category in ('health_medicine', 'science_space'))
);

create index science_candidates_pending on public.science_candidates (created_at)
  where status = 'pending';
create index science_candidates_to_publish on public.science_candidates (reviewed_at)
  where status = 'approved' and published_article_at is null;

alter table public.science_candidates enable row level security;
revoke all on public.science_candidates from public, anon, authenticated;
grant select, insert, update, delete on public.science_candidates to service_role;

-- Pending picks, health and medicine first, then the model's best.
create function public.science_queue(p_limit integer default 20)
returns table (
  candidate_id bigint, title text, outlet text, url text, description text,
  published_at timestamptz, is_health boolean
)
language sql
stable
set search_path = ''
as $$
  select c.id, c.title, c.outlet, c.url, c.description, c.published_at, c.is_health
  from public.science_candidates c
  where c.status = 'pending' and c.created_at > now() - interval '36 hours'
  order by c.is_health desc, c.science_score desc, c.id
  limit least(greatest(p_limit, 1), 50);
$$;

-- p_category: 'health_medicine' or 'science_space' approves, null rejects. Returns false when
-- the pick is not pending.
create function public.decide_science(
  p_candidate_id bigint, p_category public.story_category, p_note text
)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
begin
  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'a review note is required' using errcode = '22023';
  end if;
  if p_category is not null and p_category not in ('health_medicine', 'science_space') then
    raise exception 'the category must be health_medicine or science_space' using errcode = '22023';
  end if;
  update public.science_candidates
  set status = case when p_category is null then 'rejected' else 'approved' end::public.review_status,
      category = p_category,
      review_note = left(trim(p_note), 300),
      reviewed_at = now()
  where id = p_candidate_id and status = 'pending';
  return found;
end;
$$;

-- Daily: old pending picks expire. Decided picks stay: they are labels for the next training.
create function public.expire_science_candidates(p_hours integer default 36)
returns integer
language sql
volatile
set search_path = ''
as $$
  with changed as (
    update public.science_candidates
    set status = 'expired', reviewed_at = now()
    where status = 'pending' and created_at < now() - make_interval(hours => p_hours)
    returning 1
  )
  select count(*)::integer from changed;
$$;

-- Token-checked versions for the scheduled reviewer (see the reviewer token migration).
create function public.reviewer_science_queue(p_token text, p_limit integer default 20)
returns setof jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return query select to_jsonb(q) from public.science_queue(p_limit) q;
end;
$$;

create function public.reviewer_decide_science(
  p_token text, p_candidate_id bigint, p_category public.story_category, p_note text
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return public.decide_science(p_candidate_id, p_category, p_note);
end;
$$;

revoke execute on function public.science_queue(integer) from public, anon, authenticated;
revoke execute on function public.decide_science(bigint, public.story_category, text)
  from public, anon, authenticated;
revoke execute on function public.expire_science_candidates(integer)
  from public, anon, authenticated;
revoke execute on function public.reviewer_science_queue(text, integer) from public, authenticated;
revoke execute on function public.reviewer_decide_science(text, bigint, public.story_category, text)
  from public, authenticated;
grant execute on function public.science_queue(integer) to service_role;
grant execute on function public.decide_science(bigint, public.story_category, text)
  to service_role;
grant execute on function public.expire_science_candidates(integer) to service_role;
grant execute on function public.reviewer_science_queue(text, integer) to anon, service_role;
grant execute on function public.reviewer_decide_science(text, bigint, public.story_category, text)
  to anon, service_role;
