# Good-news model and story grouping: report

Sections 1 to 9 describe model version `gn-2026-12-18` (`pipeline/models/artifacts/`) with labels
made under version 1 of `docs/labeling-guide.md` on 2026-12-17. Section 10 covers
`gn-2026-12-18-v2`, trained after the owner's spot check changed the definition of good news, and
section 11 the candidate to replace the live model, `gn-2026-12-18-v3`, which adds a feel-good filter. Labels are in `data/labels/articles.csv` and `data/labels/pairs.csv`.

## Summary

| Question | Answer |
|---|---|
| How precise is the feed? | **85.7%** of articles the model shows are good news (126 of 147, 90% interval 80–90%), measured blind on a week the model never saw. Target was about 85%. |
| How does that compare with simple rules? | GDELT tone alone: 4% precise. A keyword list: 9%. |
| How much good news does it find? | About 1 in 6 good articles in the stream (recall about 16%). That still means roughly 250 good articles a day, because the stream is large. |
| Are the scores calibrated? | Roughly: articles scored 0.80–0.85 were 80% good, 0.95–1.00 were 91% good. |
| Does story grouping work? | On article pairs, yes: at cosine 0.80, 95% of merges are correct and 83% of same-story pairs get merged. At the story level it did not hold up: broad stories drifted and only about half of follow-up joins were right. Phase 2 replaced the rule ([story tracking report](story-tracking-report.md)). |
| Main weakness | Low recall and a December skew toward charity and donation news. The feed is accurate but narrow. |

## 1. The problem and why precision comes first

GDELT's English stream carries about 106,000 articles a day. On the labeled data, 1.8% of the
stream is good news by the labeling guide's definition (concrete progress: something got better
or a clear step toward it happened). That is about 1,900 articles a day.

The app shows these articles to readers who come for good news. One wrong article costs more
than one missed article. Showing a crime story or a sales promotion breaks the reason the app
exists. A missed good article is replaced by one of the many others. So the model is tuned for
precision, with recall as the second goal. The open risk of a high-precision model is a narrow
feed (section 6).

## 2. Pipeline and the two-stage design

1. **Stage 1** (cheap rule on GDELT fields, `pipeline/fetch/filters.py`). Blocked themes and
   outlets are removed. Articles are kept when tone ≥ 1, or tone ≥ 0 with a positive theme, and
   negative tone ≤ 6. Tuned on the weighted labels, it passes 28% of the stream and keeps 76% of
   good articles. Among the survivors, 4.9% are good.
2. **Preview descriptions** are fetched for survivors (`og:description` or the meta description,
   with robots.txt respected).
3. **Stage 2 model** scores the embedding of headline plus description.

Stage 1 loses about a quarter of good news. Most of the loss is low-tone articles about good
outcomes in bad settings, such as a rescue after a disaster. Loosening the rule makes stage 1
pass far more of the stream, and it costs more preview fetches than this design can afford on
the free tier. This is the first place to look when recall needs to rise.

## 3. Labeled data and sampling design

Good news is rare (1.8%), so a plain random sample of 1,500 articles would contain only about 27
good ones. The labels come from three rounds plus one evaluation batch:

| Round | How chosen | Labeled | Good | Not good | Unsure |
|---|---|---|---|---|---|
| 1 | Stratified random sample of the stream (by tone band and blocked themes) | 1,499 | 67 | 1,414 | 18 |
| 2 | Random samples from the top 3% and next 7% of a headline-only score, from round 1 labels | 800 | 322 | 467 | 11 |
| 3 | Random samples from six headline keyword frames (opened, rescue, science, health, nature, rights/peace) | 600 | 123 | 472 | 5 |
| Blind eval | Random samples of what each method flags in the test week (section 5) | 274 | 134 | 135 | 5 |

Rounds 2 and 3 oversample likely-good articles, which would bias every estimate if counted as
they are. Each article therefore carries a weight equal to 1 over its chance of being chosen
by any round. This is a multiple-frame estimator: an article that could have been picked by
round 1, by a round 2 band and by two round 3 frames has a chance equal to the sum of those
rates. All out-of-fold metrics and the 1.8% base rate use these weights. Very large weights
are capped at 20 times the median during training, so a handful of articles can't dominate
the fit.

