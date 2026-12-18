"""The update review queue, for the scheduled reviewer (or the admin) to work through.

The pipeline proposes updates; each one waits here until it is approved or rejected. A
reviewer compares the update's articles with the story's earlier headlines and asks one
question: does this report a new development, or the same news again (a copy, a rewrite, a
local share of the same gift, a re-report days later)? Only approved updates are shown and
pushed. Unreviewed proposals expire after a day (daily job).

    python -m pipeline.jobs.review_queue list [--limit 20]
    python -m pipeline.jobs.review_queue approve UPDATE_ID --note "Campus opened (was planned)"
    python -m pipeline.jobs.review_queue reject UPDATE_ID --note "Same gift, local share"
"""

from __future__ import annotations

import argparse
import json
import sys

from pipeline.config import load_settings
from pipeline.db import Supabase

NOTE_MAX = 300


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="command", required=True)
    ls = sub.add_parser("list", help="pending updates, oldest first, as JSON")
    ls.add_argument("--limit", type=int, default=20)
    for name in ("approve", "reject"):
        p = sub.add_parser(name)
        p.add_argument("update_id", type=int)
        p.add_argument("--note", required=True, help="one line: why")
    args = ap.parse_args(argv)

    db = Supabase(load_settings(["SUPABASE_URL", "SUPABASE_SECRET_KEY"]))
    if args.command == "list":
        rows = db.rpc("update_review_queue", p_limit=args.limit)
        print(json.dumps(rows, indent=1, ensure_ascii=False))
        return 0
    ok = db.rpc(
        "review_update",
        p_update_id=args.update_id,
        p_approve=args.command == "approve",
        p_note=args.note.strip()[:NOTE_MAX],
    )
    if not ok:
        print(f"update {args.update_id} is not pending (already decided, expired or missing)")
        return 1
    print(f"update {args.update_id} {args.command}d")
    return 0


if __name__ == "__main__":
    sys.exit(main())
