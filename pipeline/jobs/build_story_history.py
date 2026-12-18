"""Score five weeks of past articles and group them into stories, as the live pipeline would.

This gives story tracking something to learn from: stories that received follow-up articles
over time. Steps:

1. Stage 1 survivors from the hourly sample (data/raw/candidates.parquet).
2. A headline-only prescreen (logistic regression on the stored bge-small title vectors,
   trained on all labeled articles) keeps the top PRESCREEN_PER_WEEK per week, because preview
   descriptions are slow to fetch. The held-out week reuses label_eval.py's scores.
3. Preview descriptions, then the active good-news model's probability.
4. Articles scoring at least MIN_P are embedded with the grouping model and grouped in
   publication order with the first grouping rule (see below).

Writes data/raw/history_articles.parquet (one row per article with story id, novelty and
signals) and data/raw/history_grouping_emb.npy.

    python -m pipeline.jobs.build_story_history
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from pipeline.fetch.filters import DEFAULT_RULE, passes_stage1, story_country
from pipeline.fetch.previews import PreviewFetcher
from pipeline.models.embed import GROUPING, article_text, embed
from pipeline.models.good_news import active_model
from pipeline.models.grouping import InMemoryGrouper
from pipeline.models.train_good_news import TEST_START

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"
PRESCREEN_PER_WEEK = 1500
MIN_P = 0.5


def survivors(cand: pd.DataFrame) -> np.ndarray:
    keep = [
        passes_stage1(t, n, list(th), o, DEFAULT_RULE)
        for t, n, th, o in zip(
            cand["tone"], cand["negative"], cand["themes"], cand["outlet"], strict=True
        )
    ]
    return np.flatnonzero(keep)


def headline_scores(cand: pd.DataFrame, emb: np.ndarray) -> np.ndarray:
    labels = pd.read_csv(ROOT / "data" / "labels" / "articles.csv")
    labels = labels[labels["label"] != "unsure"]
    pos = pd.Series(np.arange(len(cand)), index=cand["record_id"])
    labels = labels[labels["record_id"].isin(pos.index)]
    x = emb[pos[labels["record_id"]].to_numpy()]
    y = (labels["label"] == "good").to_numpy()
    lr = LogisticRegression(C=1.0, max_iter=3000, class_weight="balanced").fit(x, y)
    return lr.decision_function(emb)


def score_weeks(cand: pd.DataFrame) -> pd.DataFrame:
    """Prescreen, fetch descriptions and score every week before the held-out one."""
    out_path = RAW / "history_scored.parquet"
    if out_path.exists():
        return pd.read_parquet(out_path)
    emb = np.load(RAW / "cand_title_emb.npy").astype(np.float32)
    s1 = survivors(cand)
    head = headline_scores(cand, emb)
    df = cand.iloc[s1].assign(head=head[s1])
    df = df[pd.to_datetime(df["published_at"], utc=True) < TEST_START]
    week = pd.to_datetime(df["published_at"], utc=True).dt.to_period("W")
    top = (
        df.assign(week=week)
        .sort_values("head", ascending=False)
        .groupby("week")
        .head(PRESCREEN_PER_WEEK)
    )
    print(f"{len(df)} earlier survivors, {len(top)} prescreened", flush=True)
    desc = PreviewFetcher(per_outlet_limit=40, workers=24).fetch_many(top["url"].tolist())
    top = top.drop(columns=["week", "head"]).assign(description=top["url"].map(desc))
    model = active_model()
    texts = [
        article_text(t, d if isinstance(d, str) else None)
        for t, d in zip(top["title"], top["description"], strict=True)
    ]
    top["p"] = model.predict_proba(embed(texts, model=model.embedding_model))
    top.to_parquet(out_path, compression="zstd")
    return top


def main() -> int:
    cand = pd.read_parquet(RAW / "candidates.parquet")
    early = score_weeks(cand)
    test = pd.read_parquet(RAW / "eval_scored.parquet")
    test_desc = pd.read_parquet(RAW / "eval_descriptions.parquet").set_index("url")["description"]
    test = test.assign(description=test["url"].map(test_desc))
    cols = [
        "record_id",
        "published_at",
        "outlet",
        "url",
        "title",
        "description",
        "tone",
        "themes",
        "country_counts",
        "places",
        "organizations",
        "p",
    ]
    df = pd.concat([early[cols], test[cols]], ignore_index=True)
    df = df[df["p"] >= MIN_P].copy()
    df["published_at"] = pd.to_datetime(df["published_at"], utc=True)
    df = df.sort_values("published_at").reset_index(drop=True)
    df["country"] = [
        story_country(json.loads(c) if isinstance(c, str) else dict(c), o)
        for c, o in zip(df["country_counts"], df["outlet"], strict=True)
    ]
    texts = [
        article_text(t, d if isinstance(d, str) else None)
        for t, d in zip(df["title"], df["description"], strict=True)
    ]
    emb = embed(texts, model=GROUPING)

    # The follow-up labels (data/labels/followups.csv) were drawn from stories grouped with
    # the first rule: a moving centroid at 0.80. Keep it here so the set is reproducible;
    # tune_tracking.py evaluates the newer rules against it.
    g = InMemoryGrouper(0.80, anchored=False)
    low = lambda xs: {x.lower() for x in xs}  # noqa: E731
    story, novelty, position = [], [], []
    members: dict[int, list[int]] = {}
    for i in range(len(df)):
        sid = g.add(
            emb[i], df.at[i, "country"], low(df.at[i, "places"]), low(df.at[i, "organizations"])
        )
        prev = members.setdefault(sid, [])
        novelty.append(1.0 - float(np.max(emb[prev] @ emb[i])) if prev else np.nan)
        position.append(len(prev))
        prev.append(i)
        story.append(sid)
    df["story"] = story
    df["novelty"] = novelty
    df["position"] = position
    df.drop(columns=["themes", "country_counts"]).to_parquet(
        RAW / "history_articles.parquet", compression="zstd"
    )
    np.save(RAW / "history_grouping_emb.npy", emb.astype(np.float16))
    sizes = df["story"].value_counts()
    print(
        f"{len(df)} articles, {df['story'].nunique()} stories, {(sizes > 1).sum()} with 2+, "
        f"{int((df['position'] > 0).sum())} follow-up articles"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
