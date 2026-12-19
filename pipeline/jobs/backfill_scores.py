"""Fill in what older stories are missing: a topic, and the feel-good score of their articles.

Stories saved before the topic model or the feel-good filter existed have neither. This writes
only empty fields, so running it again changes nothing and topics set by a reviewer stay.

    python -m pipeline.jobs.backfill_scores --dry-run
    python -m pipeline.jobs.backfill_scores
"""

from __future__ import annotations

import argparse
import logging
import sys

from pipeline.config import load_settings
from pipeline.db import Supabase
from pipeline.models.embed import article_text, embed
from pipeline.models.good_news import active_model
from pipeline.models.topics import active_topic_model

log = logging.getLogger("pipeline.backfill")
PAGE = 1000


def pages(db: Supabase, table: str, **params: str) -> list[dict]:
    rows: list[dict] = []
    while True:
        got = db.select(table, **params, order="id", limit=str(PAGE), offset=str(len(rows)))
        rows += got
        if len(got) < PAGE:
            return rows


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    model, topics = active_model(), active_topic_model()
    db = Supabase(load_settings())
    articles = pages(
        db,
        "articles",
        select="id,title,description,story_id,feel_good_score",
        story_id="not.is.null",
    )
    untopiced = {r["id"] for r in pages(db, "stories", select="id", category="is.null")}
    first: dict[int, int] = {}
    for a in articles:
        first.setdefault(a["story_id"], a["id"])
    todo = [
        a
        for a in articles
        if a["feel_good_score"] is None
        or (a["story_id"] in untopiced and first[a["story_id"]] == a["id"])
    ]
    if not todo:
        log.info("nothing to fill in")
        return 0
    emb = embed([article_text(a["title"], a["description"]) for a in todo], model.embedding_model)
    feel = model.feel_good(emb) if model.feel_coef is not None else [None] * len(todo)
    found = topics.topics_for(emb) if topics else [None] * len(todo)

    scores = given = 0
    for a, f, topic in zip(todo, feel, found, strict=True):
        if a["feel_good_score"] is None and f is not None:
            scores += 1
            if not args.dry_run:
                db.update(
                    "articles",
                    {"feel_good_score": round(float(f), 4)},
                    id=f"eq.{a['id']}",
                    feel_good_score="is.null",
                )
        if topic and a["story_id"] in untopiced and first[a["story_id"]] == a["id"]:
            given += 1
            if not args.dry_run:
                db.update(
                    "stories", {"category": topic}, id=f"eq.{a['story_id']}", category="is.null"
                )
    verb = "would fill" if args.dry_run else "filled"
    log.info("%s %d feel-good scores and %d topics", verb, scores, given)
    return 0


if __name__ == "__main__":
    sys.exit(main())
