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
| How good is update detection? | Weak. Of 22 updates the rule would post on the labeled sample, **11 are real** (50%, interval 34–67%), and it finds 11 of the 20 real updates (55%). These numbers are in-sample and the sample is small. |
| What separates real updates? | Time. Copies and rewrites arrive within hours (median 2.5 hours after the previous article); real developments arrive days later (median 4.4 days). The progress-words model did not help. |
| Resolution suggestions? | 46% of new stories already report a finished outcome in their first article ("library opens"). They are marked as such and get no resolution suggestion. For the rest, suggestions are rare and need the admin. |
| Country coverage | A learned outlet-to-country map fills the country for about half of the articles GDELT gives no location; 93% of good articles now have a country. |

The update numbers fall short of the plan's target that 80% of notifications are truly
meaningful, so the rule now only proposes updates and a review step decides (section 7).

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
articles in time order through the same function the live pipeline uses:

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
only 30%. The map is used only when an article has no location of its own.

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

The reviewer is built and measured against the labeled follow-ups with the notifications in
Phase 3.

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
check on 4 CPU threads. Neither is adopted. The queue stays. Proposals are approved by the admin, with that approval
step automated by a scheduled reviewer session built in Phase 3.

## 8. Reproducing

```bash
python -m pipeline.jobs.build_outlet_countries --pool data/raw/pool.parquet
python -m pipeline.jobs.build_story_history       # five weeks of stories (data/raw/, git-ignored)
python -m pipeline.models.train_stages            # artifacts/progress.json, resolution.json
python -m pipeline.models.tune_tracking           # grouping.json, tracking.json
python -m pipeline.jobs.review_queue list         # proposed updates waiting for review
```
