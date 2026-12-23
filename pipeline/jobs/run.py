"""The live pipeline: new GDELT files in, scored good-news articles grouped into stories out.

Each run:
1. reads the last processed GDELT file from pipeline_state and lists the newer 15-minute files
   (oldest first; at most --max-files, and none started after --max-minutes, so one run
   catches up on several hours and a longer outage takes a few runs)
2. parses each file, removes duplicates and applies the stage 1 rule
3. fetches preview descriptions for the survivors and scores them with the active model
4. writes the good-news articles, embeds them for grouping and attaches each to the most
   similar active story that passes the merge guard, or starts a new story
5. scores each follow-up article for novelty, progress and resolution, and proposes a story
   update when the meaningful update rule says so (pipeline/models/tracking.py); proposals
   wait for review (pipeline/jobs/review_queue.py)
6. when the science route is on (artifacts/ACTIVE_SCIENCE), queues likely science and medical
   advances for the reviewer and publishes the ones approved since the last run
   (pipeline/models/science.py)
7. records the run in pipeline_runs and moves pipeline_state forward file by file, so a crash
   repeats at most one file (article URLs are unique, so a repeat adds nothing twice)

    python -m pipeline.jobs.run --max-files 4
    python -m pipeline.jobs.run --dry-run   # score only, write nothing
"""

from __future__ import annotations

import argparse
import json
import logging
import random
import sys
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np

from pipeline.config import load_settings
from pipeline.db import Supabase, parse_vector, vector_text
from pipeline.fetch import gdelt
from pipeline.fetch.countries import ISO_REGION
from pipeline.fetch.filters import (
    DEFAULT_RULE,
    clean_title,
    dedupe,
    is_sponsored,
    normalize_url,
    passes_stage1,
    story_country,
)
from pipeline.fetch.previews import PreviewFetcher
from pipeline.models.embed import GROUPING, article_text, embed
from pipeline.models.good_news import ARTIFACT_DIR, GoodNewsModel, active_model
from pipeline.models.grouping import StoryCandidate, choose_story, choose_title, headline_branch
from pipeline.models.science import (
    ScienceModel,
    active_science_model,
    is_health,
    pack,
    title_key,
    unpack,
)
from pipeline.models.topics import active_topic_model
from pipeline.models.tracking import (
    Earlier,
    RecentUpdate,
    StageModel,
    TrackingConfig,
    decide,
    update_text,
)

log = logging.getLogger("pipeline.run")
STATE_KEY = "last_gdelt_file"
GROUPING_CONFIG = Path(__file__).resolve().parents[1] / "models" / "grouping.json"
MISSING_AFTER = timedelta(hours=3)  # a file still missing this long after its time is skipped
TITLE_REFRESH_MAX = 30  # re-pick the story headline while a story has at most this many articles


@dataclass
class Scored:
    record: gdelt.GkgRecord
    title: str
    description: str | None
    probability: float
    embedding: np.ndarray  # the good-news model's embedding, reused by the stage models
    category: str | None = None  # set by the reviewer on science and health picks
    published: datetime | None = None  # by the article's own page

    @property
    def published_at(self) -> datetime:
        """When the article came out. GDELT's time is when it noticed the article, often hours
        later, so it only counts when the page doesn't say or gives a time still to come."""
        noticed = self.record.published_at
        return self.published if self.published and self.published <= noticed else noticed


@dataclass
class FileResult:
    stamp: str
    fetched: int = 0
    candidates: int = 0
    good: list[Scored] = field(default_factory=list)


def grouping_thresholds() -> tuple[float, float | None]:
    cfg = json.loads(GROUPING_CONFIG.read_text())
    entity = cfg.get("entity_threshold")
    return float(cfg["threshold"]), None if entity is None else float(entity)


def stage1(
    records: list[gdelt.GkgRecord], seen_urls: set[str], seen_titles: set[str]
) -> list[gdelt.GkgRecord]:
    """Remove duplicates (within the run, by URL and headline), then apply the stage 1 rule."""
    items = [{"url": r.url, "title": clean_title(r.title), "rec": r} for r in records]
    kept = dedupe(items, seen_urls, seen_titles)
    return [
        it["rec"]
        for it in kept
        if passes_stage1(
            it["rec"].tone, it["rec"].negative, it["rec"].themes, it["rec"].outlet, DEFAULT_RULE
        )
    ]


