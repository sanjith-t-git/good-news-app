"""Learn each outlet's home country from where its stories happen.

About a quarter of GDELT records carry no location, and most outlets use .com, so the country
code in the domain often says nothing. But an outlet's located articles show where it reports
from: wishtv.com writes about Indiana, vicnews.com about British Columbia. For every outlet with
enough located articles, the country of most of its stories becomes its home country, used as
the fallback when an article's own places are missing or weak.

Some outlets mostly report on other countries: news agencies, and sites like finanznachrichten.de
that carry press releases from everywhere. Their domain says little about a story, so outlets
whose country-code domain matches under half of their stories are listed as "wide" and get no home.

The map is tested on a time split: learned from the earlier weeks of the sample, then checked
against GDELT's own country on located articles from the last week.

    python -m pipeline.jobs.build_outlet_countries --pool data/raw/pool.parquet
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import pandas as pd

from pipeline.fetch.filters import domain_country, most_mentioned

OUT = Path(__file__).resolve().parents[1] / "fetch" / "outlet_countries.json"
MIN_ARTICLES = 8
MIN_SHARE = 0.7  # 83% agreement on the test week; 0.6 gave 80%, 0.8 gave 87% but filled far fewer

# Learned wrongly: GDELT files Panama City, Florida under Panama.
CORRECTIONS = {"wjhg.com": "US"}


def located(pool: pd.DataFrame) -> pd.DataFrame:
    """Articles with a GDELT location, and the country each would be filed under."""
    counts = pool["country_counts"].map(json.loads)
    df = pool.assign(counts=counts)[counts.map(bool)]
    # Ignore the outlet here, so the map learns from article locations alone.
    df = df.assign(country=[most_mentioned(c) for c in df["counts"]])
    return df[["outlet", "published_at", "country"]]


def learn(df: pd.DataFrame) -> dict[str, str]:
    g = df.groupby(["outlet", "country"]).size().rename("n").reset_index()
    tot = g.groupby("outlet")["n"].transform("sum")
    top = g.assign(share=g["n"] / tot, total=tot).sort_values("n").groupby("outlet").tail(1)
    keep = top[(top["total"] >= MIN_ARTICLES) & (top["share"] >= MIN_SHARE)]
    return dict(zip(keep["outlet"], keep["country"], strict=True))


def learn_wide(df: pd.DataFrame) -> list[str]:
    home = df["outlet"].map({o: domain_country(o) for o in df["outlet"].unique()})
    own = (df["country"] == home)[home.notna()].groupby(df["outlet"]).agg(["mean", "size"])
    return sorted(own[(own["size"] >= MIN_ARTICLES) & (own["mean"] < 0.5)].index)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pool", type=Path, required=True)
    args = ap.parse_args(argv)
    pool = pd.read_parquet(args.pool, columns=["outlet", "published_at", "country_counts"])
    df = located(pool)
    split = df["published_at"].max().normalize() - pd.Timedelta(days=7)

    # Time-split check: learn on the earlier weeks, test on the last week.
    early = learn(df[df["published_at"] < split])
    test = df[df["published_at"] >= split]
    covered = test[test["outlet"].isin(early)]
    agree = (covered["outlet"].map(early) == covered["country"]).mean()
    unlocated = pool[(pool["country_counts"] == "{}") & (pool["published_at"] >= split)]

    full = learn(df) | CORRECTIONS
    wide = learn_wide(df)
    report = {
        "outlets": len(full),
        "wide_outlets": len(wide),
        "min_articles": MIN_ARTICLES,
        "min_share": MIN_SHARE,
        "test_week_located_articles": int(len(test)),
        "test_share_covered": round(len(covered) / len(test), 3),
        "test_agreement_with_gdelt": round(float(agree), 3),
        "test_unlocated_articles": int(len(unlocated)),
        "test_unlocated_filled": round(float(unlocated["outlet"].isin(early).mean()), 3),
        "built_from_days": int((df["published_at"].max() - df["published_at"].min()).days) + 1,
    }
    OUT.write_text(
        json.dumps(
            {"report": report, "wide": wide, "outlets": dict(sorted(full.items()))}, indent=0
        )
    )
    print(json.dumps(report, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
