"""Download a sample of past GKG files into one Parquet file for labeling and model work.

Takes one file per hour (the :00 file) over the requested days, parses it, keeps the columns
the filter and model need, and deletes nothing on disk because the zip is never written.

    python -m pipeline.jobs.sample_history --end 20261217000000 --days 35 \
        --out data/raw/pool.parquet
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import timedelta
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq

from pipeline.fetch import gdelt

MIN_FREE_GB = 10


def hourly_stamps(end: str, days: int) -> list[str]:
    t_end = gdelt.parse_stamp(end)
    t = t_end - timedelta(days=days)
    out = []
    while t < t_end:
        out.append(gdelt.format_stamp(t))
        t += timedelta(hours=1)
    return out


def records_to_table(recs: list[gdelt.GkgRecord], stamp: str) -> pa.Table:
    return pa.table(
        {
            "file": [stamp] * len(recs),
            "record_id": [r.record_id for r in recs],
            "published_at": [r.published_at for r in recs],
            "outlet": [r.outlet for r in recs],
            "url": [r.url for r in recs],
            "title": [r.title for r in recs],
            "tone": [r.tone for r in recs],
            "positive": [r.positive for r in recs],
            "negative": [r.negative for r in recs],
            "polarity": [r.polarity for r in recs],
            "word_count": [r.word_count for r in recs],
            "themes": [r.themes for r in recs],
            "country_counts": [json.dumps(r.country_counts, sort_keys=True) for r in recs],
            "places": [r.places[:20] for r in recs],
            "organizations": [r.organizations[:20] for r in recs],
        }
    )


def fetch_one(stamp: str) -> tuple[str, pa.Table | None, str | None]:
    session = gdelt._session()
    for attempt in range(3):
        try:
            recs = gdelt.parse_file(gdelt.download(stamp, session))
            return stamp, records_to_table(recs, stamp), None
        except gdelt.FileNotReady:
            return stamp, None, "404"
        except Exception as exc:  # network hiccup: retry
            if attempt == 2:
                return stamp, None, repr(exc)[:200]
            time.sleep(2 * (attempt + 1))
    return stamp, None, "unreachable"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--end", required=True, help="UTC stamp, exclusive")
    ap.add_argument("--days", type=int, default=28)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--workers", type=int, default=6)
    args = ap.parse_args(argv)

    stamps = hourly_stamps(args.end, args.days)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    writer: pq.ParquetWriter | None = None
    done, failed, rows = 0, [], 0
    with ThreadPoolExecutor(args.workers) as pool:
        futures = [pool.submit(fetch_one, s) for s in stamps]
        for fut in as_completed(futures):
            stamp, table, err = fut.result()
            done += 1
            if err:
                failed.append((stamp, err))
            else:
                if writer is None:
                    writer = pq.ParquetWriter(args.out, table.schema, compression="zstd")
                writer.write_table(table)
                rows += table.num_rows
            if done % 24 == 0:
                free_gb = shutil.disk_usage(args.out.parent).free / 1e9
                print(f"{done}/{len(stamps)} files, {rows} rows, free {free_gb:.0f} GB", flush=True)
                if free_gb < MIN_FREE_GB:
                    print("free disk below 10 GB, stopping", flush=True)
                    pool.shutdown(cancel_futures=True)
                    break
    if writer:
        writer.close()
    print(f"done: {rows} rows from {done - len(failed)} files; failed {len(failed)}: {failed[:10]}")
    return 0 if rows else 1


if __name__ == "__main__":
    sys.exit(main())
