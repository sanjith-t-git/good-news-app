"""Train the progress and resolution classifiers on stage labels.

Every good-news article in data/labels/articles.csv has a stage in data/labels/stages.csv:
- start: announced, planned, pledged or funded, not yet done ("receives grant to build")
- progress: a step partway ("construction begins", "plans approved", "trial results")
- done: a finished outcome ("library opens", "dog rescued", "raises $20,000")

progress model: progress or done vs start (is there progress language?)
resolution model: done vs start or progress (is the outcome finished?)

Both are logistic regressions on the good-news model's embedding, which the live pipeline has
already computed, so they cost one dot product each. Platt calibration from out-of-fold scores
is folded into the weights. Each is compared out of fold with a keyword baseline.

    python -m pipeline.models.train_stages
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, roc_auc_score

from pipeline.models.embed import CLASSIFIER
from pipeline.models.tracking import StageModel
from pipeline.models.train_good_news import fit_lr, load, oof_scores, platt

ROOT = Path(__file__).resolve().parents[2]
STAGES = ROOT / "data" / "labels" / "stages.csv"
OUT = Path(__file__).resolve().parent / "artifacts"
C_GRID = (0.1, 0.3, 1.0, 3.0)

DONE_WORDS = re.compile(
    r"\b(opens?|opened|reopens?|reopened|inaugurat\w+|complete[sd]?|completion|rescued|rescues|"
    r"saved|found safe|released|raise[sd]|donate[sd]|delivered|distributed|unveil\w*|restored|"
    r"cured|signed|reached|achieve[sd]|discover\w*|finished|launched|installed|record)\b",
    re.I,
)
START_WORDS = re.compile(
    r"\b(to (?:open|build|fund|expand|get|receive|help|boost)|will|plans?|planned|proposed|"
    r"pledge[sd]?|grants?|funding|receives?|awarded|secures?|approv\w+|announce[sd]?|aims?)\b",
    re.I,
)


def keyword_scores(texts: list[str], target: str) -> np.ndarray:
    done = np.array([len(DONE_WORDS.findall(t)) for t in texts], dtype=float)
    start = np.array([len(START_WORDS.findall(t)) for t in texts], dtype=float)
    return done - start if target == "resolution" else done - 0.5 * start


def train_one(name: str, emb: np.ndarray, y: np.ndarray, texts: list[str]) -> tuple[dict, dict]:
    w = np.ones(len(y))
    results = {}
    for c in C_GRID:
        s = np.mean([oof_scores("lr", emb, y, w, c, seed) for seed in range(3)], axis=0)
        results[c] = (average_precision_score(y, s), s)
    best_c = max(results, key=lambda c: results[c][0])
    ap, oof = results[best_c]
    a, b = platt(oof, y, w)
    lr = fit_lr(emb, y, w, best_c)
    coef = lr.coef_[0] * a
    intercept = float(lr.intercept_[0]) * a + b
    kw = keyword_scores(texts, name)
    metrics = {
        "n": int(len(y)),
        "positives": int(y.sum()),
        "base_rate": round(float(y.mean()), 3),
        "C": best_c,
        "oof_auc": round(float(roc_auc_score(y, oof)), 3),
        "oof_ap": round(float(ap), 3),
        "keyword_auc": round(float(roc_auc_score(y, kw)), 3),
        "keyword_ap": round(float(average_precision_score(y, kw)), 3),
    }
    model = StageModel(name, CLASSIFIER, coef, intercept, {"metrics": metrics})
    return {"model": model}, metrics


def main() -> int:
    data = load()
    stages = pd.read_csv(STAGES)
    df = data.df.reset_index(drop=True)
    keep = df["lid"].isin(stages["lid"]).to_numpy()
    stage = df.loc[keep, "lid"].map(stages.set_index("lid")["stage"]).to_numpy()
    emb = data.emb[keep]
    texts = (df.loc[keep, "title"].fillna("")).tolist()
    report = {}
    targets = {"progress": np.isin(stage, ["progress", "done"]), "resolution": stage == "done"}
    for name, y in targets.items():
        out, metrics = train_one(name, emb, y.astype(int), texts)
        (OUT / f"{name}.json").write_text(out["model"].to_json())
        report[name] = metrics
    print(json.dumps(report, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
