"""Train the science and health pick model from data/labels/science.csv and articles.csv.

Labels: the training rounds of articles.csv (a good article filed as health_advance or
science_advance is an advance) plus a targeted batch from before the test week, the 260 highest
scored likely science headlines. The test week batch (the model's 126 best picks, judged in
shuffled order) is only used to measure. The cut-off is set by volume: the share of the test
week that gives the reviewer about 31 picks a day.

    python -m pipeline.models.train_science --version science-2026-12-18
"""

from __future__ import annotations

import argparse
import json
import sys

import numpy as np
import pandas as pd

from pipeline.models.embed import CLASSIFIER, article_text
from pipeline.models.good_news import ARTIFACT_DIR
from pipeline.models.tracking import StageModel
from pipeline.models.train_good_news import (
    LABELS,
    ROOT,
    TEST_START,
    WEIGHT_CAP,
    cached_embeddings,
    fit_lr,
    load,
    wilson,
)

SCIENCE_LABELS = ROOT / "data" / "labels" / "science.csv"
PREVIEWS = ROOT / "data" / "raw" / "science_descriptions.parquet"
ADVANCES = ("health_advance", "science_advance")
WEEK_PICKS = 40  # picks in the sampled test week, about 31 a day live


def embeddings(df: pd.DataFrame) -> np.ndarray:
    desc = pd.read_parquet(PREVIEWS).set_index("url")["description"]
    previews = [d if isinstance(d, str) else None for d in df["url"].map(desc)]
    texts = [article_text(t, d) for t, d in zip(df["title"], previews, strict=True)]
    return cached_embeddings(texts)


def train(version: str) -> dict:
    d = load(LABELS)
    rounds = (
        (d.df["label"] != "unsure")
        & (d.df["published_at"] < TEST_START)
        & d.df["sample"].isin(["round1", "round2", "round3"])
    ).to_numpy()
    y0 = (d.df["reason"].isin(ADVANCES).to_numpy() & (d.y == 1))[rounds].astype(int)
    w0 = np.minimum(d.w[rounds] / np.median(d.w[rounds]), WEIGHT_CAP)

    labels = pd.read_csv(SCIENCE_LABELS)
    batch, week = (labels[labels["batch"] == b] for b in ("train", "test_week"))
    x = np.vstack([d.emb[rounds], embeddings(batch)])
    y = np.r_[y0, batch["advance"]]
    lr = fit_lr(x, y, np.r_[w0, np.ones(len(batch))], 1.0)

    model = StageModel(version, CLASSIFIER, lr.coef_[0], float(lr.intercept_[0]), {})
    p = model.predict_proba(embeddings(week))
    order = np.argsort(-p)
    model.meta = {
        "cutoff": round(float(p[order[WEEK_PICKS - 1]]), 4),
        "trained_on": len(y),
        "advances": int(y.sum()),
    }
    found = week["advance"].to_numpy()[order]
    metrics = {"version": version, **model.meta, "advances_in_best_126": int(found.sum())}
    for n in (20, WEEK_PICKS):
        k = int(found[:n].sum())
        metrics[f"top_{n}"] = {"advances": k, "precision": k / n, "precision_90": wilson(k, n)}
    (ARTIFACT_DIR / f"{version}.json").write_text(model.to_json())
    (ARTIFACT_DIR / f"{version}.metrics.json").write_text(json.dumps(metrics, indent=1))
    return metrics


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", required=True)
    print(json.dumps(train(ap.parse_args(argv).version), indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
