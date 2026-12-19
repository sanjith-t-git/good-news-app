import re
from pathlib import Path

import numpy as np

from pipeline.jobs import backfill_scores as job
from pipeline.models.embed import DIMS
from pipeline.models.topics import TopicModel, active_topic_model

TAXONOMY = Path(__file__).resolve().parents[2] / "web" / "lib" / "taxonomy.ts"


def small(cutoff=0.6):
    return TopicModel("t", "m", ["a", "b"], np.array([[4.0, 0.0], [0.0, 4.0]]), np.zeros(2), cutoff)


def test_picks_the_likely_topic_and_leaves_unclear_ones_empty():
    emb = np.array([[1.0, 0.0], [0.0, 1.0], [0.5, 0.5]])
    assert small().topics_for(emb) == ["a", "b", None]


def test_survives_saving_and_loading(tmp_path):
    path = tmp_path / "t.json"
    path.write_text(small().to_json())
    emb = np.array([[0.3, 0.7]])
    np.testing.assert_allclose(
        TopicModel.load(path).predict_proba(emb), small().predict_proba(emb), atol=1e-6
    )


def test_no_active_file_means_no_model(tmp_path):
    assert active_topic_model(tmp_path) is None


def test_active_model_uses_the_app_topics_and_the_shared_embedding():
    model = active_topic_model()
    block = TAXONOMY.read_text().split("STORY_CATEGORIES")[1].split("] as const")[0]
    assert set(model.topics) == set(re.findall(r'slug: "(\w+)"', block))
    assert model.coef.shape == (len(model.topics), DIMS[model.embedding_model])


class FakeDb:
    def __init__(self):
        self.updates = []

    def select(self, table, **f):
        if f["offset"] != "0":
            return []
        if table == "stories":
            return [{"id": 1}]
        base = {"title": "x", "description": None}
        return [
            {"id": 10, "story_id": 1, "feel_good_score": None, **base},
            {"id": 11, "story_id": 1, "feel_good_score": 0.9, **base},
            {"id": 12, "story_id": 2, "feel_good_score": None, **base},
        ]

    def update(self, table, values, **f):
        self.updates.append((table, values, f["id"]))


def test_backfill_writes_only_missing_values(monkeypatch):
    db = FakeDb()

    class Model:
        embedding_model, feel_coef = "m", np.ones(1)

        def feel_good(self, emb):
            return np.full(len(emb), 0.5)

    monkeypatch.setattr(job, "load_settings", lambda: None)
    monkeypatch.setattr(job, "Supabase", lambda _: db)
    monkeypatch.setattr(job, "active_model", Model)
    monkeypatch.setattr(job, "active_topic_model", small)
    monkeypatch.setattr(job, "embed", lambda texts, model: np.tile([1.0, 0.0], (len(texts), 1)))
    assert job.main(["--dry-run"]) == 0 and db.updates == []
    job.main([])
    assert db.updates == [
        ("articles", {"feel_good_score": 0.5}, "eq.10"),
        ("stories", {"category": "a"}, "eq.1"),
        ("articles", {"feel_good_score": 0.5}, "eq.12"),
    ]
