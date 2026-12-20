# Story tracking: report

How stories form, when a new article counts as an update, and when a story looks finished.
Labels in `data/labels/followups.csv` (story follow-ups) and `data/labels/stages.csv`
(article stages), labeled on 2026-12-18. Settings in `pipeline/models/grouping.json` and
`pipeline/models/tracking.json`.

## Summary

| Question | Answer |
|---|---|
| Were stories grouped correctly? | Not well enough with the first rule. Over five weeks of past news, only **51%** of articles that joined an existing story belonged to it. Broad stories drifted: one "Thanksgiving meals" story took in 59 different meal drives. |
| What fixed it? | Matching each story through its **first article** instead of a moving average, plus a lower bar when a specific place or organization is shared. On the later weeks (not used to choose the rule) **89%** of joins are right, and the largest story has 9 articles instead of 59. |
| What did that cost? | It keeps 73% of the right joins the first rule made. Some follow-ups now start their own story, which shows up as a near-duplicate story instead of a wrong update. |
| How good is update detection? | On its own, weak: of 22 updates the best rule would post on the labeled sample, **11 are real** (50%, interval 34–67%). With a reviewer deciding on looser proposals, a blind test made **no wrong approvals in 9** with headlines only, and 10 right of 13 when it may read the article (section 7). Samples are small. |
| What separates real updates? | Time. Copies and rewrites arrive within hours (median 2.5 hours after the previous article); real developments arrive days later (median 4.4 days). The progress-words model did not help. |
| Resolution suggestions? | 46% of new stories already report a finished outcome in their first article ("library opens"). They are marked as such and get no resolution suggestion. For the rest, suggestions are rare and need the admin. |
| Country coverage | A learned outlet-to-country map fills the country for about half of the articles GDELT gives no location; 93% of good articles now have a country. |

The rule alone falls short of the plan's target that 80% of notifications are truly
meaningful, so it now only proposes updates and a scheduled reviewer decides (section 7).

## 1. Data

**Five weeks of stories.** The hourly sample of GDELT files from Phase 1 (one 15-minute file per
hour, 2026-11-12 to 2026-12-16) was run through the pipeline offline
(`pipeline/jobs/build_story_history.py`): stage 1 rule, a headline prescreen to keep the top
1,500 candidates per week (preview descriptions are slow to fetch), preview descriptions, the
good-news model, and grouping in publication order. Articles scoring at least 0.5 were kept,
which is looser than the live threshold of 0.79 so there is more to learn from: 2,765 articles
in 2,437 stories, 159 of them with more than one article, and 327 follow-up articles.

**Follow-up labels.** Every one of the 327 follow-ups was labeled against its story's first
article:

| Label | Meaning | Count |
|---|---|---|
| x | a different story, wrongly joined | 161 |
| n | same story, nothing new (a copy, a rewrite, the same news a day later) | 146 |
| u | same story, a meaningful new development | 15 |
| r | same story, a development that finishes it | 5 |

The same convention as the pair labels applies: one gift or programme is one story even when
articles report local shares, so a food bank's share of a national donation is `n`, not a new
story.

**Stage labels.** All 646 good-news labeled articles from Phase 1 got a stage: `start`
(announced, funded, planned: 133), `progress` (a step partway: 46) or `done` (a finished
outcome: 467).

## 2. Story grouping

The first rule compared each new article with a story's centroid, the average of its articles'
embeddings, at cosine 0.80 (tuned on article pairs in Phase 1). Pairs did not show the problem
because it only appears as stories grow: every similar article pulls the average towards the
general topic, which then attracts the next similar article. Thanksgiving meal drives, rural
health grants and school grants each became one large story.

Rules were compared on follow-ups from before 2026-12-01 and the chosen one was checked on
follow-ups from 2026-12-01 on. The choice: the most right joins kept at **≥ 88% join precision**
on the earlier weeks.

| Rule | Earlier weeks: precision | kept | Later weeks: precision | kept | real updates kept (later) |
|---|---|---|---|---|---|
| First rule: centroid ≥ 0.80 | 0.47 | 70/70 | 0.54 | 96/96 | 14/14 |
| First article ≥ 0.85 | 0.91 | 50/70 | 0.91 | 63/96 | 5/14 |
| First article ≥ 0.88 | 0.96 | 44/70 | 0.98 | 42/96 | 3/14 |
| **First article ≥ 0.85, or ≥ 0.82 with a shared specific place or organization (chosen)** | **0.90** | **60/70** | **0.89** | **70/96** | **7/14** |

