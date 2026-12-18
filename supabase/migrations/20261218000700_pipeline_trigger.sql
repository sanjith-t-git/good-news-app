-- ---------------------------------------------------------------------------
-- Pipeline trigger
-- ---------------------------------------------------------------------------
-- GitHub starts few of the pipeline's scheduled runs, so the database starts them: every 15
-- minutes pg_cron calls GitHub's workflow dispatch endpoint through pg_net. New GDELT files
-- appear about 4 minutes after each quarter hour, so the job runs 7 minutes after it.
--
-- The GitHub token is never in this repository. It is a fine-grained token limited to this
-- repository with the Actions (read and write) permission only, saved in Vault as
-- github_dispatch_token. Until it is saved, each run of the job fails with the message below.
--
-- To check it: cron.job_run_details (did the job run) and net._http_response (GitHub's
-- answers for the last 6 hours; 2xx means the run was accepted).

create extension if not exists pg_cron;
create extension if not exists pg_net;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

create function private.trigger_pipeline()
returns bigint
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_token text;
begin
  select s.decrypted_secret into v_token
  from vault.decrypted_secrets s
  where s.name = 'github_dispatch_token';
  if v_token is null then
    raise exception 'the Vault secret github_dispatch_token is missing';
  end if;
  return net.http_post(
    url := 'https://api.github.com/repos/sanjith-t-git/good-news-app/actions/workflows/pipeline.yml/dispatches',
    body := '{"ref": "main"}'::jsonb,
    headers := jsonb_build_object(
      'Accept', 'application/vnd.github+json',
      'Authorization', 'Bearer ' || v_token,
      'Content-Type', 'application/json',
      'User-Agent', 'good-news-app',
      'X-GitHub-Api-Version', '2022-11-28'
    ),
    timeout_milliseconds := 10000
  );
end;
$$;

revoke all on function private.trigger_pipeline() from public, anon, authenticated, service_role;

select cron.schedule(
  'trigger-pipeline', '7,22,37,52 * * * *', 'select private.trigger_pipeline()'
);
