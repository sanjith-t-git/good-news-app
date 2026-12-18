"""Third labeling round: targeted samples for kinds of good news the first rounds missed.

Rounds 1 and 2 found mostly charity and holiday giving (they ran in late November and early
December), so openings, rescues, science, health and nature stories were rare in training.
This round defines one frame per kind with a headline keyword pattern, over the stage 1
candidates published before the test window, and draws a random sample from each frame. Frame
sizes and sample sizes are saved, so every labeled article keeps a known chance of selection.

    python -m pipeline.jobs.label_targeted --out data/raw/label_round3.parquet
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from pipeline.fetch.previews import PreviewFetcher
from pipeline.jobs.label_active import selection_scores
from pipeline.models.train_good_news import TEST_START

RAW = Path(__file__).resolve().parents[2] / "data" / "raw"
PER_FRAME = 100

FRAMES = {
    "opened": r"\b(opens?|opened|reopens?|reopened|inaugurat\w*|ribbon[- ]cutting|unveil\w*|"
    r"grand opening|completes?|completed)\b",
    "rescue": r"\b(rescued?|rescues|saved|saves|reunited|found safe|survivors?|freed)\b",
    "science": r"\b(scientists?|researchers?|discover\w*|breakthrough|study finds|fossils?|"
    r"telescope|species|first[- ]ever|astronomers?)\b",
    "health": r"\b(vaccin\w*|cures?|cured|treatments?|patients?|surgery|surgeries|clinical trial|"
    r"therapy|eradicat\w*|transplant)\b",
    "nature": r"\b(wildlife|conservation|habitat|restor\w*|endangered|planted|reforest\w*|"
    r"turtles?|whales?|coral|clean[- ]?up|solar|renewable|recycl\w*)\b",
    "rights_peace": r"\b(peace|ceasefire|released|pardon\w*|rights|landmark|legali[sz]\w*|"
    r"reconcil\w*|freedom)\b",
}


def frames_of(titles: pd.Series) -> dict[str, np.ndarray]:
    return {
        k: titles.str.contains(re.compile(p, re.I), regex=True).to_numpy()
        for k, p in FRAMES.items()
    }


def add_bands(out: pd.DataFrame) -> pd.DataFrame:
    """Round 2 score band of each article, so round 2's chance of picking it is known too."""
    cand = pd.read_parquet(RAW / "candidates.parquet")
    emb = np.load(RAW / "cand_title_emb.npy").astype(np.float32)
    r1 = pd.read_parquet(RAW / "labeled_round1.parquet")
    score = pd.Series(
        selection_scores(cand, emb, r1[r1["label"] != "unsure"]), index=cand["record_id"]
    )
    bands = json.loads((RAW / "round1_bands.json").read_text())["bands"]
    s = out["record_id"].map(score)
    out["band"] = None
    for name, b in bands.items():
        out.loc[(s >= b["low"]) & (s <= b["high"]), "band"] = name
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--seed", type=int, default=13)
    ap.add_argument(
        "--bands-only",
        action="store_true",
        help="add score bands to an existing sample without drawing it again",
    )
    args = ap.parse_args(argv)
    if args.bands_only:
        add_bands(pd.read_parquet(args.out)).to_parquet(args.out, compression="zstd")
        return 0

    cand = pd.read_parquet(RAW / "candidates.parquet")
    before = (pd.to_datetime(cand["published_at"], utc=True) < TEST_START).to_numpy()
    member = {k: v & before for k, v in frames_of(cand["title"]).items()}

    labeled = set(pd.read_parquet(RAW / "label_sample_ordered.parquet")["record_id"])
    labeled |= set(pd.read_parquet(RAW / "label_round2_ordered.parquet")["record_id"])
    rng = np.random.default_rng(args.seed)
    taken = np.zeros(len(cand), dtype=bool)
    sizes, parts = {}, []
    for name, m in member.items():
        pool = np.flatnonzero(m & ~taken & ~cand["record_id"].isin(labeled).to_numpy())
        pick = rng.choice(pool, size=min(PER_FRAME, len(pool)), replace=False)
        taken[pick] = True
        sizes[name] = {"size": int(m.sum()), "sampled": int(len(pick))}
        part = cand.iloc[pick].copy()
        part["frame"] = name
        parts.append(part)
    out = pd.concat(parts, ignore_index=True)

    # Frame membership of every labeled article, for the combined inclusion probabilities.
    idx = pd.Series(np.arange(len(cand)), index=cand["record_id"])
    membership = {}
    for rid in sorted(labeled | set(out["record_id"])):
        if rid in idx.index:
            i = idx[rid]
            hits = [k for k, m in member.items() if m[i]]
            if hits:
                membership[rid] = hits
    (RAW / "round3_frames.json").write_text(
        json.dumps({"frames": FRAMES, "sizes": sizes, "membership": membership}, indent=1)
    )

    desc = PreviewFetcher(per_outlet_limit=40, workers=24).fetch_many(out["url"].tolist())
    out["description"] = out["url"].map(desc)
    add_bands(out).to_parquet(args.out, compression="zstd")
    print(json.dumps(sizes, indent=1))
    print(f"descriptions found for {out['description'].notna().sum()} of {len(out)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
