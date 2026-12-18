-- Optional paid AI features. All off in version 1, with no budget.
insert into public.feature_switches (name, enabled, monthly_cap_usd) values
  ('ai_summaries', false, 0),
  ('ai_souvenirs', false, 0),
  ('ai_helpers', false, 0),
  ('quick_context', false, 0),
  ('translation', false, 0)
on conflict (name) do nothing;