def score(
    records: list[gdelt.GkgRecord], model: GoodNewsModel, fetcher: PreviewFetcher
) -> list[Scored]:
    if not records:
        return []
    desc = fetcher.fetch_many([r.url for r in records])
    titles = [clean_title(r.title) for r in records]
    texts = [article_text(t, desc.get(r.url)) for t, r in zip(titles, records, strict=True)]
    embs = embed(texts, model=model.embedding_model)
    probs = model.predict_proba(embs)
    return [
        Scored(r, t, desc.get(r.url), float(p), e, published=fetcher.published.get(r.url))
        for r, t, p, e in zip(records, titles, probs, embs, strict=True)
    ]


def left_out(rest: list[Scored], model: GoodNewsModel, rng: random.Random) -> list[dict]:
    """A few of a file's headlines that were not shown: the three closest to being shown and two
    at random. Kept on the run's row, so that a quality check can look for missed good news."""
    if not rest:
        return []
    feel = model.feel_good(np.vstack([s.embedding for s in rest]))
    good = [s.probability >= model.threshold for s in rest]
    order = sorted(range(len(rest)), key=lambda i: (good[i], feel[i]), reverse=True)
    near, others = order[:3], order[3:]
    picks = [(i, "near") for i in near]
    picks += [(i, "random") for i in rng.sample(others, min(2, len(others)))]
    return [
        {
            "title": rest[i].title[:300],
            "url": rest[i].record.url,
            "good": round(rest[i].probability, 3),
            "feel": round(float(feel[i]), 3),
            "pick": why,
        }
        for i, why in picks
    ]


def queue_science(db: Supabase, scored: list[Scored], science: ScienceModel) -> int:
    """Put likely science and medical advances in the reviewer's queue. Known links and
    headlines are ignored by the database, whatever was decided about them."""
    if not scored:
        return 0
    scores = science.score(np.vstack([s.embedding for s in scored]))
    queued = 0
    for s, p in zip(scored, scores, strict=True):
        if p < science.cutoff:
            continue
        row = {
            "url": normalize_url(s.record.url),
            "title_key": title_key(s.title),
            "title": s.title[:500],
            "outlet": s.record.outlet,
            "description": s.description,
            "published_at": s.published_at.isoformat(),
            "science_score": round(float(p), 4),
            "is_health": is_health(s.title, s.description),
            "record": pack(s.record, s.probability),
        }
        # Two unique columns, so no on_conflict target: look the pick up first.
        known = db.select("science_candidates", url=f"eq.{row['url']}", select="id") or db.select(
            "science_candidates", title_key=f"eq.{row['title_key']}", select="id"
        )
        if not known:
            db.insert("science_candidates", row, returning=False)
            queued += 1
    return queued


def publish_science(db: Supabase, writer: StoryWriter, model: GoodNewsModel) -> int:
    """Write the picks the reviewer approved as articles, grouped into stories like the rest."""
    rows = db.select(
        "science_candidates",
        status="eq.approved",
        published_article_at="is.null",
        order="reviewed_at",
        limit="50",
        select="id,url,title,outlet,description,published_at,record,category",
    )
    if not rows:
        return 0
    embs = embed(
        [article_text(r["title"], r["description"]) for r in rows], model=model.embedding_model
    )
    written = 0
    for row, emb in zip(rows, embs, strict=True):
        record, probability = unpack(row)
        item = Scored(
            record, row["title"], row["description"], probability, emb, category=row["category"]
        )
        written += writer.write([item])
        now = datetime.now(UTC).isoformat()
        db.update("science_candidates", {"published_article_at": now}, id=f"eq.{row['id']}")
    return written


def _time(value: str | None) -> datetime:
    return datetime.fromisoformat(value) if value else datetime.now(UTC)


