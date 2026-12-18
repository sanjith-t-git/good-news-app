"""Draw article pairs for tuning story grouping.

Uses every stage 1 survivor in the held-out week that the good-news model scored at 0.5 or
more (pipeline/jobs/label_eval.py saves the scores), a contiguous stream like the one the live
pipeline groups. Each article is embedded with the grouping model, and pairs are drawn:

- near pairs: each article with its three most similar others, if the cosine is >= NEAR_MIN
- far pairs: pairs with cosine between FAR_MIN and NEAR_MIN, to check that the threshold is
  not set too high

Pairs are then sampled by cosine band (all of the most similar band, fewer of the bands where
almost every pair is two different stories), and each keeps weight 1 / sampling rate so recall
can be estimated for the whole set.

    python -m pipeline.jobs.label_pairs
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from pipeline.fetch.filters import story_country
from pipeline.models.embed import GROUPING, article_text, embed
from pipeline.models.grouping import _specific

RAW = Path(__file__).resolve().parents[2] / "data" / "raw"
MIN_SCORE = 0.5
NEAR_MIN, FAR_MIN = 0.6, 0.45
FAR_SAMPLE = 80
# cosine band lower edge -> how many pairs to label from it (None: all)
BANDS = {0.75: None, 0.70: 150, 0.60: 100, 0.0: 40}


def load_articles() -> tuple[pd.DataFrame, np.ndarray]:
    df = pd.read_parquet(RAW / "eval_scored.parquet")
    df = df[df["p"] >= MIN_SCORE].reset_index(drop=True)
    desc = pd.read_parquet(RAW / "eval_descriptions.parquet").set_index("url")["description"]
    df["description"] = df["url"].map(desc)
    df["country"] = [
        story_country(json.loads(c) if isinstance(c, str) else dict(c), o)
        for c, o in zip(df["country_counts"], df["outlet"], strict=True)
    ]
    texts = [
        article_text(t, d if isinstance(d, str) else None)
        for t, d in zip(df["title"], df["description"], strict=True)
    ]
    return df, embed(texts, model=GROUPING)


def pair_features(df: pd.DataFrame, i: int, j: int) -> dict:
    a, b = df.iloc[i], df.iloc[j]
    places = _specific(n.lower() for n in a["places"]) & _specific(n.lower() for n in b["places"])
    orgs = _specific(n.lower() for n in a["organizations"]) & _specific(
        n.lower() for n in b["organizations"]
    )
    return {
        "same_country": bool(a["country"] and a["country"] == b["country"]),
        "shared_place": bool(places),
        "shared_org": bool(orgs),
    }


def main() -> int:
    df, emb = load_articles()
    sims = emb @ emb.T
    np.fill_diagonal(sims, -1)
    pairs: dict[tuple[int, int], str] = {}
    for i in range(len(df)):
        for j in np.argsort(-sims[i])[:3]:
            if sims[i, j] >= NEAR_MIN:
                pairs[(min(i, int(j)), max(i, int(j)))] = "near"
    iu = np.triu_indices(len(df), 1)
    band = np.flatnonzero((sims[iu] >= FAR_MIN) & (sims[iu] < NEAR_MIN))
    rng = np.random.default_rng(5)
    for k in rng.choice(band, size=min(FAR_SAMPLE, len(band)), replace=False):
        pairs.setdefault((int(iu[0][k]), int(iu[1][k])), "far")

    rows = []
    for (i, j), kind in pairs.items():
        rows.append(
            {
                "url_a": df.at[i, "url"],
                "url_b": df.at[j, "url"],
                "title_a": df.at[i, "title"],
                "title_b": df.at[j, "title"],
                "country_a": df.at[i, "country"],
                "country_b": df.at[j, "country"],
                "cosine": round(float(sims[i, j]), 4),
                "kind": kind,
                **pair_features(df, i, j),
            }
        )
    allp = pd.DataFrame(rows)
    edges = sorted(BANDS)
    allp["band"] = [max(e for e in edges if c >= e) for c in allp["cosine"]]
    parts = []
    for edge, n in BANDS.items():
        grp = allp[allp["band"] == edge]
        take = grp if n is None or n >= len(grp) else grp.sample(n, random_state=11)
        parts.append(take.assign(weight=len(grp) / max(len(take), 1)))
    out = pd.concat(parts).sample(frac=1, random_state=3).reset_index(drop=True)
    out.insert(0, "pid", range(1, len(out) + 1))
    out.to_parquet(RAW / "pairs_unlabeled.parquet")
    with open(RAW / "lab" / "pairs.txt", "w") as f:
        for r in out.itertuples():
            f.write(
                f"{r.pid}|{r.title_a[:110]} [{r.country_a}]|{r.title_b[:110]} [{r.country_b}]\n"
            )
    print(f"{len(df)} articles, {len(out)} pairs ({(out['kind'] == 'near').sum()} near)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
