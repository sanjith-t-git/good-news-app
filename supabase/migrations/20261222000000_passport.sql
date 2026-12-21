-- The passport: saves the stamps a reader earned on a device to their account.
--
-- A stamp is earned on the device, once a story page has stayed open for a few seconds, so that it
-- also works without an account. This takes over from record_story_read(), which could only stamp one
-- story at the moment it was read, needed an account and was never called by the app.

drop function public.record_story_read(bigint);

-- p_times says when each story in p_ids was read. The country always comes from the story, never from
-- the caller, and a time can't be before the story was here or in the future. The earliest read of a
-- country is the one that counts, so devices can report in any order, and more than once.
create function public.merge_stamps(p_ids bigint[], p_times timestamptz[]) returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if cardinality(p_ids) > 300 then
    raise exception 'too many stamps' using errcode = '54000';
  end if;
  if cardinality(p_ids) is distinct from cardinality(p_times) then
    raise exception 'every story needs a time' using errcode = '22023';
  end if;
  insert into public.passport_stamps as p (user_id, country, first_story_id, stamped_at)
  select distinct on (r.country) v_user, r.country, r.id, r.read_at
  from (
    select s.id, s.country, least(greatest(w.at, s.first_seen_at), now()) as read_at
    from unnest(p_ids, p_times) as w (id, at)
    join public.stories s on s.id = w.id and s.status <> 'closed'
    where s.country is not null
  ) r
  order by r.country, r.read_at, r.id
  on conflict (user_id, country) do update
    set first_story_id = excluded.first_story_id, stamped_at = excluded.stamped_at
    where excluded.stamped_at < p.stamped_at;
end;
$$;

revoke execute on function public.merge_stamps(bigint[], timestamptz[]) from public, anon;
grant execute on function public.merge_stamps(bigint[], timestamptz[]) to authenticated;