class StoryWriter:
    """Writes good-news articles and groups them into stories through the REST API."""

    def __init__(
        self,
        db: Supabase,
        model: GoodNewsModel,
        thresholds: tuple[float, float | None],
    ) -> None:
        self.db = db
        self.model = model
        self.threshold, self.entity_threshold = thresholds
        self.progress = StageModel.load(ARTIFACT_DIR / "progress.json")
        self.resolution = StageModel.load(ARTIFACT_DIR / "resolution.json")
        self.tracking = TrackingConfig.load()
        self.topics = active_topic_model()
        self.new_stories = 0
        self.updates = 0
        self.suggestions = 0

    def write(self, items: list[Scored]) -> int:
        if not items:
            return 0
        embs = embed([article_text(s.title, s.description) for s in items], model=GROUPING)
        written = 0
        for s, emb in zip(items, embs, strict=True):
            written += self._write_one(s, emb)
        return written

    def _write_one(self, s: Scored, emb: np.ndarray) -> int:
        r = s.record
        country = story_country(r.country_counts, r.outlet, s.title, s.description)
        progress = float(self.progress.predict_proba(s.embedding[None, :])[0])
        resolution = float(self.resolution.predict_proba(s.embedding[None, :])[0])
        # GDELT often misses a charity's branch that the headline names ("Racine Salvation
        # Army"); without it, branches in different towns can merge (grouping.different_branches).
        orgs = r.organizations[:20]
        branch = headline_branch(s.title)
        if branch and branch not in orgs:
            orgs = [*orgs[:19], branch]
        row = {
            "url": normalize_url(r.url),
            "outlet": r.outlet,
            "title": s.title[:500],
            "description": s.description,
            "published_at": s.published_at.isoformat(),
            "story_country": country,
            "gkg_record_id": r.record_id,
            "gdelt_tone": r.tone,
            "gdelt_positive": r.positive,
            "gdelt_negative": r.negative,
            "gdelt_polarity": r.polarity,
            "themes": r.themes[:60],
            "places": r.places[:20],
            "organizations": orgs,
            "good_news_score": round(s.probability, 4),
            "is_good_news": True,
            "model_version": self.model.version,
            "progress_score": round(progress, 4),
            "resolution_score": round(resolution, 4),
        }
        if self.model.feel_coef is not None:
            row["feel_good_score"] = round(float(self.model.feel_good(s.embedding[None, :])[0]), 4)
        inserted = self.db.insert("articles", row, on_conflict="url", ignore_duplicates=True)
        if not inserted:
            return 0  # already stored by an earlier run
        article_id = inserted[0]["id"]
        self.db.insert(
            "article_embeddings",
            {"article_id": article_id, "embedding": vector_text(emb)},
            returning=False,
        )
        category = s.category
        if category is None and self.topics is not None:
            category = self.topics.topics_for(s.embedding[None, :])[0]
        story_id, is_new = self._group(
            article_id, s.title, emb, country, r.places, orgs, resolution, category
        )
        self.db.update("articles", {"story_id": story_id}, id=f"eq.{article_id}")
        if not is_new:
            self._track(story_id, article_id, s, r, emb, progress, resolution)
        return 1

    def _track(
        self,
        sid: int,
        article_id: int,
        s: Scored,
        r: gdelt.GkgRecord,
        emb: np.ndarray,
        progress: float,
        resolution: float,
    ) -> None:
        """Novelty, the meaningful update rule and resolution suggestions for a follow-up."""
        cfg = self.tracking
        rows = self.db.rpc(
            "story_article_similarities",
            p_story_id=sid,
            query_embedding=vector_text(emb),
            p_exclude_article=article_id,
        )
        earlier = [
            Earlier(
                int(e["article_id"]),
                e["outlet"],
                _time(e["published_at"]),
                float(e["similarity"]),
                None if e["novelty"] is None else float(e["novelty"]),
                bool(e["in_update"]),
            )
            for e in rows
        ]
        published = s.published_at
        since = (published - timedelta(hours=cfg.window_hours)).isoformat()
        recent = [
            RecentUpdate(int(u["id"]), list(u["article_ids"]), _time(u["created_at"]))
            for u in self.db.select(
                "story_updates",
                story_id=f"eq.{sid}",
                created_at=f"gte.{since}",
                select="id,article_ids,created_at",
            )
        ]
        story = self.db.select(
            "stories",
            id=f"eq.{sid}",
            select="status,first_report_finished,resolution_score,resolution_suggested_at",
        )[0]
        d = decide(
            article_id,
            r.outlet,
            published,
            progress,
            resolution,
            earlier,
            recent,
            cfg,
            first_report_finished=bool(story["first_report_finished"]),
        )
        if d.novelty is not None:
            self.db.update("articles", {"novelty": round(d.novelty, 4)}, id=f"eq.{article_id}")
        now = datetime.now(UTC).isoformat()
        if d.attach_to_update is not None:
            u = next(u for u in recent if u.update_id == d.attach_to_update)
            ids = sorted(set(u.article_ids) | {article_id})
            self.db.update("story_updates", {"article_ids": ids}, id=f"eq.{u.update_id}")
            return
        if not d.meaningful:
            return
        text_title = s.title
        if d.text_from_article != article_id:
            lead = self.db.select("articles", id=f"eq.{d.text_from_article}", select="title")
            text_title = lead[0]["title"] if lead else s.title
        self.db.insert(
            "story_updates",
            {
                "story_id": sid,
                "article_ids": d.new_update_articles,
                "update_text": update_text(text_title),
            },
            returning=False,
        )
        self.updates += 1
        # The update waits for review; approving it moves the story's status and
        # last_update_at (review_update in the database).
        values: dict = {}
        if d.suggest_resolution:
            values["resolution_score"] = round(
                max(resolution, float(story["resolution_score"] or 0)), 4
            )
            if story["resolution_suggested_at"] is None:
                values["resolution_suggested_at"] = now
                self.suggestions += 1
        if values:
            self.db.update("stories", values, id=f"eq.{sid}")

    def _group(
        self,
        article_id: int,
        title: str,
        emb: np.ndarray,
        country: str | None,
        places: list[str],
        orgs: list[str],
        resolution: float,
        category: str | None = None,
    ) -> tuple[int, bool]:
        rows = self.db.rpc("match_active_stories", query_embedding=vector_text(emb), match_count=5)
        low = lambda xs: {x.lower() for x in xs}  # noqa: E731
        cands = [
            StoryCandidate(
                int(c["story_id"]),
                float(c["similarity"]),
                c["country"],
                low(c["places"] or []),
                low(c["organizations"] or []),
            )
            for c in rows
        ]
        sid = choose_story(
            country, low(places), low(orgs), cands, self.threshold, self.entity_threshold
        )
        now = datetime.now(UTC).isoformat()
        if sid is None:
            story = self.db.insert(
                "stories",
                {
                    "title": title[:300],
                    "country": country,
                    "region": ISO_REGION.get(country) if country else None,
                    "category": category,
                    "first_seen_at": now,
                    "last_update_at": now,
                    "last_article_at": now,
                    "first_report_finished": resolution >= self.tracking.resolution_min,
                },
            )[0]
            self.db.insert(
                "story_centroids",
                {"story_id": story["id"], "centroid": vector_text(emb)},
                returning=False,
            )
            self.new_stories += 1
            return int(story["id"]), True

        # The story's matching vector stays its first article's embedding (the anchor), so the
        # story cannot drift towards similar but separate events (grouping.py).
        count = next(int(c["article_count"]) for c in rows if int(c["story_id"]) == sid)
        # article_count is kept by a database trigger; last_update_at moves only on a
        # meaningful update (see _track).
        values = {"last_article_at": now}
        if count + 1 <= TITLE_REFRESH_MAX:
            values["title"] = self._best_title(sid, article_id, title, emb)
        self.db.update("stories", values, id=f"eq.{sid}")
        return sid, False

    def _best_title(self, sid: int, article_id: int, title: str, emb: np.ndarray) -> str:
        """The clearest headline: closest to the mean of the story's articles."""
        arts = self.db.select(
            "articles", story_id=f"eq.{sid}", select="id,title,article_embeddings(embedding)"
        )
        titles, vecs = [title], [emb]
        for a in arts:
            e = a.get("article_embeddings")
            e = e[0] if isinstance(e, list) else e
            if a["id"] != article_id and e:
                titles.append(a["title"])
                vecs.append(np.array(parse_vector(e["embedding"])))
        m = np.vstack(vecs)
        mean = m.mean(axis=0)
        return choose_title(titles, m, mean / max(float(np.linalg.norm(mean)), 1e-12))[:300]


