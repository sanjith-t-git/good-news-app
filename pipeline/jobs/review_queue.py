"""The update review queue, for the scheduled reviewer (or the admin) to work through.

The pipeline proposes updates; each one waits here until it is approved or rejected. A
reviewer compares the update's articles with the story's earlier headlines and decides whether
it reports a new development (docs/update-review-guide.md). Only approved updates are shown and
pushed. Unreviewed proposals expire after a day (daily job).

    python -m pipeline.jobs.review_queue list [--limit 20]
    python -m pipeline.jobs.review_queue approve UPDATE_ID --note "Campus opened (was planned)"
    python -m pipeline.jobs.review_queue reject UPDATE_ID --note "Same gift, local share"

Grouping, checked before updates: recent one-article stories with their nearest earlier stories.

    python -m pipeline.jobs.review_queue groups [--limit 20]
    python -m pipeline.jobs.review_queue move ARTICLE_ID STORY_ID --note "Same clinic project"
    python -m pipeline.jobs.review_queue keep STORY_ID

Then recent joins: articles the pipeline added to an existing story, with its headlines.

    python -m pipeline.jobs.review_queue joins [--limit 20]
    python -m pipeline.jobs.review_queue fine ARTICLE_ID
    python -m pipeline.jobs.review_queue split ARTICLE_ID --note "Ocala branch, not Augusta"

How each story stands, after updates: new stories nobody has judged, and stories with an update
approved since. A single finished report is complete (no Follow button on the site); a story
with a next step is open, with one line on what to watch for; an open story whose update
brought the ending is resolved.

    python -m pipeline.jobs.review_queue outlook [--limit 20]
    python -m pipeline.jobs.review_queue complete STORY_ID
    python -m pipeline.jobs.review_queue open STORY_ID --watch "Whether the kettles reach $250,000"
    python -m pipeline.jobs.review_queue resolved STORY_ID

Science and health picks, checked after updates: likely advances, health and medicine first.

    python -m pipeline.jobs.review_queue science [--limit 20]
    python -m pipeline.jobs.review_queue advance ID --kind health --note "New bowel cancer test"
    python -m pipeline.jobs.review_queue skip ID --note "Product launch"

Story texts, written last: stories waiting for "The story so far" on their page. The text comes
from standard input, so that the shell leaves amounts like $5,000 alone. The country the story
happens in is saved with it, as a two-letter code, "none" when it belongs to no single country, or
"unsure" to leave the pipeline's choice as it is.

    python -m pipeline.jobs.review_queue texts [--limit 20]
    python -m pipeline.jobs.review_queue write STORY_ID --country US <<'END_OF_TEXT'
    python -m pipeline.jobs.review_queue notext STORY_ID

Access: with REVIEWER_TOKEN set (plus SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY) it uses the
reviewer token, which can only list and decide these queues. This is how the scheduled reviewer
runs. Without it, it uses SUPABASE_SECRET_KEY (the admin's own machine).
"""

from __future__ import annotations

import argparse
import json
import re
import sys

from pipeline.config import load_settings
from pipeline.db import Supabase
from pipeline.fetch.countries import ISO_REGION

NOTE_MAX = 300
KINDS = {"health": "health_medicine", "science": "science_space"}


def tidy(text: str) -> str:
    """Paragraphs split by one blank line, each on a single line."""
    parts = re.split(r"\n\s*\n", text.replace("\r\n", "\n"))
    return "\n\n".join(p for p in (" ".join(part.split()) for part in parts) if p)


UNSURE = "UNSURE"


def country_code(value: str) -> str | None:
    code = value.strip().upper()
    if code == UNSURE:
        return UNSURE
    if code == "NONE":
        return None
    code = {"UK": "GB"}.get(code, code)
    if code not in ISO_REGION:
        raise argparse.ArgumentTypeError(
            f"{value!r} is not a two-letter country code, 'none' or 'unsure'"
        )
    return code


