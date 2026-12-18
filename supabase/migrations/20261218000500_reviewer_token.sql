-- ---------------------------------------------------------------------------
-- Reviewer token
-- ---------------------------------------------------------------------------
-- The scheduled reviewer reads news pages, so it should not hold the secret key, which can
-- change anything in the database. Instead it holds a reviewer token that can do two things
-- only: list the pending updates and approve or reject one. Requests use the publishable key
-- (the anon role), and each function checks the token's SHA-256 hash against this table.
-- The token itself is never stored. Revoking a token takes effect on the next request.

create table public.reviewer_tokens (
  id bigint generated always as identity primary key,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  label text not null check (length(label) <= 60),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

alter table public.reviewer_tokens enable row level security;
revoke all on public.reviewer_tokens from public, anon, authenticated;

create function public.check_reviewer_token(p_token text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_token is null or length(p_token) < 32 or not exists (
    select 1 from public.reviewer_tokens t
    where t.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
      and t.revoked_at is null
  ) then
    raise exception 'invalid reviewer token' using errcode = '42501';
  end if;
end;
$$;

create function public.reviewer_queue(p_token text, p_limit integer default 20)
returns setof jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  return query select to_jsonb(q) from public.update_review_queue(p_limit) q;
end;
$$;

create function public.reviewer_decide(
  p_token text, p_update_id bigint, p_approve boolean, p_note text
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.check_reviewer_token(p_token);
  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'a review note is required' using errcode = '22023';
  end if;
  return public.review_update(p_update_id, p_approve, p_note);
end;
$$;

revoke execute on function public.check_reviewer_token(text) from public, anon, authenticated;
revoke execute on function public.reviewer_queue(text, integer) from public, authenticated;
revoke execute on function public.reviewer_decide(text, bigint, boolean, text)
  from public, authenticated;
grant execute on function public.reviewer_queue(text, integer) to anon, service_role;
grant execute on function public.reviewer_decide(text, bigint, boolean, text) to anon, service_role;
