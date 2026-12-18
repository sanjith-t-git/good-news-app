"""Science and health picks: a model that finds likely advances for the reviewer to check.

The feel-good filter drops most science and medical news, so these articles have a route of
their own. The model alone is not precise enough to publish from (docs/model-report.md, section
12): its picks wait in science_candidates until the reviewer approves or rejects each one.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import numpy as np

from pipeline.fetch.gdelt import GkgRecord
from pipeline.models.good_news import ARTIFACT_DIR
from pipeline.models.tracking import StageModel

HEALTH_WORDS = re.compile(
    r"\b(health\w*|medic\w*|hospitals?|clinic\w*|patients?|doctors?|surg\w*|cancers?|tumou?rs?|"
    r"vaccin\w*|diseases?|therap\w*|treatments?|treating|drugs?|fda|transplant\w*|implant\w*|"
    r"hiv|malaria|alzheimer\w*|parkinson\w*|diabet\w*|autism|stroke|heart valve|diagnos\w*|"
    r"screening|antibiotic\w*)\b",
    re.I,
)


@dataclass
class ScienceModel:
    model: StageModel
    cutoff: float

    @classmethod
    def load(cls, path: Path) -> ScienceModel:
        m = StageModel.load(path)
        return cls(m, float(m.meta["cutoff"]))

    def score(self, emb: np.ndarray) -> np.ndarray:
        return self.model.predict_proba(emb)


def active_science_model(directory: Path = ARTIFACT_DIR) -> ScienceModel | None:
    """The model named in artifacts/ACTIVE_SCIENCE, or None while the route is switched off."""
    path = directory / "ACTIVE_SCIENCE"
    if not path.exists():
        return None
    return ScienceModel.load(directory / f"{path.read_text().strip()}.json")


def is_health(title: str, description: str | None) -> bool:
    """Health and medicine go first in the reviewer's queue."""
    return bool(HEALTH_WORDS.search(f"{title} {description or ''}"))


def title_key(title: str) -> str:
    """One syndicated text is one pick: the headline without an outlet suffix, lower case."""
    base = re.split(r"\s[|–—]\s", title)[0].strip() or title
    return " ".join(base.lower().split())[:500]


_FIELDS = ("record_id", "tone", "positive", "negative", "polarity", "word_count", "themes")
_LISTS = ("country_counts", "places", "organizations")


def pack(record: GkgRecord, probability: float) -> dict:
    """The GDELT fields and good-news score kept with a pick until it is published."""
    out = {f: getattr(record, f) for f in _FIELDS + _LISTS}
    out["themes"] = record.themes[:60]
    out["places"] = record.places[:20]
    out["organizations"] = record.organizations[:20]
    out["good_news_score"] = round(probability, 4)
    return out


def unpack(row: dict) -> tuple[GkgRecord, float]:
    r = row["record"] if isinstance(row["record"], dict) else json.loads(row["record"])
    record = GkgRecord(
        published_at=datetime.fromisoformat(row["published_at"]),
        outlet=row["outlet"],
        url=row["url"],
        title=row["title"],
        **{f: r[f] for f in _FIELDS + _LISTS},
    )
    return record, float(r["good_news_score"])