All articles were published between 2026-11-12 and 2026-12-16. Unsure articles (39) are left out
of training and evaluation.

## 4. Model

**Features.** The embedding of headline plus preview description, from `BAAI/bge-base-en-v1.5`
(768 dimensions, MIT licence, run on the CPU through ONNX). The plan also listed GDELT tone and
key themes as features. They were tested and dropped, because they made the model worse
(table below). The embedding already captures what tone captures, and GDELT's theme tags are
noisy. For example, "Salvation Army" is tagged as military.

**Classifier.** Logistic regression with balanced class weights. Its strength C = 3 was chosen
by calibrated out-of-fold log loss. A gradient boosted model (HistGradientBoosting) scored the
same, so the simpler one was kept. It is saved as JSON and scored with numpy alone, so the
live pipeline needs no scikit-learn.

**Calibration.** Weighted Platt scaling, fit out of fold on stage 1 survivors.

**Threshold.** 0.79: the lowest score where out-of-fold weighted precision reaches 0.88 (target
0.85 plus a 0.03 margin for the move to new data) with at least 20 good articles flagged.

### Model choices, out of fold

Weighted average precision on stage 1 survivors, 5-fold, training rounds only:

| Variant | Average precision |
|---|---|
| bge-small embedding + tone and theme features | 0.42 |
| bge-small embedding only | 0.52 |
| bge-base embedding + tone and theme features | 0.51 |
| **bge-base embedding only (chosen)** | **0.60** |
| bge-base embedding, gradient boosting | 0.60 |

Results move by about ±0.03 across fold seeds, so the gap between small and base is real, while
the gap between logistic regression and boosting is not.

### Against the baselines, out of fold (stage 1 survivors, weighted)

| Method | Precision | Recall within stage 1 | Share of survivors flagged |
|---|---|---|---|
| **Model, threshold 0.79** | **0.88** | **0.21** | 0.96% |
| Gradient boosting, threshold 0.80 | 0.89 | 0.20 | 0.88% |
| Tone alone (≥ 4, its best F1) | 0.06 | 0.51 | 34% |
| Keyword list on the headline | 0.22 | 0.17 | 3.0% |

## 5. Held-out test: the newest week

The test window is every article published from 2026-12-10 to 2026-12-16. Nothing from these
days was used for training, model choice, calibration or the threshold. Two measurements
are taken on it.

### 5.1 Precision: blind evaluation batch

Every stage 1 survivor in the test week from the sampled files (28,964 articles) was scored by
all three methods. A random sample of each method's flagged set was drawn. The samples were
pooled and shuffled, then labeled without knowing which method picked each article.

| Method | Flagged in the week | Sampled and labeled | Good | **Precision** | 90% interval |
|---|---|---|---|---|---|
| **Model** | 235 | 147 | 126 | **85.7%** | 80.3–89.8% |
| Keyword list | 750 | 75 | 7 | 9.3% | 5.1–16.4% |
| Tone alone | 10,147 | 48 | 2 | 4.2% | 1.4–11.8% |

Intervals are Wilson score intervals. One note on method: scoring needs descriptions, and
fetching one for each of the 28,964 survivors was too slow. So survivors were ranked by a
headline-only score first, and only the top 1,500 were fetched and fully scored. An article
outside the top 1,500 that would have passed the threshold is missing from the model's flagged
set. This does not bias the precision estimate. It slightly understates how much the model
flags.

**Confusion matrix of the labeled model sample** (flagged articles only, so it has no negatives):

| | Labeled good | Labeled not good |
|---|---|---|
| Flagged by the model | 126 | 21 |

**Calibration on the blind sample:**

| Model score | Labeled | Share good |
|---|---|---|
| 0.79–0.85 | 46 | 80% |
| 0.85–0.90 | 32 | 84% |
| 0.90–0.95 | 36 | 89% |
| 0.95–1.00 | 33 | 91% |

### 5.2 Recall: random test articles

