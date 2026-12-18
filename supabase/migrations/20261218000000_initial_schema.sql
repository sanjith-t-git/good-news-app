-- Initial schema: tables, types, indexes and triggers.
-- Row level security and grants are in the next migration.

create extension if not exists vector with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.story_status as enum (
  'new', 'developing', 'resolved', 'quiet', 'ended_differently', 'closed'
);

create type public.story_category as enum (
  'animals_wildlife',
  'environment_climate',
  'health_medicine',
  'science_space',
  'community',
  'education',
  'innovation_technology',
  'rescue_recovery',
  'culture_heritage',
  'human_rights_peace'
);

create type public.world_region as enum (
  'africa',
  'asia',
  'europe',
  'latin_america_caribbean',
  'middle_east',
  'north_america',
  'oceania'
);

create type public.souvenir_type as enum (
  'dog', 'cat', 'bird', 'big_animal', 'sea_life', 'plant',
  'building', 'medicine', 'science', 'nature', 'community'
);

create type public.label_value as enum ('good', 'not_good', 'unsure');
create type public.label_source as enum ('initial_set', 'admin_correction');
create type public.question_outcome as enum ('yes', 'no', 'void');
create type public.prediction_choice as enum ('yes', 'no');
create type public.support_link_status as enum ('pending', 'approved', 'rejected');
create type public.run_status as enum ('running', 'succeeded', 'failed');

create type public.event_type as enum (
  'app_open', 'story_view', 'follow', 'unfollow', 'prediction_made',
  'notification_sent', 'notification_opened', 'souvenir_received',
  'house_opened', 'stamp_earned', 'support_link_clicked', 'install',
  'push_enabled', 'push_disabled'
);

-- ---------------------------------------------------------------------------
-- Model versions (referenced by articles)
-- ---------------------------------------------------------------------------

create table public.model_versions (
  version text primary key,
  trained_at timestamptz not null default now(),
  training_size integer not null check (training_size >= 0),
  test_precision real check (test_precision between 0 and 1),
  test_recall real check (test_recall between 0 and 1),
  active boolean not null default false
);

-- At most one active model.
create unique index model_versions_one_active on public.model_versions (active) where active;

-- ---------------------------------------------------------------------------
-- Stories and articles
-- ---------------------------------------------------------------------------

-- Countries are ISO 3166-1 alpha-2 codes. GDELT uses FIPS 10-4 codes, so the
-- pipeline converts them before writing.
create domain public.country_code as text check (value ~ '^[A-Z]{2}$');

create table public.stories (
  id bigint generated always as identity primary key,
  title text not null check (length(title) between 1 and 300),
  description text check (length(description) <= 1000),
  category public.story_category,
  country public.country_code,
  region public.world_region,
  status public.story_status not null default 'new',
  article_count integer not null default 0 check (article_count >= 0),
  follower_count integer not null default 0 check (follower_count >= 0),
  is_featured boolean not null default false,
  featured_at timestamptz,
  first_seen_at timestamptz not null default now(),
  last_update_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution_score real check (resolution_score between 0 and 1),
  resolution_suggested_at timestamptz,
  closing_note text check (length(closing_note) <= 500),
  constraint resolved_has_time check (status <> 'resolved' or resolved_at is not null)
);

create index stories_status_last_update on public.stories (status, last_update_at desc);
create index stories_featured on public.stories (featured_at desc) where is_featured;
create index stories_resolution_queue on public.stories (resolution_score desc)
  where resolution_suggested_at is not null and status in ('new', 'developing');

create table public.articles (
  id bigint generated always as identity primary key,
  url text not null unique,
  outlet text not null,
  title text not null,
  description text,
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  language text not null default 'en',
  outlet_country public.country_code,
  story_country public.country_code,
  gkg_record_id text,
  gdelt_tone real,
  gdelt_positive real,
  gdelt_negative real,
  gdelt_polarity real,
  -- Only the themes the filter and model use, not GDELT's full theme list.
  themes text[] not null default '{}',
  places text[] not null default '{}',
  organizations text[] not null default '{}',
  good_news_score real check (good_news_score between 0 and 1),
  is_good_news boolean,
  model_version text references public.model_versions (version) on delete set null,
  story_id bigint references public.stories (id) on delete set null
);

create index articles_story on public.articles (story_id) where story_id is not null;
create index articles_fetched on public.articles (fetched_at);

