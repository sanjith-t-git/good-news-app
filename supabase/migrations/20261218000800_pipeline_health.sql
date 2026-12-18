-- ---------------------------------------------------------------------------
-- Pipeline health check
-- ---------------------------------------------------------------------------
-- An outside monitor calls this once an hour and emails the admin when the call fails:
--
--   GET /rest/v1/rpc/pipeline_health     (with the publishable key in the apikey header)
--
-- It answers 200 while the pipeline is processing files and 503 once no file has been processed
-- for 2 hours, whatever the cause: the trigger, an expired token, failing runs or a GDELT
-- outage. If the database is down the call fails too. It is open to visitors because it shows
-- only when the last file was processed.

create function public.pipeline_health()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_last timestamptz;
begin
  select s.updated_at into v_last from public.pipeline_state s where s.key = 'last_gdelt_file';
  if v_last is null or v_last < now() - interval '2 hours' then
    -- PostgREST turns the code PT503 into HTTP status 503.
    raise exception using
      errcode = 'PT503',
      message = 'the pipeline is quiet',
      detail = 'last file processed: ' || coalesce(v_last::text, 'never');
  end if;
  return jsonb_build_object('status', 'ok', 'last_file_processed_at', v_last);
end;
$$;

revoke execute on function public.pipeline_health() from public, authenticated;
grant execute on function public.pipeline_health() to anon, service_role;