Recall needs a random sample, because the flagged-set samples above say nothing about what the
model missed. The round 1 random articles from the test week are 269 articles, of which 12 are
good. All 12 passed stage 1. The model flagged **none of them**. Their scores ranged from 0.01 to
0.66 (the threshold is 0.79).

| | Flagged | Not flagged |
|---|---|---|
| Good (12) | 0 | 12 |
| Not good (257) | 0 | 257 |

Precision is undefined here and F1 is 0. With 12 positives the interval is wide: 0 of 12 is
consistent with a true recall anywhere from 0% to about 18% (unweighted 90% Wilson interval).
The best recall estimate is therefore the out-of-fold one: 21% of good articles within stage 1,
times stage 1's 76%, gives **about 16% of all good news**. The test week is consistent with that
or somewhat lower.

What the 12 missed articles say about the model: the highest-scored were "Allison loses 212 lbs"
(0.66), "Project Hope…" (0.59) and "Edo youths…" (0.56). The lowest were a new boat ramp (0.03),
a midwife unit (0.04) and a fingerprint study (0.01). The model is confident on charity,
donations and openings and unsure on everything else.

### 5.3 What this means in volume

A dry run of the live pipeline on eight consecutive GDELT files (two hours, 2026-12-18 03:45–05:30
UTC) flagged 22 articles from 5,893 records. That is about 250 good articles a day: enough for
the app, even at 16% recall.

## 6. Errors and limits

**False positives in the blind sample (21 of 147):**

| Type | Count | Examples |
|---|---|---|
| Plans or appeals, nothing done yet | 8 | "Salvation Army to distribute gifts to 1,700 children", "launches kitten incubator appeal", "food bank looking for volunteers" |
| Routine or old news | 7 | a 2017 donation retold, a volunteer awards night, an escaped tiger recaptured |
| Feel-good with no outcome | 3 | volunteers walk shelter dogs, a teddy bear clinic |
| Business or advertising | 2 | a startup funding round, "one $20 donation can create a lifelong Suns fan" |
| Analysis of a mixed situation | 1 | "Federal grants aim to 'transform' rural healthcare. But hospitals need money…" |

Plans are the biggest error type. In Phase 2 a plan can become the *start* of a story that is
followed until something happens. So these errors cost less than they look, as long as the
app shows them as "just announced".

**Narrow topics.** Of the 126 true positives, 65 are grants and donations received, 26 are money
raised and 20 are people helped with goods or meals. Only 2 are rescues and 1 is a medical
advance, and none is a science result. Part of this is the season: December is full of holiday
giving. Part is the model: science and health articles score lower (section 5.2). The app should
not look like a charity newsletter. Fixes, in order:
1. Label more science, health, nature and rescue articles. Round 3 frames already target them,
   but more are needed.
2. Cap any one category per day in the feed (Phase 3).
3. Retrain weekly with admin corrections, as planned.

**Single labeler and one definition.** Every label follows one person's reading of the guide.
The owner's spot check (`data/labels/spot_check.csv`, 100 labels: 60 random, 40 from the
likely-good rounds) measures how far that reading is from the owner's. If agreement is below
about 90%, the guide gets clarified and the disputed categories are relabeled before
retraining. Result (2026-12-18): 65 of 80 firm answers agreed (81%), so the guide was revised.
Every figure in sections 1 to 9 measures version 1 of the guide, not the owner's view of good
news. Section 10 has the figures after the recheck.

**Time.** Five weeks of training data, all from November and December. Seasonal topics will
shift. The weekly retrain with a time-split check is the guard against this.

## 7. Story grouping

A good article joins the most similar active story when its cosine similarity with the story's
average embedding is at or above the threshold, and a guard passes. The guard passes on the
same country or a shared specific place or organization. It also passes when either side has no
known country. Grouping uses `BAAI/bge-small-en-v1.5` (384 dimensions, the size stored in the
database), so the larger model is used only for the good-news score.

