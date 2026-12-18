# Labeling guide: what counts as good news

Each article is labeled from its headline and preview description only, the same text the
model sees. Labels go in `data/labels/articles.csv`.

## The rule

An article is **good news** if it reports **concrete progress**: something actually got
better, or a clear, real step toward it happened.

### Good news (`good`)
- Rescues and recoveries: people or animals saved, found, healed, reunited, adopted.
- Medical or scientific advances with real results: a trial that worked, a treatment approved,
  a discovery made, a mission that reached its goal.
- Projects funded, built or opened: a clinic, school, bridge, water system, park, shelter.
- Nature recovering: a species returning, a habitat restored, land or sea protected.
- Communities solving a problem: volunteers, donations delivered, a town fixing something.
- Rights won and peace steps with concrete outcomes: a law passed that protects people, a
  ceasefire signed, prisoners released, a court ruling that ends a harm.
- People helped in measurable ways: meals served, homes built, debts cleared, jobs created
  by a real project.

### Not good news (`not_good`)
- Opinion, analysis, columns, previews, explainers, listicles and quizzes.
- Celebrity, entertainment, TV, music and gossip, even when the tone is warm.
- Ads, sponsored posts, deals, product reviews and shopping guides.
- Viral clips and feel-good human-interest pieces with no real-world outcome.
- Business and markets: earnings, stock moves, deals, hires, company awards, ordinary
  product launches.
- Plans and promises with nothing done yet: "plans to", "will", "proposes", "calls for".
  (A concrete first step such as approved funding or a signed contract can count.)
- Politics as contest: elections, campaigns, polls, appointments, party fights.
- Sports results, trophies and transfers. (Open decision: sports stay out of version 1.)
- Anything mixed where the main event is harm: a rescue after a disaster that killed many
  is labeled by what the headline leads with.
- Weather forecasts, routine announcements, event listings and obituaries.

### Unsure (`unsure`)
- Too little text to tell, a headline that is ambiguous, or a real split between progress and
  harm. Unsure articles are left out of training and reviewed separately.

## Reasons

Every label has a short reason so mistakes can be studied later. Use one of these:

| Label | Reasons |
|---|---|
| good | rescue, recovery, health_advance, science_advance, built_opened, funded, nature_recovery, community_help, rights_peace, people_helped |
| not_good | harm, opinion, celebrity_entertainment, ad_promo, business_markets, plans_only, politics, sports, routine, feel_good_no_outcome, other |
| unsure | ambiguous, too_little_text, mixed |

## Spot check

The owner reviews a random sample of labels (`data/labels/spot_check.csv`). If more than one
in ten disagree with the owner's view, the guide is revised and the labels are revisited.