"Kept" counts the right joins of the first rule that the new rule still makes, so it is recall
relative to the first rule. On the Phase 1 article pairs, the chosen rule has precision 1.00 and
recall 0.51 (0.83 for the first rule). That pair check is approximate because those pairs were
labeled before states stopped counting as shared places.

Two details matter:
- **States and provinces don't count as a shared place.** GDELT lists "Minnesota" or "Indiana"
  as places, and they were the most common shared "place" behind wrong joins.
- **Real updates sit lower.** An article that reports something new reads less like the first
  article, so every stricter rule drops real updates first. The shared-entity path is what keeps
  7 of 14.

In the live pipeline the stored story vector is now the first article's embedding and is no
longer updated. The story headline is still chosen against the average of all its articles.

**Branches of nationwide charities (2026-12-20).** The live check of the first two days found
four stories that merged different towns' Salvation Army drives: Angel Trees in Augusta and
Ocala, kettle drives in Regina and Racine. "Salvation Army" or "Angel Tree" counted as a shared
specific organization, which let articles join at the lower 0.82 bar, and it also let a
Canadian story pass the different-country check. Now:
- nationwide charities, programmes and chains named without a branch (Salvation Army, Angel
  Tree, Toys for Tots, United Way, food bank, Walmart and others) are not specific names;
- a named branch ("Salvation Army of Racine", "Regina Salvation Army"), from GDELT's
  organizations or from the headline, still is;
- for yearly drives that each town runs on its own (Salvation Army, Angel Tree, kettle drives,
  Toys for Tots, Shop with a Cop), two sides whose branches or places share no word never join,
  however alike they read. Food banks are left out of this on purpose: one national gift shared
  out to many food banks stays one story.

Replayed on all 328 live articles with their stored vectors (the old rule reproduces 270 of the
271 live groups), the new rule splits 5 mixed groups and makes no other change: the four above,
and a Buffalo toy shop and a San Diego workshop that had joined Pottstown's toy giveaway. Every
split is right on reading, and MacKenzie Scott's food bank gift stays one story. Two mixes
remain because one side names no town (a Manatee County handout with a Palm Beach Angel Tree
story, Morgantown with Pottstown); the reviewer now checks recent joins for those (section 7).
On the labeled follow-ups nothing changes: 146 joins at 0.89 precision before and after.

## 3. Update and resolution signals

**Progress and resolution classifiers** (`pipeline/models/train_stages.py`): logistic
regressions on the good-news embedding the pipeline already computes, so each costs one dot
product. Out of fold on the 646 stage labels:

| Model | Target | Base rate | AUC | Keyword baseline AUC |
|---|---|---|---|---|
| progress | progress or done, vs start | 0.79 | 0.84 | 0.82 |
| resolution | done, vs start or progress | 0.72 | 0.82 | 0.78 |

The keyword lists were written after reading these labels, so the baselines are, if anything,
flattered.

**On follow-ups these classifiers did not find updates.** They describe the language of a
single article, and good news is written in progress language whether or not it is new. The
signals were compared on the 166 right follow-ups (20 real updates):

| Signal | AUC for "real update" | Median: not an update | Median: update |
|---|---|---|---|
| Hours since the story's previous article | **0.87** | 2.5 | 106 |
| Novelty (1 − highest similarity to earlier articles) | 0.74 | 0.09 | 0.15 |
| Change in resolution score vs earlier articles | 0.53 | | |
| Change in progress score vs earlier articles | 0.51 | | |

## 4. The meaningful update rule

PLAN section 11 starts from: joins a story, novelty above a threshold, and either the progress
model is confident or several outlets report the same development. Given section 3, the rule now
also takes the time since the story's previous article, and the progress threshold became a
setting tuned with the rest (`pipeline/models/tracking.py`):

An article is a meaningful update when it joins an existing story, its novelty is at least
`novelty_min`, and either
- it arrives at least `min_gap_hours` after the story's previous article and its progress score
  is at least `progress_min`, or
- at least `corroborating_outlets` outlets report the same development (similarity ≥ 0.85 to an
  earlier novel report) within 48 hours.

One development gets one update: a later report similar to an update posted in the last 48 hours
is attached to it as another source.