**Labeled pairs.** 610 articles from the test week scored ≥ 0.5 by the model. Each article was
paired with its three nearest neighbours, plus a sample of less similar pairs. Pairs were
sampled by cosine band and weighted back (all 122 pairs ≥ 0.75; 150 of 358 at 0.70–0.75; 100 of
981 at 0.60–0.70; 40 of 80 below 0.60). Of these, 403 were labeled (73 same story, 9 unsure and
left out).

"Same story" means the same real-world event. Coverage of one gift or programme counts as one
story even when each article reports a local share. For example, food banks receiving their
part of one $1 billion donation count as one story.

| Threshold | Pairs merged | Wrong merges | Precision | Recall |
|---|---|---|---|---|
| 0.70 | 213 | 140 | 0.21 | 1.00 |
| 0.75 | 108 | 36 | 0.67 | 0.97 |
| **0.80 (chosen)** | **65** | **3** | **0.95** | **0.83** |
| 0.85 | 35 | 0 | 1.00 | 0.47 |

The threshold is the one with the best recall at ≥ 95% precision. Precision and recall are
weighted to all candidate pairs. A wrong merge shows a follower an update about a different
event, so it costs more than a split story. The plan's starting guess was 0.75.

**The guard.** At 0.75 it lifts precision from 0.62 to 0.67. At 0.80 it changes nothing on these
pairs, because the three wrong merges share a country:
- two different Canadian infrastructure announcements
- two different MacKenzie Scott gifts
- a medical school grant and a medical school building at the same university

The first version of the guard needed a country on both sides. That blocked four true
same-story pairs above 0.80, all with a missing country, so a missing country now passes. The
guard stays as protection for lower thresholds and larger story sets.

**Story-level check.** The 610 articles, grouped in publication order at 0.80, form 572
stories. 22 stories have more than one article, and the largest has 14 (the $1 billion food bank
gift, joined by one wrong article about a separate Scott gift). Syndicated copies with an outlet
suffix ("… | Parksville Qualicum News") are grouped correctly. They should be removed as
duplicates before grouping, which is a Phase 2 fix to headline cleaning.

**Replaced in Phase 2.** Five weeks of stories showed the moving average drifting as stories
grew, so stories are now matched through their first article. See
[the story tracking report](story-tracking-report.md), section 2.

## 8. Decisions and changes from the plan

- **Embedding only, without tone and theme features**, because they lowered average precision
  (section 4).
- **Two embedding models.** bge-base scores good news, and bge-small groups stories and is
  stored. bge-base lifted average precision from 0.52 to 0.60. Storing 384-dimension vectors
  keeps the database schema and the free-tier storage unchanged.
- **Preview descriptions stay out of the repository.** The labels CSV has the URL, headline,
  label, reason and date. Descriptions are publisher text, so they are kept in a git-ignored
  file, `data/raw/label_descriptions.parquet`, and can be refetched from the URLs.
- **Precision is measured on flagged-set samples, and recall on a random sample.** A random
  test set of 269 articles holds only 12 good ones, too few to measure precision at a threshold
  that flags 1% of articles.

## 9. Reproducing

```bash
python -m pipeline.jobs.build_labels          # labels CSV from the labeling files
python -m pipeline.models.train_good_news --version gn-2026-12-18
python -m pipeline.jobs.label_eval --model pipeline/models/artifacts/gn-2026-12-18.json
python -m pipeline.jobs.label_pairs
python -m pipeline.models.tune_grouping       # pair table: pipeline/models/grouping_pairs.json
```

Sampling and labeling inputs (`data/raw/`) are git-ignored because they hold publisher text.
The metrics behind every table are in `pipeline/models/artifacts/gn-2026-12-18.metrics.json` and
`pipeline/models/grouping_pairs.json`.

## 10. Version 2: relabeled to the owner's definition

**Why.** The spot check found 15 of 80 firm answers in disagreement (19%, limit 10%). The owner
counts calls to help and people honored for kind or brave acts as good news, and does not count
ordinary roads, boat ramps and business openings. The guide was changed to match.

