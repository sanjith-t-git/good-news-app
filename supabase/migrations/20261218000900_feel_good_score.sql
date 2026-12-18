-- Smooth feel-good score from 0 to 1, written by model versions that carry a feel-good filter.
-- The website can rank stories by it. Articles stored by earlier versions keep null.
alter table public.articles
  add column feel_good_score real check (feel_good_score between 0 and 1);
