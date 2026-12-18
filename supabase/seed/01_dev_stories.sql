-- Local development only: a few made-up stories so screens have something to
-- show before the pipeline runs. Not loaded in production.
insert into public.stories (title, description, category, country, region, status, first_seen_at, last_update_at)
values
  ('Sample: river otters return to a restored wetland',
   'Sample story for local development.',
   'animals_wildlife', 'GB', 'europe', 'developing', now() - interval '10 days', now() - interval '1 day'),
  ('Sample: village clinic finishes construction',
   'Sample story for local development.',
   'health_medicine', 'KE', 'africa', 'new', now() - interval '2 days', now() - interval '2 days'),
  ('Sample: solar microgrid powers an island school',
   'Sample story for local development.',
   'environment_climate', 'PH', 'asia', 'developing', now() - interval '20 days', now() - interval '3 days');