**What was rechecked.** 2,209 of the 3,173 labels, the ones the new rule could move: every
old good label, and every not-good label filed as routine, business, plans, opinion or
feel-good without an outcome. Each was judged again from the headline and preview, in random
order, without the old label in view. Labels that moved from good to not good got a second look
(10 moved back). Harm, politics, sports, celebrity and advertising labels were not rechecked,
apart from three pet adoption appeals that had been filed as advertising.

| | Now good | Now not good | Now unsure |
|---|---|---|---|
| Was good (646) | 562 | 83 | 1 |
| Was not good (2,488) | 264 | 2,221 | 3 |

Each good article also has a feel-good score: 3 (moving) for 41, 2 (warm) for 421 and
1 (good but dry) for 364. On the weighted sample, 2.7% of the stream is now good news, up from 1.8%.

**Agreement with the owner.** The rechecked labels disagree with 5 of the owner's 79 firm
answers (6%). The old labels disagreed with 13 of the same 79 (16%; the owner changed some answers
after the first count). The guide was written from those same answers, so this is
not an independent test. A fresh sample of 50 headlines is in `data/labels/spot_check_2.csv`.
Where the owner gave a firm answer, that answer is the label.

**Results.** Same method and test week as before. Because the older blind batch only sampled what
the older model flags, a new batch was drawn from both models' flags, pooled, shuffled and labeled
under version 2 without knowing which model picked each article.

| | `gn-2026-12-18` | `gn-2026-12-18-v2` |
|---|---|---|
| Flagged in the test week (28,964 survivors) | 235 | 829 |
| Blind sample, good of labeled | 130 of 149 | 125 of 148 |
| **Precision** | **87.2%** (90% interval 82.1–91.1%) | **84.5%** (78.9–88.7%) |
| Random test articles: good ones flagged | 0 of 16 | 8 of 16 |

Out of fold, the new model reaches 0.89 precision and finds 49% of the good articles that pass
stage 1. Stage 1 keeps 75%, so it finds about 37% of all good news. The old model's comparable
figure was 16%, though against the older definition. Average precision is 0.74 (it was 0.60, on
different labels). C is 1.0 and the threshold 0.62, picked out of fold as before.

Precision is just under the 85% target and within its margin of error. The threshold was not
raised after seeing this, since that would tune it on the test week. Scores below 0.7 are the
weak spot: 15 of 24 were good there, against 56 of 57 above 0.9.

**What it still gets wrong (23 of 148).** Nine are routine notices (an energy award, a spay clinic,
a police equipment grant), three are plans, and the rest are spread across advertising, opinion,
contests and one story about homelessness getting worse.

**What has not improved.** The feed is still mostly giving: 94 of the 125 good articles in the
sample are community help, funding or calls to help. One is a medical advance and none is a
science result. December explains part of it.

**Effects of a switch.** About 3.5 times as many articles would be shown. The story review limit
and the stage labels (`data/labels/stages.csv`, which has no stage for newly good articles) were
set for the smaller volume and the older definition.

```bash
python -m pipeline.models.train_good_news --version gn-2026-12-18-v2
python -m pipeline.jobs.label_eval --batch 2 --seed 29 \
    --model pipeline/models/artifacts/gn-2026-12-18-v2.json \
    --compare pipeline/models/artifacts/gn-2026-12-18.json
```

## 11. Version 3: a feel-good filter and a smooth score

**Why.** Version 2 flags 3.5 times as many articles as the first model, more than the owner wants
to show or review. The owner wants the feel-good ones only.

**How it works.** `gn-2026-12-18-v3` has the same good-news model as version 2, plus a second
logistic regression on the same embedding. It learned to separate the 40 moving articles (score 3)
in the training set from everything else. A sigmoid fitted out of fold turns its output into a
feel-good score from 0 to 1: the estimated chance that a flagged article is warm or moving (score 2
or 3). Articles keep that score, so the site can rank by it instead of treating warm as yes or no.
A floor of 0.85 limits volume, because every story that enters uses review capacity.

**Choosing the filter.** Three versions were compared out of fold on training data, at the same
volume (the warmest 14% of flagged articles):