The settings were chosen by F1 over a grid of 180 combinations, replaying each story's right
articles in time order through the same function the live pipeline uses. (This was the rule
for posting updates directly. Now that a reviewer decides, the live rule is looser and set for
recall: 12 hours and novelty 0.05, section 7.)

| Setting | Value |
|---|---|
| novelty_min | 0.15 |
| min_gap_hours | 24 |
| progress_min | 0 (the progress score is not used) |
| corroborating_outlets | off (every setting of it added more wrong updates than right ones) |

| Result (in-sample) | Value | 90% interval |
|---|---|---|
| Updates posted | 22 | |
| Real updates among them | 11 (precision 0.50) | 0.34–0.67 |
| Real updates found | 11 of 20 (recall 0.55) | 0.37–0.72 |

The posted non-updates are mostly local shares of one gift reported days apart, and re-reports
of the same news a few days later ("Lambton College receives historic endowment", four days
after the first report). Telling them apart needs reading what is new in the text, not only
how different or how late it is.

**Resolution suggestions.** A story whose first article already scores ≥ 0.8 on resolution is
marked `first_report_finished` (46% of new stories) and gets no suggestion. For the others, a
meaningful update scoring ≥ 0.8 suggests resolution to the admin. On the sample this made 2
suggestions, 1 of them right, and found 1 of the 5 finishing updates. Resolution stays an admin
decision, as planned.

## 5. Statuses and upkeep

- `new` → `developing` when the first update is approved. `quiet` → `developing` the same way.
- `quiet` after 60 days with no meaningful update (daily job). Quiet stories can still be
  matched by new articles for 90 days after their last article.
- `last_update_at` now means the last approved update; `last_article_at` is the last article
  of any kind and drives the matching window.
- Daily cleanup deletes storyless articles after 3 days, the embeddings and story vectors of
  finished stories and of stories with no article for 120 days, and pipeline run rows after 90
  days. The live pipeline only stores good-news articles, so most of the stream never reaches
  the database.

## 6. Countries

About a quarter of GDELT records have no location, and most outlets use `.com`.
`pipeline/jobs/build_outlet_countries.py` learns each outlet's home country from where its
located articles happen: an outlet with at least 8 located articles, 70% or more of them in one
country, gets that country. Checked on a time split (learned on the first four weeks of the
hourly sample, tested on the last week):

| | Value |
|---|---|
| Outlets in the map | 3,227 (3,471 when learned on all five weeks) |
| Located articles whose outlet is in the map | 58% |
| …where the outlet's country matches GDELT's | 83% |
| Articles with no location that the map fills | 55% |

A threshold of 60% filled more (69%) but agreed less (80%); 80% agreed more (87%) but filled
only 30%.

**Choosing a story's country.** The most mentioned country used to win, so one stray mention was
enough: a turkey trot was filed under Turkey, and the library of Damascus, Maryland under Syria.
Now another country replaces the outlet's home country only with better evidence: the headline
names it, the summary names it and it is mentioned at least twice, or it is mentioned clearly and
the text points to it. 100 outlets that mostly report on other countries, such as news agencies,
have no home country and keep using the most mentioned one.

The old and new rules were compared on past articles whose country was decided from the headline,
summary and outlet before looking at either rule's answer (`data/labels/countries.csv`). The rule
was adjusted after rounds 1 and 2 and then scored once on round 3, so round 3 is the fair test.
These are articles where the old rule disagreed with the outlet's home country, the hard cases:
about 4% of all articles.

| Round 3, 111 articles | Old rule | New rule |
|---|---|---|
| Right country | 54 (49%) | 92 (83%) |
| ...stories from the outlet's own country (67) | 15 | 57 |
| ...stories from abroad (44) | 39 | 35 |

The cost is a few stories from abroad that are now filed under the outlet's country. On 119
ordinary articles picked at random in round 1, the old rule was right for 109 and the new one for
111; most of the rest have no known country.

## 7. Review step

The plan's target is that at least 80% of notifications are truly meaningful. The free signals
reach about 50% on this sample, so the update rule only proposes updates:

- Each proposal waits in a review queue (`story_updates.review_status = 'pending'`).
- A scheduled reviewer works through the queue (`python -m pipeline.jobs.review_queue list`),
  compares each proposal's articles with the story's earlier headlines, and approves or rejects
  it with a one-line note. The admin can do the same by hand.
