"""Story tracking: is a new article a meaningful update, and does the story look resolved?

Signals (PLAN section 10.3):
- novelty: 1 minus the article's highest similarity to the story's earlier articles
  (grouping embeddings). High novelty means it probably adds something new.
- progress score: a small classifier on the article's good-news embedding for progress
  language ("approved", "opened", "completed"), trained on stage labels.
- resolution score: the same kind of classifier for finished outcomes.

Meaningful update rule: the article joins an existing story, its novelty clears a threshold,
and either (a) it arrives at least min_gap_hours after the story's previous article and its
progress score clears progress_min, or (b) several outlets report the same development within
a short window. One development gets one update: later reports of it are attached to the
update that is already there.

The plan's starting rule used the progress score alone in (a). On the labeled follow-ups the
progress score did not separate real updates from rewrites (both are written in progress
language), while the time since the previous article did: copies and rewrites arrive within
hours, real developments days later (docs/model-report.md). The progress threshold is kept as
a setting and tuned with the rest.

The functions here are pure, so the offline tuning (tune_tracking.py) and the live pipeline
run exactly the same rule.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

CONFIG_PATH = Path(__file__).resolve().parent / "tracking.json"
UPDATE_TEXT_MAX = 140


@dataclass(frozen=True)
class TrackingConfig:
    novelty_min: float = 0.05
    min_gap_hours: float = 48.0
    progress_min: float = 0.0
    corroborating_outlets: int = 3  # distinct outlets, the article's own included
    same_development_sim: float = 0.85
    window_hours: float = 48.0
    resolution_min: float = 0.8

    @classmethod
    def load(cls, path: Path = CONFIG_PATH) -> TrackingConfig:
        if not path.exists():
            return cls()
        d = json.loads(path.read_text())
        return cls(**{k: d[k] for k in asdict(cls()) if k in d})


@dataclass
class Earlier:
    """An article already in the story, as seen from the new article."""

    article_id: int
    outlet: str
    published_at: datetime
    similarity: float  # to the new article
    novelty: float | None
    in_update: bool


@dataclass
class RecentUpdate:
    update_id: int
    article_ids: list[int]
    created_at: datetime


@dataclass
class Decision:
    novelty: float | None
    meaningful: bool = False
    new_update_articles: list[int] = field(default_factory=list)  # empty: no new update
    text_from_article: int | None = None
    attach_to_update: int | None = None
    suggest_resolution: bool = False


def novelty(earlier: list[Earlier]) -> float | None:
    if not earlier:
        return None
    return float(1.0 - max(e.similarity for e in earlier))


def decide(
    article_id: int,
    outlet: str,
    published_at: datetime,
    progress: float,
    resolution: float,
    earlier: list[Earlier],
    recent_updates: list[RecentUpdate],
    cfg: TrackingConfig,
    first_report_finished: bool = False,
) -> Decision:
    """What a new article does to its story. `earlier` excludes the article itself."""
    nov = novelty(earlier)
    d = Decision(novelty=nov)
    if nov is None:  # the story's first article
        return d
    window_start = published_at - timedelta(hours=cfg.window_hours)
    recent = [e for e in earlier if e.published_at >= window_start]
    same = [e for e in recent if e.similarity >= cfg.same_development_sim]

    # Already covered by an update posted in the window: attach instead of repeating it.
    same_ids = {e.article_id for e in same}
    for u in sorted(recent_updates, key=lambda u: u.created_at, reverse=True):
        if u.created_at >= window_start and same_ids & set(u.article_ids):
            d.attach_to_update = u.update_id
            return d

    novel = nov >= cfg.novelty_min
    gap_hours = (published_at - max(e.published_at for e in earlier)).total_seconds() / 3600
    if novel and gap_hours >= cfg.min_gap_hours and progress >= cfg.progress_min:
        d.meaningful = True
        d.new_update_articles = [article_id]
        d.text_from_article = article_id
    else:
        # Several outlets: an earlier novel report of this development, not yet posted,
        # now confirmed by enough distinct outlets.
        lead = [e for e in same if not e.in_update and (e.novelty or 0) >= cfg.novelty_min]
        if not (novel or lead):
            return d
        lead_ids, outlets = [article_id], {outlet}
        for e in same:
            if not e.in_update:
                outlets.add(e.outlet)
                lead_ids.append(e.article_id)
        if len(outlets) >= cfg.corroborating_outlets:
            first = min([e for e in lead], key=lambda e: e.published_at, default=None)
            d.meaningful = True
            d.new_update_articles = sorted(set(lead_ids + [article_id]))
            d.text_from_article = first.article_id if first else article_id
    if d.meaningful and not first_report_finished and resolution >= cfg.resolution_min:
        d.suggest_resolution = True
    return d


def update_text(title: str) -> str:
    """The one-line update text: the article's headline, trimmed at a word boundary."""
    t = " ".join(title.split())
    if len(t) <= UPDATE_TEXT_MAX:
        return t
    cut = t[: UPDATE_TEXT_MAX - 1].rsplit(" ", 1)[0].rstrip(",;:-–—")
    return cut + "…"


def next_status(status: str, meaningful: bool) -> str:
    """Status after an article joins. Resolved, ended and closed stories never take articles."""
    if meaningful and status in ("new", "quiet"):
        return "developing"
    return status


# ---------------------------------------------------------------- stage classifiers


@dataclass
class StageModel:
    """Logistic regression on the good-news embedding, saved as JSON like the good-news model."""

    name: str
    embedding_model: str
    coef: np.ndarray
    intercept: float
    meta: dict

    def predict_proba(self, emb: np.ndarray) -> np.ndarray:
        z = np.asarray(emb, dtype=np.float64) @ self.coef + self.intercept
        return 1.0 / (1.0 + np.exp(-z))

    def to_json(self) -> str:
        return json.dumps(
            {
                "name": self.name,
                "embedding_model": self.embedding_model,
                "coef": [round(float(c), 6) for c in self.coef],
                "intercept": float(self.intercept),
                "meta": self.meta,
            },
            indent=1,
        )

    @classmethod
    def load(cls, path: Path) -> StageModel:
        d = json.loads(Path(path).read_text())
        return cls(
            d["name"],
            d["embedding_model"],
            np.asarray(d["coef"], dtype=np.float64),
            d["intercept"],
            d.get("meta", {}),
        )
