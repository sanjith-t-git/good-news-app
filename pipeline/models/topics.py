"""Story topics: which of the ten categories in web/lib/taxonomy.ts an article belongs to.

One multinomial logistic regression on the embedding the good-news model already computes, so a
topic costs nothing extra to score. When no topic is likely enough the story is left without one:
it still shows in the feed, only not under a topic (docs/model-report.md, section 13).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from pipeline.models.good_news import ARTIFACT_DIR


@dataclass
class TopicModel:
    version: str
    embedding_model: str
    topics: list[str]
    coef: np.ndarray  # topics x dimensions
    intercept: np.ndarray
    cutoff: float

    def predict_proba(self, emb: np.ndarray) -> np.ndarray:
        z = np.asarray(emb, dtype=np.float64) @ self.coef.T + self.intercept
        e = np.exp(z - z.max(axis=1, keepdims=True))
        return e / e.sum(axis=1, keepdims=True)

    def topics_for(self, emb: np.ndarray) -> list[str | None]:
        p = self.predict_proba(emb)
        best = p.argmax(axis=1)
        return [
            self.topics[k] if p[i, k] >= self.cutoff else None for i, k in enumerate(best.tolist())
        ]

    def to_json(self) -> str:
        return json.dumps(
            {
                "version": self.version,
                "embedding_model": self.embedding_model,
                "cutoff": self.cutoff,
                "topics": self.topics,
                "intercept": [round(float(b), 5) for b in self.intercept],
                "coef": [" ".join(f"{float(c):.4f}" for c in row) for row in self.coef],
            },
            indent=1,
        )

    @classmethod
    def load(cls, path: Path) -> TopicModel:
        d = json.loads(Path(path).read_text())
        return cls(
            d["version"],
            d["embedding_model"],
            d["topics"],
            np.array([[float(c) for c in row.split()] for row in d["coef"]]),
            np.array(d["intercept"], dtype=np.float64),
            float(d["cutoff"]),
        )


def active_topic_model(directory: Path = ARTIFACT_DIR) -> TopicModel | None:
    """The model named in artifacts/ACTIVE_TOPICS, or None when there is none."""
    path = directory / "ACTIVE_TOPICS"
    if not path.exists():
        return None
    return TopicModel.load(directory / f"{path.read_text().strip()}.json")
