-- Row level security, grants and user-facing functions.
--
-- Roles (Supabase):
--   anon           no session at all (a visitor before their first follow)
--   authenticated  any signed-in user, anonymous sessions included
--   service_role   the pipeline and server-side admin code; bypasses RLS
--
-- Rules:
--   * RLS is on for every table.
--   * Public read: stories (not closed), their good-news articles, updates,
--     milestones, souvenirs, questions and approved support links.
--   * Users read and change only their own follows, answers, house, stamps,
--     push subscriptions and profile, and only the columns listed below.
--   * Pipeline and admin tables have no grants: service role only.
--   * Admin writes go through server code that checks is_admin and then uses
--     the secret key, so there are no admin policies here.

-- ---------------------------------------------------------------------------
-- Start from nothing: drop Supabase's automatic grants on public objects,
-- for these tables and for any table created later.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;
-- PUBLIC's execute right on new functions is a global default, so it can only
-- be removed globally, not per schema.
alter default privileges for role postgres
  revoke execute on functions from public;

-- The service role (pipeline and admin server code) gets full access
-- explicitly. Newer Supabase projects no longer grant it by default.
alter default privileges for role postgres in schema public
  grant all on tables to service_role;
alter default privileges for role postgres in schema public
  grant all on sequences to service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;

-- ---------------------------------------------------------------------------
-- Turn on RLS everywhere
-- ---------------------------------------------------------------------------

alter table public.model_versions enable row level security;
alter table public.stories enable row level security;
alter table public.articles enable row level security;
alter table public.article_embeddings enable row level security;
alter table public.story_centroids enable row level security;
alter table public.story_updates enable row level security;
alter table public.milestones enable row level security;
alter table public.questions enable row level security;
alter table public.prediction_answers enable row level security;
alter table public.souvenirs enable row level security;
alter table public.house_items enable row level security;
alter table public.passport_stamps enable row level security;
alter table public.support_links enable row level security;
alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.events enable row level security;
alter table public.labels enable row level security;
alter table public.pipeline_runs enable row level security;
alter table public.pipeline_state enable row level security;
alter table public.feature_switches enable row level security;

-- ---------------------------------------------------------------------------
-- Public content
-- ---------------------------------------------------------------------------

grant select on
  public.stories,
  public.articles,
  public.story_updates,
  public.milestones,
  public.souvenirs,
  public.questions,
  public.support_links
to anon, authenticated;

create policy "Stories are public unless closed"
  on public.stories for select to anon, authenticated
  using (status <> 'closed');

-- The sources list on a story page. Articles that never joined a story, or
-- that the model rejected, stay private.
create policy "Good-news articles in visible stories are public"
  on public.articles for select to anon, authenticated
  using (
    story_id is not null
    and is_good_news is true
    and exists (select 1 from public.stories s where s.id = story_id)
  );

create policy "Updates of visible stories are public"
  on public.story_updates for select to anon, authenticated
  using (exists (select 1 from public.stories s where s.id = story_id));

create policy "Milestones of visible stories are public"
  on public.milestones for select to anon, authenticated
  using (exists (select 1 from public.stories s where s.id = story_id));

create policy "Souvenirs are public"
  on public.souvenirs for select to anon, authenticated
  using (true);

create policy "Questions of visible stories are public"
  on public.questions for select to anon, authenticated
  using (exists (select 1 from public.stories s where s.id = story_id));

create policy "Approved support links are public"
  on public.support_links for select to anon, authenticated
  using (
    status = 'approved'
    and exists (select 1 from public.stories s where s.id = story_id)
  );

-- ---------------------------------------------------------------------------
-- Profiles: created by trigger, users edit their own settings only.
-- is_admin can never be changed by a user.
-- ---------------------------------------------------------------------------

grant select on public.profiles to authenticated;
grant update (
  display_name,
  interest_categories,
  interest_regions,
  time_zone,
  notifications_enabled,
  quiet_start,
  quiet_end,
  max_per_day
) on public.profiles to authenticated;

create policy "Users read their own profile"
  on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Follows
-- ---------------------------------------------------------------------------

alter table public.follows alter column user_id set default auth.uid();

grant select, delete on public.follows to authenticated;
grant insert (user_id, story_id, muted) on public.follows to authenticated;
grant update (muted, last_seen_update_at) on public.follows to authenticated;

