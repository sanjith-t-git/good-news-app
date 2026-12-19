"""Train the topic model from data/labels/topics.csv.

Training rows are headlines from articles.csv: every distinct good one, plus others that clearly
belong to a topic with few good examples. The advances in science.csv join them, filed under
health or science by the health words. The regularization and the cut-off were chosen by
cross-validation on the training rows; the live batch (the stories in the database on
2026-12-18) only measures.

    python -m pipeline.models.train_topics --version topics-2026-12-18
"""

from __future__ import annotations

import argparse
import json
import sys

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.model_selection import StratifiedKFold

from pipeline.models.embed import CLASSIFIER, article_text
from pipeline.models.good_news import ARTIFACT_DIR
from pipeline.models.science import is_health
from pipeline.models.topics import TopicModel
from pipeline.models.train_good_news import ROOT, cached_embeddings, load, wilson
from pipeline.models.train_science import SCIENCE_LABELS
from pipeline.models.train_science import embeddings as science_embeddings

TOPIC_LABELS = ROOT / "data" / "labels" / "topics.csv"
LIVE_PREVIEWS = ROOT / "data" / "raw" / "topic_live_descriptions.parquet"
C = 10.0
CUTOFF = 0.4


def fit(x: np.ndarray, y: np.ndarray, version: str = "") -> TopicModel:
    lr = LogisticRegression(C=C, max_iter=5000, class_weight="balanced").fit(x, y)
    return TopicModel(version, CLASSIFIER, list(lr.classes_), lr.coef_, lr.intercept_, CUTOFF)


def figures(truth: np.ndarray, got: list[str | None]) -> dict:
    given = np.array([g is not None for g in got])
    right = int(sum(g == t for g, t in zip(got, truth, strict=True)))
    n = int(given.sum())
    return {
        "stories": len(truth),
        "given_a_topic": n,
        "right": right,
        "precision": round(right / n, 3),
        "precision_90": wilson(right, n),
    }


def train(version: str) -> dict:
    labels = pd.read_csv(TOPIC_LABELS)
    rows = labels[labels["batch"] == "train"].set_index("id")["topic"]
    d = load()
    mask = d.df["lid"].isin(rows.index).to_numpy()
    x, y = d.emb[mask], d.df["lid"][mask].map(rows).to_numpy()

    science = pd.read_csv(SCIENCE_LABELS)
    science = science[(science["advance"] == 1) & (science["batch"] == "train")]
    xs = science_embeddings(science)
    ys = np.array(
        ["health_medicine" if is_health(t, None) else "science_space" for t in science["title"]]
    )

    out: list[str | None] = [None] * len(y)
    for tr, te in StratifiedKFold(5, shuffle=True, random_state=0).split(x, y):
        m = fit(np.vstack([x[tr], xs]), np.r_[y[tr], ys])
        for i, t in zip(te, m.topics_for(x[te]), strict=True):
            out[i] = t

    model = fit(np.vstack([x, xs]), np.r_[y, ys], version)
    live = labels[labels["batch"] == "live"]
    desc = pd.read_parquet(LIVE_PREVIEWS).set_index("id")["description"]
    texts = [
        article_text(t, desc.get(i) if isinstance(desc.get(i), str) else None)
        for i, t in zip(live["id"], live["title"], strict=True)
    ]
    got = model.topics_for(cached_embeddings(texts))
    truth = live["topic"].to_numpy()
    per = classification_report(
        truth, [g or "none" for g in got], output_dict=True, zero_division=0
    )
    metrics = {
        "version": version,
        "trained_on": len(y) + len(ys),
        "cross_validation": figures(y, out),
        "live_test": figures(truth, got),
        "live_by_topic": {
            k: {
                "stories": int(v["support"]),
                "precision": round(v["precision"], 2),
                "recall": round(v["recall"], 2),
            }
            for k, v in per.items()
            if k in model.topics and v["support"]
        },
    }
    (ARTIFACT_DIR / f"{version}.json").write_text(model.to_json() + "\n")
    (ARTIFACT_DIR / f"{version}.metrics.json").write_text(json.dumps(metrics, indent=1) + "\n")
    return metrics


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", required=True)
    print(json.dumps(train(ap.parse_args(argv).version), indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
