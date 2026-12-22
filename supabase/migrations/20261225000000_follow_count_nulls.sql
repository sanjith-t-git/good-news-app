-- count_follows took a list with an empty place in it as a reason to put a story's count back to zero:
-- comparing with nothing gives nothing, and greatest(nothing, 0) is 0. Empty places are now left out.
create or replace function public.count_follows(p_on bigint[], p_off bigint[]) returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_on bigint[] := array_remove(p_on, null);
  v_off bigint[] := array_remove(p_off, null);
  v_changes integer := cardinality(v_on) + cardinality(v_off);
begin
  if v_changes is null or v_changes > 400 then
    raise exception 'between 0 and 400 stories' using errcode = '54000';
  end if;
  if v_changes = 0 or coalesce(
    (select u.uses from public.use_days u where u.day = public.site_day() and u.what = 'follows'), 0
  ) >= 20000 then
    return;
  end if;
  insert into public.use_days as u (day, what, uses) values (public.site_day(), 'follows', v_changes)
  on conflict (day, what) do update set uses = u.uses + excluded.uses;
  update public.stories s
  set device_follower_count = greatest(
    s.device_follower_count + (s.id = any (v_on))::integer - (s.id = any (v_off))::integer, 0)
  where s.id = any (v_on || v_off) and s.status <> 'closed';
end;
$$;
