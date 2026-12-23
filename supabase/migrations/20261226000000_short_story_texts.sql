-- Every story now gets a text on its page, also when the news about it is only a line or two.
-- The old minimum of 150 characters would push the writer to pad those, so it comes down to 80.
create or replace function public.set_context(p_story_id bigint, p_text text)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
begin
  if p_text is not null then
    if length(p_text) not between 80 and 1600 then
      raise exception 'the text must be 80 to 1600 characters, not %', length(p_text)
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