def register_model(db: Supabase, model: GoodNewsModel) -> None:
    metrics_path = ARTIFACT_DIR / f"{model.version}.metrics.json"
    metrics = json.loads(metrics_path.read_text()) if metrics_path.exists() else {}
    blind = metrics.get("blind_eval", {}).get("model", {})
    test = metrics.get("test", {}).get("model", {})
    db.update("model_versions", {"active": False}, active="is.true", version=f"neq.{model.version}")
    db.insert(
        "model_versions",
        {
            "version": model.version,
            "training_size": model.meta.get("trained_on", 0),
            "test_precision": blind.get("precision"),
            "test_recall": test.get("recall"),
            "active": True,
        },
        on_conflict="version",
        returning=False,
    )


def run(max_files: int, dry_run: bool, max_minutes: float | None = None) -> dict:
    started = time.monotonic()
    model = active_model()
    fetcher = PreviewFetcher(per_outlet_limit=20, workers=16)
    db = None if dry_run else Supabase(load_settings(["SUPABASE_URL", "SUPABASE_SECRET_KEY"]))
    last = None
    if db:
        state = db.select("pipeline_state", key=f"eq.{STATE_KEY}", select="value")
        last = state[0]["value"] if state else None
    stamps = gdelt.pending_stamps(last, gdelt.latest_stamp(), max_files=max_files)
    summary = {
        "files": [],
        "fetched": 0,
        "candidates": 0,
        "good": 0,
        "written": 0,
        "science_queued": 0,
        "science_published": 0,
        "new_stories": 0,
        "updates": 0,
        "resolution_suggestions": 0,
        "errors": [],
    }
    run_id = None
    if db:
        register_model(db, model)
        run_id = db.insert("pipeline_runs", {"job": "run"})[0]["id"]
    writer = StoryWriter(db, model, grouping_thresholds()) if db else None
    science = active_science_model()
    seen_urls: set[str] = set()
    seen_titles: set[str] = set()
    missed: list[dict] = []
    rng = random.Random()
    status = "succeeded"
    try:
        if science and db:
            summary["science_published"] = publish_science(db, writer, model)
        for stamp in stamps:
            if max_minutes is not None and time.monotonic() - started >= max_minutes * 60:
                log.info("time budget used; the next run continues from %s", stamp)
                break
            t0 = time.time()
            fetcher.start_file()
            try:
                records = gdelt.parse_file(gdelt.download(stamp))
            except gdelt.FileNotReady:
                summary["errors"].append({"file": stamp, "error": "not published"})
                # A new file can be listed before it can be downloaded: stop here, so that the
                # next run retries it. Moving on would skip it for good.
                if datetime.now(UTC) - gdelt.parse_stamp(stamp) < MISSING_AFTER:
                    break
                continue
            cands = stage1(records, seen_urls, seen_titles)
            scored = [
                s for s in score(cands, model, fetcher) if not is_sponsored(s.title, s.description)
            ]
            good = [s for s in scored if bool(model.is_good(s.embedding[None, :])[0])]
            shown = {id(s) for s in good}
            rest = [s for s in scored if id(s) not in shown]
            if model.feel_coef is not None:
                missed += left_out(rest, model, rng)
            if science and db:
                summary["science_queued"] += queue_science(db, rest, science)
            written = writer.write(good) if writer else 0
            summary["files"].append(stamp)
            summary["fetched"] += len(records)
            summary["candidates"] += len(cands)
            summary["good"] += len(good)
            summary["written"] += written
            log.info(
                "%s: %d records, %d candidates, %d good, %d written (%.0fs)",
                stamp,
                len(records),
                len(cands),
                len(good),
                written,
                time.time() - t0,
            )
            if dry_run:
                for s in sorted(good, key=lambda x: -x.probability)[:15]:
                    log.info("  %.2f %s", s.probability, s.title[:100])
            if db:
                db.insert(
                    "pipeline_state",
                    {"key": STATE_KEY, "value": stamp, "updated_at": datetime.now(UTC).isoformat()},
                    on_conflict="key",
                    returning=False,
                )
    except Exception as exc:  # recorded on the run row, then re-raised so the job fails
        status = "failed"
        summary["errors"].append({"error": f"{type(exc).__name__}: {str(exc)[:300]}"})
        raise
    finally:
        if writer:
            summary["new_stories"] = writer.new_stories
            summary["updates"] = writer.updates
            summary["resolution_suggestions"] = writer.suggestions
        if db and run_id is not None:
            db.update(
                "pipeline_runs",
                {
                    "finished_at": datetime.now(UTC).isoformat(),
                    "status": status,
                    "articles_fetched": summary["fetched"],
                    "candidates": summary["candidates"],
                    "good_news": summary["good"],
                    "new_stories": summary["new_stories"],
                    "updates": summary["updates"],
                    "errors": summary["errors"],
                    "details": {
                        "files": len(summary["files"]),
                        "last_file": summary["files"][-1] if summary["files"] else None,
                        "written": summary["written"],
                        "science_queued": summary["science_queued"],
                        "science_published": summary["science_published"],
                        "left_out": missed,
                    },
                },
                id=f"eq.{run_id}",
            )
    return summary


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-files", type=int, default=4)
    ap.add_argument("--max-minutes", type=float, help="start no new file after this many minutes")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    summary = run(args.max_files, args.dry_run, args.max_minutes)
    print(
        json.dumps(
            {k: v for k, v in summary.items() if k != "files"} | {"files": len(summary["files"])},
            indent=1,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
