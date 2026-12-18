"""Tune the story grouping threshold on labeled article pairs (data/labels/pairs.csv).

A pair is merged when its cosine similarity clears the threshold and the merge guard passes
(same country, or a shared specific place or organization). For each threshold this reports
pair precision (merged pairs that really are the same story) and recall (same-story pairs that
get merged), with and without the guard, then saves the table to grouping_pairs.json.
The live rule is chosen on story follow-ups by tune_tracking.py.

Precision matters more than recall here: a wrong merge shows a reader an update about a
different event, while a missed merge only splits one story into two cards.

    python -m pipeline.models.tune_grouping
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
PAIRS = ROOT / "data" / "labels" / "pairs.csv"
OUT = Path(__file__).resolve().parent / "grouping_pairs.json"
TARGET_PRECISION = 0.95
GRID = np.round(np.arange(0.60, 0.951, 0.01), 2)


def rule(df: pd.DataFrame, threshold: float, guard: bool) -> np.ndarray:
    merged = df["cosine"].to_numpy() >= threshold
    if guard:
        unknown = df["country_a"].isna() | df["country_b"].isna()
        merged &= (unknown | df["same_country"] | df["shared_place"] | df["shared_org"]).to_numpy()
    return merged


def scores(df: pd.DataFrame, threshold: float, guard: bool) -> dict:
    """Pair precision and recall, weighted back to every candidate pair (see label_pairs.py)."""
    y = (df["label"] == "same").to_numpy()
    w = df["weight"].to_numpy()
    m = rule(df, threshold, guard)
    tp = float(w[m & y].sum())
    return {
        "threshold": float(threshold),
        "merged": int(m.sum()),
        "wrong_merges": int((m & ~y).sum()),
        "precision": tp / w[m].sum() if m.any() else float("nan"),
        "recall": tp / w[y].sum() if y.any() else float("nan"),
    }


def tune(df: pd.DataFrame) -> dict:
    df = df[df["label"].isin(["same", "different"])]
    table = {g: [scores(df, t, g) for t in GRID] for g in (True, False)}
    ok = [s for s in table[True] if s["merged"] >= 10 and s["precision"] >= TARGET_PRECISION]
    best = max(ok, key=lambda s: (s["recall"], -s["threshold"])) if ok else table[True][-1]
    return {
        "threshold": best["threshold"],
        "target_precision": TARGET_PRECISION,
        "chosen": best,
        "with_guard": table[True],
        "without_guard": table[False],
        "pairs": int(len(df)),
        "same": int((df["label"] == "same").sum()),
    }


def main() -> int:
    result = tune(pd.read_csv(PAIRS))
    OUT.write_text(json.dumps(result, indent=1))
    c = result["chosen"]
    print(f"{result['pairs']} labeled pairs, {result['same']} same-story")
    print(f"threshold {c['threshold']}: precision {c['precision']:.3f}, recall {c['recall']:.3f}")
    for g in ("with_guard", "without_guard"):
        print(g)
        for s in result[g][::5]:
            print(
                f"  {s['threshold']:.2f}  merged {s['merged']:4d}  wrong {s['wrong_merges']:3d}  "
                f"P {s['precision']:.3f}  R {s['recall']:.3f}"
            )
    return 0


if __name__ == "__main__":
    sys.exit(main())