-- Embeddings live in their own tables: only the pipeline reads them, they are
-- the largest columns, and old article embeddings can be dropped once a story
-- goes inactive without touching the article rows. halfvec halves the storage
-- of a 384-dimension embedding with no practical loss for cosine similarity.
create table public.article_embeddings (
  article_id bigint primary key references public.articles (id) on delete cascade,
  embedding extensions.halfvec(384) not null
);

create table public.story_centroids (
  story_id bigint primary key references public.stories (id) on delete cascade,
  centroid extensions.halfvec(384) not null,
  updated_at timestamptz not null default now()
);

create index story_centroids_hnsw on public.story_centroids
  using hnsw (centroid extensions.halfvec_cosine_ops);

create table public.story_updates (
  id bigint generated always as identity primary key,
  story_id bigint not null references public.stories (id) on delete cascade,
  article_ids bigint[] not null default '{}',
  update_text text not null check (length(update_text) between 1 and 300),
  created_at timestamptz not null default now(),
  notified boolean not null default false
);

create index story_updates_story on public.story_updates (story_id, created_at desc);
create index story_updates_unnotified on public.story_updates (created_at) where not notified;

create table public.milestones (
  id bigint generated always as identity primary key,
  story_id bigint not null references public.stories (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  position smallint not null check (position between 1 and 5),
  done_at timestamptz,
  unique (story_id, position)
);

-- ---------------------------------------------------------------------------
-- Predictions
-- ---------------------------------------------------------------------------

create table public.questions (
  id bigint generated always as identity primary key,
  story_id bigint not null unique references public.stories (id) on delete cascade,
  text text not null check (length(text) between 1 and 200),
  yes_rule text not null,
  no_rule text not null,
  deciding_source text not null,
  lock_at timestamptz not null,
  deadline timestamptz not null,
  outcome public.question_outcome,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint lock_before_deadline check (lock_at <= deadline),
  constraint outcome_has_time check ((outcome is null) = (resolved_at is null))
);

create table public.prediction_answers (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id bigint not null references public.questions (id) on delete cascade,
  choice public.prediction_choice not null,
  -- The five-step confidence scale: 55, 65, 75, 85 or 95% sure.
  probability numeric(3, 2) not null check (probability in (0.55, 0.65, 0.75, 0.85, 0.95)),
  answered_at timestamptz not null default now(),
  brier_score real check (brier_score between 0 and 1),
  primary key (user_id, question_id)
);

create index prediction_answers_question on public.prediction_answers (question_id);

-- Brier score for one answer: squared gap between the probability given to
-- "yes" and the outcome (1 for yes, 0 for no). Void questions are not scored.
create function public.prediction_brier(
  p_choice public.prediction_choice,
  p_probability numeric,
  p_outcome public.question_outcome
) returns real
language sql
immutable
set search_path = ''
as $$
  select case
    when p_outcome is null or p_outcome = 'void' then null
    else power(
      (case when p_choice = 'yes' then p_probability else 1 - p_probability end)
      - (case when p_outcome = 'yes' then 1 else 0 end),
      2
    )::real
  end
$$;

-- ---------------------------------------------------------------------------
-- Souvenirs, house and passport
-- ---------------------------------------------------------------------------

create table public.souvenirs (
  id bigint generated always as identity primary key,
  story_id bigint not null unique references public.stories (id) on delete cascade,
  type public.souvenir_type not null,
  parts jsonb not null default '{}' check (jsonb_typeof(parts) = 'object'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.house_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  souvenir_id bigint not null references public.souvenirs (id) on delete cascade,
  spot text check (length(spot) <= 40),
  received_at timestamptz not null default now(),
  primary key (user_id, souvenir_id)
);

-- Two souvenirs can't share a spot in the same house.
create unique index house_items_one_per_spot on public.house_items (user_id, spot) where spot is not null;

create table public.passport_stamps (
  user_id uuid not null references auth.users (id) on delete cascade,
  country public.country_code not null,
  first_story_id bigint references public.stories (id) on delete set null,
  stamped_at timestamptz not null default now(),
  primary key (user_id, country)
);

-- ---------------------------------------------------------------------------
-- Support links
-- ---------------------------------------------------------------------------

create table public.support_links (
  id bigint generated always as identity primary key,
  story_id bigint not null references public.stories (id) on delete cascade,
  organization text not null check (length(organization) between 1 and 120),
  url text not null check (url ~ '^https://'),
  status public.support_link_status not null default 'pending',
  checked_at timestamptz,
  created_at timestamptz not null default now()
);

create index support_links_story on public.support_links (story_id) where status = 'approved';

-- ---------------------------------------------------------------------------
-- Users: profiles, follows, push subscriptions, events
-- ---------------------------------------------------------------------------

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (length(display_name) <= 50),
  interest_categories public.story_category[] not null default '{}',
  interest_regions public.world_region[] not null default '{}',
  time_zone text not null default 'UTC' check (length(time_zone) <= 64),
  notifications_enabled boolean not null default true,
  quiet_start time not null default '22:00',
  quiet_end time not null default '08:00',
  max_per_day smallint not null default 3 check (max_per_day between 1 and 10),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.follows (
  user_id uuid not null references auth.users (id) on delete cascade,
  story_id bigint not null references public.stories (id) on delete cascade,
  followed_at timestamptz not null default now(),
  muted boolean not null default false,
  last_seen_update_at timestamptz,
  primary key (user_id, story_id)
);

create index follows_story on public.follows (story_id);

create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  keys jsonb not null check (keys ? 'p256dh' and keys ? 'auth'),
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);

create index push_subscriptions_user on public.push_subscriptions (user_id);

-- Anonymous visitors are real (anonymous) auth users, so user_id covers them.
-- It is null only for events the pipeline records itself.
create table public.events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  type public.event_type not null,
  story_id bigint references public.stories (id) on delete set null,
  properties jsonb not null default '{}' check (jsonb_typeof(properties) = 'object'),
  created_at timestamptz not null default now()
);