- Only approved updates are public, move the story to `developing` and update
  `last_update_at`, and can be pushed. Rejected proposals leave their articles in the story's
  sources list.
- Proposals nobody reviews within 24 hours expire (daily job), so old news is never pushed.


**Free local reviewers, tested.** Two models that run on a laptop CPU were tried as the
reviewer on the 166 right follow-ups (20 real updates). Each saw the story's earlier headlines
and the new article. Each had one prompt or setup, written from the labeling definition and not
tuned on these labels.

| Reviewer | AUC alone | Best precision with the time rule | Recall there |
|---|---|---|---|
| Time and novelty rule only (section 4) | 0.87 (time) | 0.50 | 0.55 |
| NLI cross-encoder (`cross-encoder/nli-deberta-v3-small`): is the new headline implied by the earlier ones? | 0.82 | 0.43 | 0.75 |
| Small LLM (Qwen3-4B, 4-bit, llama.cpp): "is this a new development?" | 0.89 | 0.55 (approving the rule's proposals) | 0.55 |

Neither comes near 80%. The NLI model never marked a real update as a repeat (lowest score
0.95), so it reliably spots copies, but it can't tell that a re-report or a local share adds
nothing, because those headlines are not literally implied by earlier ones. The small LLM ranks
best but answers "yes" with near certainty to most re-reports, and takes about 10 seconds per
check on 4 CPU threads. Neither is adopted.

**The reviewer.** A scheduled agent session works through the queue every 6 hours, following
[the review guide](update-review-guide.md). It decides from the headline and preview, opens the
article only when they don't settle it, and records each decision with a one-line reason.
It holds a reviewer token, not the secret key, so it can list and decide updates and nothing
else (`supabase/migrations/20261218000500_reviewer_token.sql`).

It was tested blind: each reviewer got only the guide and the 166 right follow-ups in random
order, with no labels. Four set-ups:

| Reviewer | Approved | Right (original labels) | Precision, 95% interval | Recall | Right (re-checked labels) | Recall |
|---|---|---|---|---|---|---|
| Opus 5.5, headlines and previews only | 9 | 9 | 1.00 (0.66–1.00) | 9/20 | 9 of 9 | 9/11 |
| Opus 5.5, may open the article | 13 | 10 | 0.77 (0.46–0.95) | 10/20 | 8 of 12, 1 unclear | 8/11 |
| Sonnet 5.5, headlines and previews only | 5 | 4 | 0.80 (0.28–0.99) | 4/20 | 4 of 5 | 4/11 |
| Sonnet 5.5, may open the article | 6 | 4 | 0.67 (0.22–0.96) | 4/20 | 3 of 6 | 3/11 |

**Label re-check.** The reviewers disagreed with several of my `u` labels, so I re-judged 40
cases blind to the old label and to the reviewer's decision: all 20 labeled updates and 20
random `n` follow-ups with a gap of 12 hours or more
(`data/labels/followups_recheck.csv`). Of the 20 updates, 11 held, 7 were not new developments
(mostly other states' shares of the same federal programme, which the labeling convention
counts as one story, plus a re-reported handover and a running total), and 2 are unclear from
headlines. None of the 20 `n` cases changed. Disagreements between a reviewer and a label are
where label mistakes show up, so this re-check favours the reviewers somewhat; the original
labels are reported alongside.

**What the tests show:**

- Opus with headlines only made no wrong approvals and found 9 of the 11 re-checked updates.
- Sonnet did worse on every measure. It gave 160 of 166 rejections the same note, a sign it
  skimmed a long list; live batches are a handful of updates, but the measured gap was large
  enough to choose Opus.
- Letting Opus open articles added approvals. Of its 4 disagreements with the re-checked
  labels, 3 came after reading the article: a renovation that had finished, a gift
  distribution that had taken place, and a second donor's grant. The labels were made from
  headlines, so they cannot settle those cases. One was a running total that grew, which the
  re-check counts as nothing new.
- Repeat runs differ on close calls: the two Opus runs agreed on 8 approvals.

**Chosen:** Opus 5.5, opening the article when the headline and preview don't settle it. Its
precision against these labels is below 80%, but most of the gap is cases the labels can't
judge. Until notifications exist (Phase 3), approved updates only appear on story pages, so the
first live week is a measurement period: a sample of live decisions will be checked against the
full articles, which gives article-level labels instead of headline-level ones.

**Proposal rule.** With a reviewer deciding, the rule no longer needs to be precise, and the
section 4 rule held back about half the real updates before review (5 of the 11 re-checked
updates kept). The rule now proposes any follow-up that comes 12 hours or more after the
story's previous article and is not a near copy (novelty ≥ 0.05). On the labeled follow-ups it
proposes 61, keeps 18 of the 20 originally labeled updates and 10 of the 11 re-checked ones,
and queues about 37% of right follow-ups. The best-F1 rule is kept in `tracking.json` for
reference.

### Grouping by the reviewer

The anchored grouping (section 2) keeps about 89% of joins right but leaves many real follow-ups
out of their story: on the labeled sample it put only 12 of the 20 labeled updates in their
story. The failures are reading problems, not similarity problems: two states' shares of one
federal programme look alike to an embedding but are one story by our convention, while a
planned shelter and "Giving Grace opens Love First Campus" look different and are the same.

**Blind test.** 200 cases from the five weeks, shuffled, no labels: all 20 labeled updates, 60
of the 146 `n` follow-ups, 80 of the 161 wrongly joined (`x`) follow-ups, and 40 articles that
started their own story but had a close earlier story (cosine ≥ 0.72). For each, the three
nearest earlier stories by embedding were shown (first headline and the latest four); the
labeled story was among them in 156 of 160 follow-ups. An Opus 5.5 reviewer with a one-page
grouping guide (one programme or gift is one story, including local and state shares; when
unsure, none) picked a story or none.

| | Current anchored rule | Reviewer |
|---|---|---|
| Right follow-ups joined to their story (of 80) | 61 | 76 |
| Labeled updates in their story (of 20) | 12 | 18 |
| Re-checked updates in their story (of 11) | 7 | 10 |
| Wrong joins (of 80 `x` follow-ups) | 8 | 11 |
| Join precision, weighted back to all follow-ups | 0.89 | 0.88 |
| Story starters joined to an earlier story (of 40) | – | 5 |

Precision is the same and the reviewer recovers most of what the anchored rule misses. Reading
the disputed cases:

- Of the 11 joins labeled wrong, 6 are a state's or organisation's share of one federal
  programme or gift (the rural health fund, a foundation grant round). The `x` labels were made
  against each story's first article, before the one-programme convention was applied to
  follow-ups, so these follow the convention. 3 more matched another article in a candidate
  story whose first article was unrelated, a sign of the old grouping's mixed stories rather
  than a reviewer error. About 2 to 4 look wrong (a food bank's own event joined to a regional
  turkey drive, a Rotary food basket joined to a Rotary cash donation).
- All 5 starters it joined are right on reading: the same Voyager milestone, the same grant,
  the same fundraiser with a higher total, a gift to the campaign just launched, and the same
  giving-machine campaign in another city. The old rule had split them.
- Of 3 joins to a different candidate story, all are the same event in a duplicate story or a
  local share of the same gift.

**Caveats.** The candidate stories here come from the first rule, which mixed stories; live
stories come from the anchored rule and are cleaner. Updates are few (20, 11 re-checked). Big
programmes become big stories under the convention, and their state shares become follow-ups
that the update review rejects as nothing new.

**Chosen.** The reviewer also checks grouping. Each run it looks at stories started in the last
day that have only one article, compares each with its nearest earlier stories, and moves the
article into the right story when it is clearly the same effort (`review_queue groups` and
`move`). A moved article that comes 12 hours or more after the story's previous article becomes
a proposed update, which the same run then reviews.

**Joins too (2026-12-20).** The reviewer first saw only one-article stories, so an article the
pipeline joined wrongly stayed in its story. It now also checks articles that joined an existing
story in the last 36 hours (`review_queue joins`), confirms them (`fine`) or splits a wrong one
into a story of its own (`split`), which is logged with the moves.

## 8. Reproducing

```bash
python -m pipeline.jobs.build_outlet_countries --pool data/raw/pool.parquet
python -m pipeline.jobs.build_story_history       # five weeks of stories (data/raw/, git-ignored)
python -m pipeline.models.train_stages            # artifacts/progress.json, resolution.json
python -m pipeline.models.tune_tracking           # grouping.json, tracking.json
python -m pipeline.jobs.review_queue list         # proposed updates waiting for review
python -m pipeline.jobs.reviewer_token create     # reviewer token, written to .env
```
