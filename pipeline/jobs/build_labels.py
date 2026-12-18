"""Assemble data/labels/articles.csv from the labeling batches.

Inputs (all under data/raw, git-ignored):
- label_sample_ordered.parquet + lab/l*.txt: round 1, a stratified random sample of the pool
- label_round2_ordered.parquet + lab/r2_l*.txt: round 2, random samples from two model-score
  bands (pipeline/jobs/label_active.py), drawn only from articles before the test window
- label_round3_ordered.parquet + lab/r3_l*.txt: round 3, random samples from six headline
  keyword frames (pipeline/jobs/label_targeted.py), also before the test window
- label_eval_ordered.parquet + lab/ev_l*.txt (optional): the blind evaluation batch
- label_eval2_ordered.parquet + lab/ev2_l*.txt (optional): the second blind batch, drawn from
  two models and labeled under version 2 of the guide, with a feel-good score on each good one

Weights: an article could be picked by round 1 (chance n/N of its stratum), by round 2 if it
was a stage 1 candidate before the test window in a score band (n/N of its band), and by round
3 if its headline matched keyword frames (n/N of each frame it is in). Its weight is
1 / (sum of those chances), the usual multiple-frame estimator, so weighted counts estimate
counts in the whole stream. Evaluation rows get weight 1 and are
analysed separately.

Version 2 of the labeling guide (docs/labeling-guide.md) revised the labels above. The revised
labels and the feel-good scores are in data/labels/recheck.csv and replace the originals here.

Preview descriptions are publisher text, so they go to data/raw/label_descriptions.parquet
(git-ignored) and the committed CSV keeps only URLs, headlines, labels and GDELT features.

    python -m pipeline.jobs.build_labels
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

from pipeline.fetch.filters import has_blocked_theme, has_positive_theme
from pipeline.jobs.label_sample import STRATA
from pipeline.models.good_news import theme_flags

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "labels" / "articles.csv"
DESC_OUT = RAW / "label_descriptions.parquet"
LABELED_ON = "2026-12-17"
RECHECK = ROOT / "data" / "labels" / "recheck.csv"
RECHECKED_ON = "2026-12-18"
CODES = {"g": "good", "n": "not_good", "u": "unsure"}


def read_labels(pattern: str) -> pd.DataFrame:
    rows = []
    for f in sorted((RAW / "lab").glob(pattern)):
        for line in f.read_text().splitlines():
            if line.strip():
                lid, code, reason, *score = line.split()
                rows.append((int(lid), CODES[code], reason, int(score[0]) if score else None))
    out = pd.DataFrame(rows, columns=["lid", "label", "reason", "feel_good"])
    if not out["lid"].is_unique:
        raise ValueError(f"duplicate label ids in {pattern}")
    return out


def apply_recheck(df: pd.DataFrame, path: Path = RECHECK) -> pd.DataFrame:
    """Replace label and reason, and add the feel-good score, for every rechecked article."""
    new = pd.read_csv(path).set_index("lid")
    if not new.index.is_unique:
        raise ValueError("duplicate label ids in the recheck file")
    missing = set(new.index) - set(df["lid"])
    if missing:
        raise ValueError(f"rechecked ids that are not labeled articles: {sorted(missing)[:5]}")
    df = df.copy()
    hit = df["lid"].isin(new.index)
    for col in ("label", "reason"):
        df.loc[hit, col] = df.loc[hit, "lid"].map(new[col])
    scores = df["lid"].map(new["feel_good"])
    df["feel_good"] = df["feel_good"].astype("Float64").fillna(scores).astype("Int64")
    df.loc[hit | (df["sample"] == "eval_blind2"), "labeled_on"] = RECHECKED_ON
    unscored = (df["label"] == "good") & df["feel_good"].isna()
    if unscored.any():
        raise ValueError(f"{int(unscored.sum())} good articles have no feel-good score")
    return df


def stratum_of(blocked: bool, tone: float) -> str:
    if blocked:
        return "blocked_tone1" if tone >= 1 else "blocked_low"
    if tone >= 3:
        return "open_tone3"
    return "open_tone1" if tone >= 1 else "open_low"


def build() -> pd.DataFrame:
    r1 = pd.read_parquet(RAW / "label_sample_ordered.parquet").merge(
        read_labels("l[0-9]*.txt"), on="lid", validate="1:1"
    )
    r1["sample"] = "round1"
    r2 = pd.read_parquet(RAW / "label_round2_ordered.parquet").merge(
        read_labels("r2_l*.txt"), on="lid", validate="1:1"
    )
    r2["sample"] = "round2"
    r2["stratum"] = [stratum_of(b, t) for b, t in zip(r2["blocked"], r2["tone"], strict=True)]

    bands = json.loads((RAW / "round1_bands.json").read_text())
    band_rate = {k: v["sampled"] / v["size"] for k, v in bands["bands"].items()}
    sizes = r1.groupby("stratum")["stratum_size"].first().to_dict()
    r1_rate = {k: n / sizes[k] for k, (_, n) in STRATA.items()}

    r1["band"] = r1["record_id"].map(bands["round1_band"])
    r3 = pd.read_parquet(RAW / "label_round3_ordered.parquet").merge(
        read_labels("r3_l*.txt"), on="lid", validate="1:1"
    )
    r3["sample"] = "round3"
    r3["stratum"] = [stratum_of(b, t) for b, t in zip(r3["blocked"], r3["tone"], strict=True)]
    df = pd.concat([r1, r2, r3], ignore_index=True)

    frames = json.loads((RAW / "round3_frames.json").read_text())
    frame_rate = {k: v["sampled"] / v["size"] for k, v in frames["sizes"].items()}
    member = frames["membership"]
    r3_chance = df["record_id"].map(lambda rid: sum(frame_rate[f] for f in member.get(rid, [])))
    df["frames"] = df["record_id"].map(lambda rid: "|".join(member.get(rid, [])))
    chance = df["stratum"].map(r1_rate) + df["band"].map(band_rate).fillna(0.0) + r3_chance
    df["weight"] = 1.0 / chance

    for n in ("", "2"):
        ev_path = RAW / f"label_eval{n}_ordered.parquet"
        if ev_path.exists() and list((RAW / "lab").glob(f"ev{n}_l*.txt")):
            labels = read_labels(f"ev{n}_l*.txt")
            ev = pd.read_parquet(ev_path).merge(labels, on="lid", validate="1:1")
            ev["sample"] = f"eval_blind{n}"
            ev["weight"] = 1.0
            df = pd.concat([df, ev], ignore_index=True)

    df["theme_flags"] = df["themes"].map(lambda t: "|".join(theme_flags(list(t))))
    df["blocked_theme"] = df["themes"].map(lambda t: has_blocked_theme(list(t)))
    df["positive_theme"] = df["themes"].map(lambda t: has_positive_theme(list(t)))
    df["labeled_on"] = LABELED_ON
    df = apply_recheck(df)
    df["published_at"] = pd.to_datetime(df["published_at"], utc=True)
    df = df.sort_values(["sample", "lid"]).reset_index(drop=True)

    DESC_OUT.parent.mkdir(parents=True, exist_ok=True)
    df[["url", "description"]].dropna().drop_duplicates("url").to_parquet(DESC_OUT)
    cols = [
        "lid",
        "sample",
        "record_id",
        "published_at",
        "outlet",
        "url",
        "title",
        "label",
        "reason",
        "feel_good",
        "labeled_on",
        "tone",
        "positive",
        "negative",
        "polarity",
        "theme_flags",
        "blocked_theme",
        "positive_theme",
        "stratum",
        "band",
        "frames",
        "weight",
        "eval_methods",
    ]
    if "eval_methods" not in df:
        df["eval_methods"] = None
    out = df[cols].copy()
    out["published_at"] = out["published_at"].dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(OUT, index=False, float_format="%.6g")
    return out


def main() -> int:
    out = build()
    print(out.groupby(["sample", "label"]).size().unstack(fill_value=0))
    w = out[~out["sample"].str.startswith("eval_blind")]
    known = w[w["label"] != "unsure"]
    rate = (known["weight"] * (known["label"] == "good")).sum() / known["weight"].sum()
    print(f"weighted good rate across the stream: {rate:.2%}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