| Filter learned from | Warm or moving | Moving articles kept |
|---|---|---|
| Score 2 or 3 against the rest | 85% | 9% |
| Score 2 or 3 against score 1 | 88% | 38% |
| **Score 3 against the rest (chosen)** | **85%** | **78%** |

**Results in the test week.** The floor was set by volume, without using labels from that week.

| Floor | Flagged in the week | Labeled | Good news | Warm or moving |
|---|---|---|---|---|
| 0.50 | 619 | 336 | 92% | 58% |
| 0.70 | 333 | 210 | 98% | 71% |
| 0.80 | 180 | 141 | 99% | 74% |
| **0.85** | **113** | **112** | **100%** (90% interval 98–100%) | **77%** (70–83%) |
| 0.90 | 51 | 51 | 100% | 90% |

61 of the 112 were judged for this check, shuffled with 52 articles the filter drops and without
showing which were which (`data/labels/feel_good_check.csv`). The other 51 come from the batch in section 10, whose
results had been seen before the filter was chosen.

**Costs.** Most good news is now left out on purpose: in the random test articles the filter finds
about 4% of it. Only 12 of the 112 are moving. The feed leans even more toward Christmas giving,
hospitals and animal rescues. With 40 moving examples to learn from, the filter should improve as
more are labeled.

## 12. Science and health picks, checked by the reviewer

**Why.** The owner wants advances in science and medicine, and the feel-good filter drops nearly
all of them: they are good news, but dry.

**Model.** A logistic regression on the same embedding, `science-2026-12-18`. It learned from the
training rounds (44 advances) and 260 likely science headlines from before the test week, picked
by a first version of the model and judged for this purpose (104 advances). Labels are in
`data/labels/science.csv`.

**It is not precise enough alone.** Its 126 best picks in the test week were judged in shuffled
order, and 30 were advances:

| Best picks | Advances | Precision | 90% interval |
|---|---|---|---|
| 20 | 12 | 60% | 42–76% |
| **40 (the cut-off)** | **16** | **40%** | 28–53% |
| 126 | 30 | 24% | 18–31% |

The rest sound like science: product launches, plans, school activities and space background.
Changing the training weights and the regularization did not help. The cut-off was set on this
same week, by volume.

**So a reviewer decides.** Picks above the cut-off wait in `science_candidates`, about 31 a day.
The scheduled reviewer approves or skips each one under the review guide, health and medicine
first, and the next pipeline run publishes the approved ones with their category. About 12 a day
should be real advances. Picks expire after 36 hours. Every decision is kept, so the next version
can train on them. The reviewer's own accuracy on these picks has not been measured.

**What it misses.** At the cut-off it keeps 16 of the 30 advances found among its 126 best picks.
Advances ranked lower, or removed by stage 1, were not counted, so the true share is lower.

```bash
python -m pipeline.models.train_science --version science-2026-12-18
```

## 13. Story topics

**Why.** The website sorts stories under ten topics and picks each story's picture by topic. Only
the science route set one, so every other story had none.

**Model.** A multinomial logistic regression on the embedding the good-news model already
computes, `topics-2026-12-18`, so it adds no new download or embedding step. It learned from 1,084
labeled headlines (every distinct good one, plus others for topics with few good examples) and the
104 science and health advances. Labels are in `data/labels/topics.csv`. A topic is given only
when its probability reaches 0.4. Otherwise the story shows without one.

| Check | Stories | Given a topic | Right | 90% interval |
|---|---|---|---|---|
| Cross-validation | 1,084 | 93% | 89% | 87-90% |
| **Live stories, 2026-12-18** | **137** | **94%** | **86%** | 80-90% |

**What to know.** The live stories were not trained on, but several settings were compared on them
as well as in cross-validation, and the differences were small. One person labeled both sets from
headlines. Science articles in the advances set were filed by a word rule, not by hand. Most live
mistakes are community stories filed under education. Rare topics have few live examples (1
technology, 3 science, none for rights and peace), so their accuracy there is not known.

Stories saved earlier get a topic and a feel-good score from `pipeline.jobs.backfill_scores`,
which writes empty fields only.

```bash
python -m pipeline.models.train_topics --version topics-2026-12-18
```
