"""Tell readers that a story they follow has moved.

Runs after every pipeline run. The database decides who is due what (push_due: approved news only,
quiet hours, the daily limit and one a day for a story); this job sends it and writes down what
arrived, one message at a time, so a crash repeats at most one.

    python -m pipeline.jobs.notify
    python -m pipeline.jobs.notify --dry-run   # show what would be sent

Without VAPID_PRIVATE_KEY it does nothing: `python -m pipeline.jobs.push_key` makes the key.
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from collections import Counter
from collections.abc import Callable
from datetime import UTC, datetime

import requests

from pipeline.config import load_settings
from pipeline.db import Supabase
from pipeline.notify import push

log = logging.getLogger("pipeline.notify")
KEY_NAME = "push_public_key"
MAX_FAILURES = 20  # in a row: something is wrong on our side or theirs, so stop and try later


def share_public_key(db: Supabase, public: str) -> None:
    """The site offers notifications only once this is there, and signs up phones with it."""
    known = db.select("pipeline_state", key=f"eq.{KEY_NAME}", select="value")
    if known and known[0]["value"] == public:
        return
    db.insert(
        "pipeline_state",
        {"key": KEY_NAME, "value": public, "updated_at": datetime.now(UTC).isoformat()},
        on_conflict="key",
        returning=False,
    )
    log.info("published the public key for notifications")


def warm(story_ids: set[int], session: requests.Session) -> None:
    """Open each story page once. The site may keep a page for a few minutes, and a reader who taps
    the notification should find the news in it."""
    for sid in story_ids:
        try:
            session.get(f"{push.SITE}/story/{sid}", timeout=10)
        except requests.RequestException:
            log.info("could not refresh the page of story %d", sid)


def deliver(db: Supabase, rows: list[dict], send: Callable[[dict], push.Outcome]) -> dict:
    counts: Counter[str] = Counter()
    statuses: Counter[str] = Counter()
    gone: set[int] = set()
    in_a_row = 0
    for row in rows:
        if row["device_id"] in gone:
            continue
        outcome = send(row)
        counts[outcome.result] += 1
        if outcome.result == "failed":
            statuses[str(outcome.status or "no answer")] += 1
            in_a_row += 1
            if in_a_row >= MAX_FAILURES:
                log.warning("stopped after %d failures in a row", in_a_row)
                break
            continue
        in_a_row = 0
        if outcome.result == "gone":
            gone.add(row["device_id"])
            db.rpc("push_gone", p_device_id=row["device_id"])
        else:
            db.rpc(
                "push_sent",
                p_device_id=row["device_id"],
                p_story_id=row["story_id"],
                p_through=row["through"],
            )
    return {
        "due": len(rows),
        "sent": counts["sent"],
        "gone": counts["gone"],
        "failed": counts["failed"],
        "failures": dict(statuses),
    }


def run(dry_run: bool = False) -> dict:
    settings = load_settings(["SUPABASE_URL", "SUPABASE_SECRET_KEY"])
    if settings.vapid_private_key is None:
        return {"skipped": "VAPID_PRIVATE_KEY is not set"}
    db = Supabase(settings)
    key = push.signer(settings.vapid_private_key)
    if not dry_run:
        share_public_key(db, push.public_key(key))
    rows = db.rpc("push_due")
    if dry_run or not rows:
        shown = [push.message(r)["notification"] for r in rows[:20]]
        return {"due": len(rows), "messages": shown} if dry_run else {"due": 0}
    started = datetime.now(UTC).isoformat()
    session = requests.Session()
    warm({r["story_id"] for r in rows}, session)
    result = deliver(db, rows, lambda row: push.send(row, key, session))
    db.insert(
        "pipeline_runs",
        {
            "job": "notify",
            "started_at": started,
            "finished_at": datetime.now(UTC).isoformat(),
            "status": "failed" if result["failed"] and not result["sent"] else "succeeded",
            "notifications_sent": result["sent"],
            "details": result,
        },
        returning=False,
    )
    return result


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    print(json.dumps(run(args.dry_run), indent=1, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