create policy "Users read their own follows"
  on public.follows for select to authenticated
  using (user_id = (select auth.uid()));

-- Only stories the user can see (closed stories are hidden by their policy).
create policy "Users follow visible stories"
  on public.follows for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.stories s where s.id = story_id)
  );

create policy "Users update their own follows"
  on public.follows for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users delete their own follows"
  on public.follows for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Prediction answers: open questions only, scores written by the server.
-- ---------------------------------------------------------------------------

alter table public.prediction_answers alter column user_id set default auth.uid();

grant select on public.prediction_answers to authenticated;
grant insert (user_id, question_id, choice, probability) on public.prediction_answers to authenticated;
grant update (choice, probability) on public.prediction_answers to authenticated;

create policy "Users read their own answers"
  on public.prediction_answers for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users answer open questions"
  on public.prediction_answers for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.questions q
      where q.id = question_id and q.outcome is null and now() < q.lock_at
    )
  );

create policy "Users change answers to open questions"
  on public.prediction_answers for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.questions q
      where q.id = question_id and q.outcome is null and now() < q.lock_at
    )
  );

-- A changed answer counts from when it was changed.
create function public.touch_answered_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.choice is distinct from old.choice or new.probability is distinct from old.probability then
    new.answered_at := now();
  end if;
  return new;
end;
$$;

create trigger prediction_answers_touch
  before update on public.prediction_answers
  for each row execute function public.touch_answered_at();

-- ---------------------------------------------------------------------------
-- House: souvenirs are added by the server, users only move them.
-- ---------------------------------------------------------------------------

grant select on public.house_items to authenticated;
grant update (spot) on public.house_items to authenticated;

create policy "Users read their own house"
  on public.house_items for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users move their own souvenirs"
  on public.house_items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Passport: read-only for users; stamps come from record_story_read().
-- ---------------------------------------------------------------------------

grant select on public.passport_stamps to authenticated;

create policy "Users read their own stamps"
  on public.passport_stamps for select to authenticated
  using (user_id = (select auth.uid()));

-- Called by the app once a story page has stayed open for a few seconds.
-- The country always comes from the story, never from the caller.
-- Returns true when this read earned a new stamp.
create function public.record_story_read(p_story_id bigint) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_country text;
  v_rows integer;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  select s.country into v_country
  from public.stories s
  where s.id = p_story_id and s.status <> 'closed';

  if v_country is null then
    return false;
  end if;

  insert into public.passport_stamps (user_id, country, first_story_id)
  values (v_user, v_country, p_story_id)
  on conflict (user_id, country) do nothing;

  get diagnostics v_rows = row_count;

  if v_rows > 0 then
    insert into public.events (user_id, type, story_id, properties)
    values (v_user, 'stamp_earned', p_story_id, jsonb_build_object('country', v_country));
  end if;

  return v_rows > 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- Push subscriptions
-- ---------------------------------------------------------------------------

alter table public.push_subscriptions alter column user_id set default auth.uid();

grant select, delete on public.push_subscriptions to authenticated;
grant insert (user_id, endpoint, keys) on public.push_subscriptions to authenticated;

create policy "Users read their own push subscriptions"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users add their own push subscriptions"
  on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users delete their own push subscriptions"
  on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Events: users can log their own events but never read them back.
-- Events only the server knows about can't be logged from the app.
-- ---------------------------------------------------------------------------

alter table public.events alter column user_id set default auth.uid();

grant insert (user_id, type, story_id, properties) on public.events to authenticated;

create policy "Users log their own events"
  on public.events for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and type not in ('notification_sent', 'souvenir_received', 'stamp_earned')
  );

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- For server-side admin checks with the user's own session.
create function public.is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.is_admin from public.profiles p where p.user_id = auth.uid()),
    false
  )
$$;

-- Functions created in this file: nobody but the owner and service role may
-- call them unless granted below.
revoke execute on all functions in schema public from public, anon, authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant execute on function public.record_story_read(bigint) to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.prediction_brier(public.prediction_choice, numeric, public.question_outcome)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: the feed and Following tab listen for story and update changes.
-- Realtime applies the select policies above.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.stories, public.story_updates;
  end if;
end;
$$;
