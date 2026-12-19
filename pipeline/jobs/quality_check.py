"""The numbers and samples for a quality check of the live app. Reads only, changes nothing.

Prints how the pipeline ran, what it stored and what the reviewer decided, and writes samples to
judge by hand into a folder that is not committed:

    stories.csv    random stories the site shows: is each one good, warm and well sorted?
    left_out.csv   headlines the model left out: was good news missed?
    decisions.csv  every reviewer decision with its note: was each one right?
    texts.csv      random "The story so far" texts: does each one match its article?

Each has an empty column for the answer.

    python -m pipeline.jobs.quality_check --since 2026-12-18T21:00
"""

from __future__ import annotations

import argparse
import csv
import json
import random
import sys
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

from pipeline.config import load_settings
from pipeline.db import Supabase
from pipeline.jobs.daily import health_summary

OUT = Path("data/raw/quality_check")
PAGE = 1000
EVERY_MIN = 15  # the pipeline is started this often


def rows(db: Supabase, table: str, select: str, **where: str) -> list[dict]:
    out: list[dict] = []
    while True:
        got = db.select(
            table, select=select, order="id", limit=str(PAGE), offset=str(len(out)), **where
        )
        out += got
        if len(got) < PAGE:
            return out


def when(value: str) -> datetime:
    return datetime.fromisoformat(value)


def run_report(runs: list[dict], since: datetime, now: datetime) -> dict:
    """Success among runs that started, plus starts that never came: a run that GitHub did not
    start leaves no row, so the success rate alone would hide it."""
    starts = sorted(when(r["started_at"]) for r in runs)
    edges = [since, *starts, now]
    gaps = [(b - a).total_seconds() / 60 for a, b in zip(edges, edges[1:], strict=False)]
    expected = max(1, int((now - since).total_seconds() // (EVERY_MIN * 60)))
    return {
        **health_summary(runs),
        "expected": expected,
        "started_share": round(min(1, len(runs) / expected), 3),
        "longest_gap_minutes": round(max(gaps)),
        "missing_files": sum(
            1 for r in runs for e in r["errors"] if e.get("error") == "not published"
        ),
    }


def story_report(stories: list[dict], hours: float) -> dict:
    n = len(stories) or 1
    return {
        "new_stories": len(stories),
        "per_day": round(len(stories) / hours * 24, 1),
        "topics": dict(Counter(s["category"] or "none" for s in stories).most_common()),
        "with_topic": round(sum(bool(s["category"]) for s in stories) / n, 3),
        "with_country": round(sum(bool(s["country"]) for s in stories) / n, 3),
        "with_text": round(sum(bool(s["context"]) for s in stories) / n, 3),
        "text_passed_over": round(
            sum(bool(s["context_checked_at"]) and not s["context"] for s in stories) / n, 3
        ),
        "text_not_reached": round(sum(not s["context_checked_at"] for s in stories) / n, 3),
    }


def save(name: str, columns: list[str], items: list[dict]) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / name, "w", newline="") as f:
        w = csv.DictWriter(f, [*columns, "ok", "comment"], extrasaction="ignore")
        w.writeheader()
        w.writerows(items)


def decisions(db: Supabase, since: str) -> list[dict]:
    out = [
        {"kind": "science", "id": c["id"], "decision": c["status"], "what": c["title"], **c}
        for c in rows(
            db,
            "science_candidates",
            "id,title,url,status,review_note",
            reviewed_at=f"gte.{since}",
            status="in.(approved,rejected)",
        )
    ]
    out += [
        {"kind": "update", "id": u["id"], "decision": u["review_status"], "what": u["update_text"]}
        | {"review_note": u["review_note"], "url": f"story {u['story_id']}"}
        for u in rows(
            db,
            "story_updates",
            "id,story_id,update_text,review_status,review_note",
            reviewed_at=f"gte.{since}",
            review_status="in.(approved,rejected)",
        )
    ]
    out += [
        {"kind": "move", "id": m["id"], "decision": f"into story {m['to_story']}"}
        | {"what": f"article {m['article_id']}", "review_note": m["note"], "url": ""}
        for m in rows(db, "grouping_moves", "id,article_id,to_story,note", moved_at=f"gte.{since}")
    ]
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--since", default="2026-12-18T21:00", help="UTC")
    ap.add_argument("--sample", type=int, default=50)
    args = ap.parse_args(argv)
    start = datetime.fromisoformat(args.since).replace(tzinfo=UTC)
    now, since = datetime.now(UTC), start.isoformat()
    hours = (now - start).total_seconds() / 3600
    db = Supabase(load_settings(["SUPABASE_URL", "SUPABASE_SECRET_KEY"]))
    rng = random.Random(0)

    runs = rows(
        db,
        "pipeline_runs",
        "id,started_at,status,articles_fetched,good_news,new_stories,updates,errors,details",
        job="eq.run",
        started_at=f"gte.{since}",
    )
    stories = rows(
        db,
        "stories",
        "id,title,category,country,context,context_checked_at,grouping_checked_at,"
        "articles(title,url,description,feel_good_score)",
        first_seen_at=f"gte.{since}",
    )
    decided = decisions(db, since)
    left = [x for r in runs for x in (r["details"] or {}).get("left_out", [])]
    for s in stories:
        first = s["articles"][0] if s["articles"] else {}
        s.update(url=first.get("url"), feel=first.get("feel_good_score"))

    report = {
        "hours": round(hours, 1),
        "pipeline": run_report(runs, start, now),
        "stories": story_report(stories, hours),
        "reviewer": {
            "grouping_checked": sum(bool(s["grouping_checked_at"]) for s in stories),
            "decisions": dict(Counter(f"{d['kind']} {d['decision'].split()[0]}" for d in decided)),
        },
        "left_out_recorded": len(left),
    }
    texts = [s for s in stories if s["context"]]
    pick = lambda items: rng.sample(items, min(args.sample, len(items)))  # noqa: E731
    save("stories.csv", ["id", "title", "category", "country", "feel", "url"], pick(stories))
    near = [x for x in left if x["pick"] == "near"]
    other = [x for x in left if x["pick"] == "random"]
    save("left_out.csv", ["pick", "title", "good", "feel", "url"], pick(near) + pick(other))
    save("decisions.csv", ["kind", "id", "decision", "what", "review_note", "url"], decided)
    save("texts.csv", ["id", "title", "context", "url"], pick(texts))
    (OUT / "report.json").write_text(json.dumps(report, indent=1))
    print(json.dumps(report, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