class Queue:
    def __init__(self) -> None:
        s = load_settings(["SUPABASE_URL"])
        self.token = s.reviewer_token
        if self.token:
            self.db = Supabase(s, public=True)
        else:
            self.db = Supabase(load_settings(["SUPABASE_URL", "SUPABASE_SECRET_KEY"]))

    def pending(self, limit: int) -> list[dict]:
        if self.token:
            return self.db.rpc("reviewer_queue", p_token=self.token, p_limit=limit)
        return self.db.rpc("update_review_queue", p_limit=limit)

    def call(self, name: str, **args):
        """A queue function; with a token, its token-checked version."""
        if self.token:
            return self.db.rpc(f"reviewer_{name}", p_token=self.token, **args)
        return self.db.rpc(name, **args)

    def decide(self, update_id: int, approve: bool, note: str) -> bool:
        note = " ".join(note.split())[:NOTE_MAX]
        if not note:
            raise SystemExit("a note is required")
        if self.token:
            return self.db.rpc(
                "reviewer_decide",
                p_token=self.token,
                p_update_id=update_id,
                p_approve=approve,
                p_note=note,
            )
        return self.db.rpc("review_update", p_update_id=update_id, p_approve=approve, p_note=note)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="command", required=True)
    ls = sub.add_parser("list", help="pending updates, oldest first, as JSON")
    ls.add_argument("--limit", type=int, default=20)
    gs = sub.add_parser("groups", help="one-article stories to check, as JSON")
    gs.add_argument("--limit", type=int, default=20)
    mv = sub.add_parser("move", help="move a one-article story's article into another story")
    mv.add_argument("article_id", type=int)
    mv.add_argument("story_id", type=int)
    mv.add_argument("--note", required=True, help="one line: why it is the same story")
    kp = sub.add_parser("keep", help="leave a one-article story as its own story")
    kp.add_argument("story_id", type=int)
    jn = sub.add_parser("joins", help="recent joins to existing stories to check, as JSON")
    jn.add_argument("--limit", type=int, default=20)
    fn = sub.add_parser("fine", help="the article belongs in its story")
    fn.add_argument("article_id", type=int)
    sp = sub.add_parser("split", help="take a wrongly joined article into a story of its own")
    sp.add_argument("article_id", type=int)
    sp.add_argument("--note", required=True, help="one line: why it is a different story")
    ol = sub.add_parser("outlook", help="stories to judge as complete or open, as JSON")
    ol.add_argument("--limit", type=int, default=20)
    cp = sub.add_parser("complete", help="the report is the whole story: nothing to follow")
    cp.add_argument("story_id", type=int)
    op = sub.add_parser("open", help="something is still to happen")
    op.add_argument("story_id", type=int)
    op.add_argument("--watch", required=True, help="one line: what to watch for")
    rs = sub.add_parser("resolved", help="an approved update brought the ending")
    rs.add_argument("story_id", type=int)
    sc = sub.add_parser("science", help="science and health picks to check, as JSON")
    sc.add_argument("--limit", type=int, default=20)
    ad = sub.add_parser("advance", help="show a science or health pick in the app")
    ad.add_argument("candidate_id", type=int)
    ad.add_argument("--kind", choices=list(KINDS), required=True)
    ad.add_argument("--note", required=True, help="one line: what the advance is")
    sk = sub.add_parser("skip", help="leave a science or health pick out")
    sk.add_argument("candidate_id", type=int)
    sk.add_argument("--note", required=True, help="one line: why it is not an advance")
    tx = sub.add_parser("texts", help="stories waiting for a text, warmest first, as JSON")
    tx.add_argument("--limit", type=int, default=20)
    wr = sub.add_parser("write", help="save a story's text, read from standard input")
    wr.add_argument("story_id", type=int)
    wr.add_argument(
        "--country",
        type=country_code,
        required=True,
        help="where the story happens: a two-letter code such as US or GB, none or unsure",
    )
    nt = sub.add_parser("notext", help="leave a story without a new text")
    nt.add_argument("story_id", type=int)
    for name in ("approve", "reject"):
        p = sub.add_parser(name)
        p.add_argument("update_id", type=int)
        p.add_argument("--note", required=True, help="one line: why")
    args = ap.parse_args(argv)

    q = Queue()
    if args.command == "list":
        print(json.dumps(q.pending(args.limit), indent=1, ensure_ascii=False))
        return 0
    if args.command == "groups":
        rows = q.call("grouping_queue", p_hours=36, p_limit=args.limit)
        print(json.dumps(rows, indent=1, ensure_ascii=False))
        return 0
    if args.command == "move":
        note = " ".join(args.note.split())[:NOTE_MAX]
        r = q.call(
            "move_article", p_article_id=args.article_id, p_to_story=args.story_id, p_note=note
        )
        print(json.dumps(r))
        return 0 if r.get("moved") else 1
    if args.command == "keep":
        ok = q.call("keep_story", p_story_id=args.story_id)
        print(f"story {args.story_id} kept" if ok else f"story {args.story_id} was already checked")
        return 0
    if args.command == "joins":
        rows = q.call("join_queue", p_hours=36, p_limit=args.limit)
        print(json.dumps(rows, indent=1, ensure_ascii=False))
        return 0
    if args.command == "fine":
        ok = q.call("confirm_join", p_article_id=args.article_id)
        print(f"article {args.article_id} {'confirmed' if ok else 'was already checked'}")
        return 0
    if args.command == "split":
        note = " ".join(args.note.split())[:NOTE_MAX]
        r = q.call("split_article", p_article_id=args.article_id, p_note=note)
        print(json.dumps(r))
        return 0 if r.get("split") else 1
    if args.command == "outlook":
        print(json.dumps(q.call("outlook_queue", p_limit=args.limit), indent=1, ensure_ascii=False))
        return 0
    if args.command in ("complete", "open", "resolved"):
        watch = " ".join(args.watch.split()) if args.command == "open" else None
        ok = q.call("set_outlook", p_story_id=args.story_id, p_outlook=args.command, p_note=watch)
        print(f"story {args.story_id} {args.command if ok else 'is not waiting to be judged'}")
        return 0 if ok else 1
    if args.command == "science":
        rows = q.call("science_queue", p_limit=args.limit)
        print(json.dumps(rows, indent=1, ensure_ascii=False))
        return 0
    if args.command in ("advance", "skip"):
        ok = q.call(
            "decide_science",
            p_candidate_id=args.candidate_id,
            p_category=KINDS[args.kind] if args.command == "advance" else None,
            p_note=" ".join(args.note.split())[:NOTE_MAX],
        )
        done = "approved" if args.command == "advance" else "skipped"
        print(f"pick {args.candidate_id} {done if ok else 'is not pending'}")
        return 0 if ok else 1
    if args.command == "texts":
        print(json.dumps(q.call("context_queue", p_limit=args.limit), indent=1, ensure_ascii=False))
        return 0
    if args.command in ("write", "notext"):
        text = tidy(sys.stdin.read()) if args.command == "write" else None
        if text == "":
            raise SystemExit("no text on standard input")
        if text and args.country != UNSURE:
            # First, because a story with its text saved no longer waits and cannot change.
            q.call(
                "set_country",
                p_story_id=args.story_id,
                p_country=args.country,
                p_region=ISO_REGION[args.country] if args.country else None,
            )
        ok = q.call("set_context", p_story_id=args.story_id, p_text=text)
        done = "text saved" if text else "passed over"
        print(f"story {args.story_id} {done if ok else 'is not waiting for a text'}")
        return 0 if ok else 1
    if not q.decide(args.update_id, args.command == "approve", args.note):
        print(f"update {args.update_id} is not pending (already decided, expired or missing)")
        return 1
    print(f"update {args.update_id} {args.command}d")
    return 0


if __name__ == "__main__":
    sys.exit(main())
