"""Group good-news articles into stories.

Each story is matched through its anchor: the embedding of its first article. An article
joins the most similar active story when either
- the similarity to the anchor clears `threshold` and the merge guard passes (same country,
  or a shared place or organization), or
- the similarity clears the lower `entity_threshold` and the article shares a specific place
  or organization with the story (states, provinces and very common names don't count).
Otherwise it starts a new story. The guard stops two different dog rescues in different
places from merging just because they read alike.

A moving centroid (the mean of a story's articles) was tried first. On the labeled follow-ups
it drifted: broad stories such as Thanksgiving meal drives kept absorbing similar but separate
events, and only about half of all follow-up joins were right. Anchoring on the first article
stops the drift (docs/model-report.md).

When either side has no country (about a quarter of GDELT records have no location), the guard
has no evidence of a conflict and passes. On the labeled pairs every same-story pair the guard
blocked above the tuned threshold was one of these (docs/model-report.md).
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field

import numpy as np

DEFAULT_THRESHOLD = 0.75  # replaced by the tuned value in grouping.json
# Places and organizations too common to prove two articles share a story.
GENERIC_NAMES = frozenset(
    {
        "united states",
        "united kingdom",
        "white house",
        "congress",
        "un",
        "united nations",
        "reuters",
        "associated press",
        "ap",
        "afp",
        "bbc",
        "cnn",
        "facebook",
        "instagram",
        "twitter",
        "x",
        "youtube",
        "google",
        "university",
        "government",
        "police",
        "london",
        "new york",
        "washington",
        "world health organization",
    }
)


@dataclass
class StoryCandidate:
    story_id: int
    similarity: float
    country: str | None
    places: set[str] = field(default_factory=set)
    organizations: set[str] = field(default_factory=set)


# States and provinces: two local stories in the same state share no specific place. GDELT
# lists them as plain place names, and on the labeled follow-ups they were the most common
# shared "place" behind wrong joins (docs/model-report.md).
ADMIN_REGIONS = frozenset(
    ";".join(
        (
            "alabama;alaska;arizona;arkansas;california;colorado;connecticut;delaware;florida",
            "georgia;hawaii;idaho;illinois;indiana;iowa;kansas;kentucky;louisiana;maine",
            "maryland;massachusetts;michigan;minnesota;mississippi;missouri;montana;nebraska",
            "nevada;new hampshire;new jersey;new mexico;north carolina;north dakota;ohio",
            "oklahoma;oregon;pennsylvania;rhode island;south carolina;south dakota;tennessee",
            "texas;utah;vermont;virginia;west virginia;wisconsin;wyoming;district of columbia",
            "alberta;british columbia;manitoba;new brunswick;newfoundland and labrador",
            "nova scotia;ontario;quebec;saskatchewan;prince edward island;yukon;nunavut",
            "northwest territories;new south wales;queensland;victoria;tasmania",
            "western australia;south australia;northern territory;england;scotland;wales",
            "northern ireland;andhra pradesh;assam;bihar;gujarat;haryana;karnataka;kerala",
            "madhya pradesh;maharashtra;odisha;punjab;rajasthan;tamil nadu;telangana",
            "uttar pradesh;west bengal;lagos;sindh;balochistan;khyber pakhtunkhwa",
        )
    ).split(";")
)


def _specific(names: Iterable[str]) -> set[str]:
    return {
        n for n in names if n and n not in GENERIC_NAMES and n not in ADMIN_REGIONS and len(n) > 2
    }


def guard_passes(
    country: str | None, places: Iterable[str], orgs: Iterable[str], cand: StoryCandidate
) -> bool:
    if not country or not cand.country or country == cand.country:
        return True
    if _specific(places) & _specific(cand.places):
        return True
    return bool(_specific(orgs) & _specific(cand.organizations))


def shares_entity(places: Iterable[str], orgs: Iterable[str], cand: StoryCandidate) -> bool:
    return bool(
        _specific(places) & _specific(cand.places)
        or _specific(orgs) & _specific(cand.organizations)
    )


def choose_story(
    country: str | None,
    places: Iterable[str],
    orgs: Iterable[str],
    candidates: Sequence[StoryCandidate],
    threshold: float,
    entity_threshold: float | None = None,
) -> int | None:
    """Story to join, or None to start a new one. Candidates may come in any order."""
    places, orgs = list(places), list(orgs)
    low = threshold if entity_threshold is None else min(threshold, entity_threshold)
    for cand in sorted(candidates, key=lambda c: -c.similarity):
        if cand.similarity < low:
            break
        if cand.similarity >= threshold and guard_passes(country, places, orgs, cand):
            return cand.story_id
        if entity_threshold is not None and shares_entity(places, orgs, cand):
            return cand.story_id
    return None


def update_centroid(centroid: np.ndarray, n: int, emb: np.ndarray) -> np.ndarray:
    """Mean of n+1 unit vectors, renormalized."""
    v = centroid * n + emb
    return v / max(float(np.linalg.norm(v)), 1e-12)


def choose_title(titles: Sequence[str], embs: np.ndarray, centroid: np.ndarray) -> str:
    """Clearest headline: closest to the story centroid, with a small preference for short."""
    sims = embs @ centroid
    lengths = np.array([len(t) for t in titles], dtype=float)
    score = sims - 0.0008 * np.clip(lengths - 60, 0, None)
    return titles[int(np.argmax(score))]


class InMemoryGrouper:
    """Offline grouping with the same rule, for evaluation and backfills."""

    def __init__(
        self, threshold: float, entity_threshold: float | None = None, anchored: bool = True
    ) -> None:
        self.threshold = threshold
        self.entity_threshold = entity_threshold
        self.anchored = anchored
        self.centroids: list[np.ndarray] = []
        self.sizes: list[int] = []
        self.countries: list[str | None] = []
        self.places: list[set[str]] = []
        self.orgs: list[set[str]] = []

    def add(
        self, emb: np.ndarray, country: str | None, places: Iterable[str], orgs: Iterable[str]
    ) -> int:
        places, orgs = set(places), set(orgs)
        cands = []
        if self.centroids:
            sims = np.vstack(self.centroids) @ emb
            for i in np.argsort(-sims)[:5]:
                cands.append(
                    StoryCandidate(
                        int(i), float(sims[i]), self.countries[i], self.places[i], self.orgs[i]
                    )
                )
        sid = choose_story(country, places, orgs, cands, self.threshold, self.entity_threshold)
        if sid is None:
            self.centroids.append(emb.copy())
            self.sizes.append(1)
            self.countries.append(country)
            self.places.append(places)
            self.orgs.append(orgs)
            return len(self.centroids) - 1
        if not self.anchored:
            self.centroids[sid] = update_centroid(self.centroids[sid], self.sizes[sid], emb)
        self.sizes[sid] += 1
        self.places[sid] |= places
        self.orgs[sid] |= orgs
        if self.countries[sid] is None:
            self.countries[sid] = country
        return sid