create index events_type_time on public.events (type, created_at);
create index events_user_time on public.events (user_id, created_at) where user_id is not null;

-- ---------------------------------------------------------------------------
-- Pipeline and admin data
-- ---------------------------------------------------------------------------

create table public.labels (
  id bigint generated always as identity primary key,
  article_id bigint references public.articles (id) on delete set null,
  url text,
  title text not null,
  description text,
  label public.label_value not null,
  reason text,
  source public.label_source not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint label_has_target check (article_id is not null or url is not null)
);

create table public.pipeline_runs (
  id bigint generated always as identity primary key,
  job text not null default 'run',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status public.run_status not null default 'running',
  articles_fetched integer not null default 0,
  candidates integer not null default 0,
  good_news integer not null default 0,
  new_stories integer not null default 0,
  updates integer not null default 0,
  notifications_sent integer not null default 0,
  errors jsonb not null default '[]' check (jsonb_typeof(errors) = 'array')
);

create index pipeline_runs_started on public.pipeline_runs (job, started_at desc);

-- Small key-value store for pipeline progress, for example the last GDELT
-- file processed, so late or overlapping runs never skip or repeat a file.
create table public.pipeline_state (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table public.feature_switches (
  name text primary key,
  enabled boolean not null default false,
  monthly_cap_usd numeric(8, 2) not null default 0 check (monthly_cap_usd >= 0),
  spent_this_month_usd numeric(10, 4) not null default 0 check (spent_this_month_usd >= 0)
);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Every new auth user (anonymous ones included) gets a profile.
create function public.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep stories.follower_count in step with follows.
create function public.update_follower_count() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.stories set follower_count = follower_count + 1 where id = new.story_id;
  elsif tg_op = 'DELETE' then
    update public.stories set follower_count = greatest(follower_count - 1, 0) where id = old.story_id;
  end if;
  return null;
end;
$$;

create trigger follows_count
  after insert or delete on public.follows
  for each row execute function public.update_follower_count();

-- Keep stories.article_count in step with articles.story_id.
create function public.update_article_count() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.story_id is not null then
    update public.stories set article_count = greatest(article_count - 1, 0) where id = old.story_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.story_id is not null then
    update public.stories set article_count = article_count + 1 where id = new.story_id;
  end if;
  return null;
end;
$$;

create trigger articles_count_insert_delete
  after insert or delete on public.articles
  for each row execute function public.update_article_count();

create trigger articles_count_update
  after update of story_id on public.articles
  for each row when (old.story_id is distinct from new.story_id)
  execute function public.update_article_count();
