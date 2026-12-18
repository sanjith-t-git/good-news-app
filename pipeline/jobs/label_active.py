"""Second labeling round: sample more likely-good articles to train on.

Good news is rare (about 5% of stage 1 candidates in the random round), so a random sample
gives too few positives to train on. This round fits a quick headline-only model on the round 1
labels, scores every candidate published before the test window, and samples at random from
two score bands. Each band's sampling rate is saved so every label keeps a known inclusion
probability and the final estimates can be weighted back to the stream.

    python -m pipeline.jobs.label_active --out data/raw/label_round2.parquet
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from pipeline.fetch.previews import PreviewFetcher
from pipeline.models.train_good_news import TEST_START

RAW = Path(__file__).resolve().parents[2] / "data" / "raw"
# (band name, lower score quantile, upper score quantile, sample size)
BANDS = (("top", 0.97, 1.00, 500), ("high", 0.90, 0.97, 300))


def selection_scores(cand: pd.DataFrame, emb: np.ndarray, r1: pd.DataFrame) -> np.ndarray:
    """Headline-only logistic regression on the round 1 labels, scored on every candidate."""
    idx = pd.Series(np.arange(len(cand)), index=cand["record_id"])
    seen = r1[r1["record_id"].isin(idx.index)]
    x = emb[idx[seen["record_id"]].to_numpy()]
    y = (seen["label"] == "good").to_numpy().astype(int)
    model = LogisticRegression(C=1.0, max_iter=3000, class_weight="balanced").fit(x, y)
    return model.decision_function(emb)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--seed", type=int, default=3)
    args = ap.parse_args(argv)

    cand = pd.read_parquet(RAW / "candidates.parquet")
    emb = np.load(RAW / "cand_title_emb.npy").astype(np.float32)
    r1 = pd.read_parquet(RAW / "labeled_round1.parquet")
    r1 = r1[r1["label"] != "unsure"]

    idx = pd.Series(np.arange(len(cand)), index=cand["record_id"])
    score = selection_scores(cand, emb, r1)

    before = (cand["published_at"] < TEST_START).to_numpy()
    rng = np.random.default_rng(args.seed)
    picked, bands = [], {}
    s_before = score[before]
    labeled = set(r1["record_id"])
    for name, lo, hi, n in BANDS:
        lo_v, hi_v = np.quantile(s_before, lo), np.quantile(s_before, hi)
        in_band = before & (score >= lo_v) & (score <= hi_v)
        pool = np.flatnonzero(in_band & ~cand["record_id"].isin(labeled).to_numpy())
        take = rng.choice(pool, size=min(n, len(pool)), replace=False)
        bands[name] = {
            "low": float(lo_v),
            "high": float(hi_v),
            "size": int(in_band.sum()),
            "sampled": int(len(take)),
        }
        part = cand.iloc[take].copy()
        part["band"] = name
        picked.append(part)
    out = pd.concat(picked, ignore_index=True)
    out["selection_score"] = score[idx[out["record_id"]].to_numpy()]

    # Band membership of every round 1 article, for the combined inclusion probabilities.
    r1_all = pd.read_parquet(RAW / "labeled_round1.parquet")
    r1_score = pd.Series(score, index=cand["record_id"]).reindex(r1_all["record_id"])
    band_of = pd.Series(None, index=r1_all["record_id"], dtype=object)
    r1_before = (r1_all["published_at"] < TEST_START).to_numpy()
    for name, b in bands.items():
        hit = r1_before & (r1_score >= b["low"]).to_numpy() & (r1_score <= b["high"]).to_numpy()
        band_of[hit] = name
    (RAW / "round1_bands.json").write_text(
        json.dumps(
            {"bands": bands, "round1_band": {k: v for k, v in band_of.dropna().items()}}, indent=1
        )
    )

    desc = PreviewFetcher(per_outlet_limit=40, workers=24).fetch_many(out["url"].tolist())
    out["description"] = out["url"].map(desc)
    out.to_parquet(args.out, compression="zstd")
    print(json.dumps(bands, indent=1))
    print(f"descriptions found for {out['description'].notna().sum()} of {len(out)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
