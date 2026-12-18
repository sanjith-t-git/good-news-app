# Labeling guide: what counts as good news

Each article is labeled from its headline and preview description only, the same text the
model sees. Labels go in `data/labels/articles.csv`.

## The rule

An article is **good news** if it reports **concrete progress**: something actually got
better, or a clear, real step toward it happened. Two more kinds count since the owner's spot
check (version 2, 2026-12-18): **calls to help**, and **people honored for brave or kind acts**.

### Good news (`good`)
- Rescues and recoveries: people or animals saved, found, healed, reunited, adopted.
- Medical or scientific advances with real results: a trial that worked, a treatment approved,
  a discovery made, a mission that reached its goal.
- Projects funded, built or opened that improve people's lives or the environment: a clinic,
  school, shelter, park, clean water, clean energy (including large committed investments).
- Nature recovering: a species returning, a habitat restored, land or sea protected.
- Communities solving a problem: volunteers, donations delivered, a town fixing something.
- Rights won and peace steps with concrete outcomes: a law passed that protects people, a
  ceasefire signed, prisoners released, a court ruling that ends a harm.
- People helped in measurable ways: meals served, homes built, debts cleared, jobs created
  by a real project.
- Calls to help: a charity or community asking for donations, toys, food or volunteers for
  people, animals or nature. Readers can act on these.
- People honored for a brave or caring act (a rescue, years of service to others).

### Not good news (`not_good`)
- Opinion, analysis, columns, previews, explainers, listicles and quizzes.
- Celebrity, entertainment, TV, music and gossip, even when the tone is warm.
- Ads, sponsored posts, deals, product reviews and shopping guides.
- Viral clips and feel-good human-interest pieces with no real-world outcome.
- Business and markets: earnings, stock moves, deals, hires, company awards, ordinary
  product launches.
- Ordinary infrastructure and services: a road, boat ramp or expressway opening, a class or
  programme open to the public. These count only when the text shows how people's lives really
  improve (a village reached for the first time, a long hardship ended), not just convenience.
- Plans and promises with nothing done yet: "plans to", "will", "proposes", "calls for".
  (A concrete first step such as approved funding or a signed contract can count, and so can a
  call to help.)
- Business awards, contest winners and career prizes (unlike honors for brave or kind acts).
- Politics as contest: elections, campaigns, polls, appointments, party fights.
- Sports results, trophies and transfers. (Open decision: sports stay out of version 1.)
- Anything mixed where the main event is harm: a rescue after a disaster that killed many
  is labeled by what the headline leads with.
- Weather forecasts, routine announcements, event listings and obituaries.

### Unsure (`unsure`)
- Too little text to tell, a headline that is ambiguous, or a real split between progress and
  harm. Unsure articles are left out of training and reviewed separately.

## Feel-good score

Every `good` article also gets a score for how uplifting it is. The app can use it to put the
warmest stories first; a 1 is still good news.

| Score | Meaning | Examples |
|---|---|---|
| 3 | Moving: a person, animal or community clearly helped, saved or honored | a trapped hawk rescued, free IVF for couples, children with cancer given a Christmas, a man honored for a rescue, funding for a homelessness charity |
| 2 | Warm: real help or progress, less personal | a pantry serving 140 families, staff raising money for charity |
| 1 | Good but dry: progress a reader is glad of, without much feeling | a solar plant, a renewable energy investment |

## Reasons

Every label has a short reason so mistakes can be studied later. Use one of these:

| Label | Reasons |
|---|---|
| good | rescue, recovery, health_advance, science_advance, built_opened, funded, nature_recovery, community_help, call_to_help, honored, rights_peace, people_helped |
| not_good | harm, opinion, celebrity_entertainment, ad_promo, business_markets, plans_only, politics, sports, routine, feel_good_no_outcome, other |
| unsure | ambiguous, too_little_text, mixed |

## Spot check

The owner reviews a random sample of labels (`data/labels/spot_check.csv`). If more than one
in ten disagree with the owner's view, the guide is revised and the labels are revisited.

First check (2026-12-18): the owner answered from headlines alone, and 15 of 80 firm answers
disagreed (19%). Unsure answers and two items whose label had been shown were left out. Version 2
of this guide is the result, and the labels it could change were rechecked the same day
(`data/labels/recheck.csv`). A second check, 50 fresh headlines, is in `data/labels/spot_check_2.csv`.
