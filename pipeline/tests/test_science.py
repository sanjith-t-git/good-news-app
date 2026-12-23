import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import numpy as np

from pipeline.fetch.gdelt import GkgRecord
from pipeline.jobs import review_queue
from pipeline.jobs import run as job
from pipeline.models import science as S
from pipeline.models.tracking import StageModel


def record(url="https://a.org/1", title="New test finds cancer early | The Post"):
    return GkgRecord(
        record_id="r1",
        published_at=datetime(2026, 12, 18, 9, tzinfo=UTC),
        outlet="a.org",
        url=url,
        title=title,
        tone=1.5,
        positive=2.0,
        negative=0.5,
        polarity=2.5,
        word_count=300,
        themes=["MEDICAL"],
        country_counts={"DK": 2},
        places=["Copenhagen"],
        organizations=["University"],
    )


class FakeDb:
    """Holds rows per table and understands the eq and is.null filters the job uses."""

    def __init__(self):
        self.rows = {"science_candidates": []}

    def select(self, table, **f):
        eq = {k: v[3:] for k, v in f.items() if v.startswith("eq.")}
        nulls = [k for k, v in f.items() if v == "is.null"]
        return [
            r
            for r in self.rows[table]
            if all(str(r.get(k)) == v for k, v in eq.items())
            and all(r.get(k) is None for k in nulls)
        ]

    def insert(self, table, row, **_):
        self.rows[table].append({"id": len(self.rows[table]) + 1, "status": "pending", **row})

    def update(self, table, values, id):
        for r in self.rows[table]:
            if str(r["id"]) == id[3:]:
                r.update(values)


def scored(url, title, x):
    r = record(url, title)
    return job.Scored(r, title, None, 0.4, np.array([x, 0.0]))


SCIENCE = S.ScienceModel(StageModel("s", "m", np.array([4.0, 0.0]), -2.0, {}), 0.5)


def test_route_is_off_without_an_active_file(tmp_path):
    assert S.active_science_model(tmp_path) is None
    m = StageModel("sci-1", "m", np.array([1.0]), 0.0, {"cutoff": 0.6})
    (tmp_path / "sci-1.json").write_text(m.to_json())
    (tmp_path / "ACTIVE_SCIENCE").write_text("sci-1\n")
    assert S.active_science_model(tmp_path).cutoff == 0.6


def test_record_survives_the_queue():
    row = {
        "record": json.loads(json.dumps(S.pack(record(), 0.41234))),
        "published_at": "2026-12-18T09:00:00+00:00",
        "outlet": "a.org",
        "url": "https://a.org/1",
        "title": record().title,
    }
    back, p = S.unpack(row)
    assert back == record()
    assert p == 0.4123


def test_queue_keeps_likely_advances_once():
    db = FakeDb()
    items = [
        scored("https://a.org/1", "New test finds cancer early | The Post", 1.0),
        scored("https://b.org/2", "New Test Finds Cancer Early | Herald", 1.0),  # same text
        scored("https://c.org/3", "Robot sale opens", 0.0),  # below the cut-off
    ]
    assert job.queue_science(db, items, SCIENCE) == 1
    assert job.queue_science(db, items, SCIENCE) == 0  # the next run adds nothing
    assert [r["is_health"] for r in db.rows["science_candidates"]] == [True]


def test_the_articles_own_time_counts_unless_it_is_still_to_come():
    s = scored("https://a.org/1", "Cancer test", 1.0)
    noticed = s.record.published_at
    assert s.published_at == noticed
    s.published = noticed - timedelta(hours=5)
    assert s.published_at == noticed - timedelta(hours=5)
    db = FakeDb()
    job.queue_science(db, [s], SCIENCE)
    assert db.rows["science_candidates"][0]["published_at"] == s.published_at.isoformat()
    s.published = noticed + timedelta(hours=5)
    assert s.published_at == noticed


def test_only_approved_picks_are_published_and_only_once(monkeypatch):
    db = FakeDb()
    job.queue_science(
        db,
        [scored("https://a.org/1", "Cancer test", 1.0), scored("https://b.org/2", "Nova", 1.0)],
        SCIENCE,
    )
    first = db.rows["science_candidates"][0]
    first.update(status="approved", category="health_medicine")
    monkeypatch.setattr(job, "embed", lambda texts, model: np.ones((len(texts), 2)))
    got = []
    writer = SimpleNamespace(write=lambda items: got.extend(items) or len(items))
    model = SimpleNamespace(embedding_model="m")
    assert job.publish_science(db, writer, model) == 1
    assert job.publish_science(db, writer, model) == 0
    assert [(s.title, s.category) for s in got] == [("Cancer test", "health_medicine")]


def test_reviewer_commands(monkeypatch):
    calls = []
    monkeypatch.setattr(
        review_queue.Supabase, "rpc", lambda self, name, **a: calls.append((name, a)) or True
    )
    monkeypatch.delenv("SUPABASE_SECRET_KEY", raising=False)
    monkeypatch.setenv("SUPABASE_URL", "https://x.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "pub")
    monkeypatch.setenv("REVIEWER_TOKEN", "tok")
    assert review_queue.main(["advance", "4", "--kind", "health", "--note", "New  test"]) == 0
    assert review_queue.main(["skip", "5", "--note", "Product launch"]) == 0
    assert [c[0] for c in calls] == ["reviewer_decide_science"] * 2
    assert calls[0][1]["p_category"] == "health_medicine" and calls[0][1]["p_note"] == "New test"
    assert calls[1][1]["p_category"] is None
