"""Draw the stratified sample of articles to label, and fetch their preview descriptions.

Strata are defined by GDELT tone and by whether stage 1's blocklists would drop the article.
Sampling the rejected strata too lets the report estimate how much good news stage 1 loses.
Each row keeps its stratum size so estimates can be weighted back to the whole stream.

    python -m pipeline.jobs.label_sample --pool data/raw/pool.parquet \
        --out data/raw/label_sample.parquet
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import duckdb
import pandas as pd

from pipeline.fetch.filters import BLOCKED_OUTLETS, BLOCKED_THEME_PREFIXES, title_key
from pipeline.fetch.previews import PreviewFetcher

STRATA = {
    # name: (SQL condition, sample size)
    "open_tone3": ("not blocked and tone >= 3", 700),
    "open_tone1": ("not blocked and tone >= 1 and tone < 3", 450),
    "open_low": ("not blocked and tone < 1", 150),
    "blocked_tone1": ("blocked and tone >= 1", 150),
    "blocked_low": ("blocked and tone < 1", 50),
}


def blocked_sql() -> str:
    alts = "|".join(BLOCKED_THEME_PREFIXES)
    outlets = ", ".join(f"'{o}'" for o in sorted(BLOCKED_OUTLETS))
    return (
        f"(regexp_matches(' ' || array_to_string(themes, ' '), ' ({alts})') "
        f"or outlet in ({outlets}))"
    )


def draw(pool: Path, seed: int = 7) -> pd.DataFrame:
    con = duckdb.connect()
    con.execute("set memory_limit = '3GB'")
    con.execute(f"""
        create view base as
        select record_id, published_at, outlet, url, title, tone, positive, negative, polarity,
               word_count, themes, country_counts, places, organizations,
               {blocked_sql()} as blocked,
               lower(regexp_replace(title, '[^A-Za-z0-9]+', ' ', 'g')) as tkey
        from read_parquet('{pool}')
        where tone is not null
    """)
    con.execute("""
        create table dedup as
        select * exclude (rn) from (
            select *, row_number() over (partition by tkey order by published_at) as rn
            from base
        ) where rn = 1
    """)
    total = con.execute("select count(*) from base").fetchone()[0]
    kept = con.execute("select count(*) from dedup").fetchone()[0]
    print(f"pool {total} records, {kept} after removing repeated titles")
    frames = []
    for name, (cond, n) in STRATA.items():
        size = con.execute(f"select count(*) from dedup where {cond}").fetchone()[0]
        df = con.execute(
            f"select * from dedup where {cond} order by hash(record_id || '{seed}') limit {n}"
        ).df()
        df["stratum"] = name
        df["stratum_size"] = size
        frames.append(df)
        print(f"{name}: {size} in pool, sampled {len(df)}")
    out = pd.concat(frames, ignore_index=True)
    # Second pass with the same title key the pipeline uses.
    out["k"] = out["title"].map(title_key)
    out = out.drop_duplicates("k").drop(columns=["k", "tkey"])
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pool", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args(argv)

    df = draw(args.pool)
    fetcher = PreviewFetcher(per_outlet_limit=40, workers=24)
    desc = fetcher.fetch_many(df["url"].tolist())
    df["description"] = df["url"].map(desc)
    print(f"descriptions found for {df['description'].notna().sum()} of {len(df)}")
    df.to_parquet(args.out, compression="zstd")
    return 0


if __name__ == "__main__":
    sys.exit(main())
