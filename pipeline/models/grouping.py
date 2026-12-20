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

import re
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


# Yearly drives that each town's branch runs on its own: two towns' drives are two stories
# (docs/update-review-guide.md). On the live check of 2026-12-20 these merged Angel Tree stories
# from Augusta and Ocala, and kettle drives from Regina and Racine.
_DRIVE_NAMES = "|".join(
    (
        r"salvation army",
        r"angel trees?",
        r"red kettles?",
        r"christmas kettles?",
        r"toys for tots",
        r"shop with a (?:cop|hero)",
    )
)
_DRIVES = re.compile(rf"\b(?:{_DRIVE_NAMES})\b")
# These and other charities, programmes and chains with a branch in almost every town: the name
# alone says nothing about which town a story is in. A named branch ("Salvation Army of Racine",
# "Regina Salvation Army") still counts. Food banks and the like are not treated as drives:
# one national gift shared out to many food banks stays one story.
_NATIONAL_NAMES = "|".join(
    (
        _DRIVE_NAMES,
        r"united way",
        r"(?:american |canadian |british )?red cross",
        r"habitat for humanity",
        r"ronald mcdonald house(?: charities)?",
        r"boys (?:&|and) girls clubs?",
        r"feeding america",
        r"goodwill",
        r"meals on wheels",
        r"make-a-wish",
        r"big brothers big sisters",
        r"(?:girl|boy) scouts",
        r"ymca",
        r"rotary(?: club)?",
        r"lions clubs?",
        r"kiwanis(?: club)?",
        r"knights of columbus",
        r"food bank",
        r"humane society",
        r"marine corps(?: reserve)?",
        r"walmart(?: supercentre| supercenter)?",
        r"petsmart",
        r"sam club",
    )
)
_NATIONAL = re.compile(rf"\b(?:{_NATIONAL_NAMES})\b")
# Words around a national name that are not a place: "Salvation Army Red Kettle campaign".
# fmt: off
_FILLER = frozenset({
    "the", "a", "an", "of", "in", "at", "for", "and", "annual", "local", "area", "regional",
    "community", "national", "international", "greater", "county", "city", "program",
    "programme", "campaign", "center", "centre", "chapter", "family", "thrift", "store", "drive",
    "appeal", "maj", "major", "capt", "captain", "inc", "corps", "branch", "office",
})
# fmt: on


def _branch(name: str) -> str | None:
    """The town of a national charity's branch, if the name gives one: "salvation army of
    racine" and "regina salvation army" give racine and regina; "salvation army angel tree"
    gives none. Names of the form "x of the salvation army" are people, not branches."""
    m = _NATIONAL.search(name)
    if not m:
        return None
    after = _NATIONAL.sub(" ", name[m.end() :])
    before = name[: m.start()].strip()
    words: list[str] = []
    of = re.match(r"\s*(?:of|in)\s+(.+)", after)
    if of:
        words = of.group(1).split()
    elif before and not re.search(r"\b(?:of|the|for|from|with|by|and|to)$", before):
        words = before.split()
    branch = " ".join(w for w in words if w not in _FILLER and len(w) > 2)
    return branch if branch and branch not in GENERIC_NAMES else None


# A branch named in a headline: up to two capitalized words right before the name, or "of" or
# "in" and a capitalized place right after it.
_TITLE_BEFORE = re.compile(rf"(?:^|[^\w'’])((?:[A-Z][\w'’.-]*\s){{1,2}})((?i:{_NATIONAL_NAMES}))\b")
_TITLE_AFTER = re.compile(
    rf"\b((?i:{_NATIONAL_NAMES}))\s+(?:of|in)\s+([A-Z][\w.-]*(?:\s[A-Z][\w.-]*)?)"
)


def headline_branch(title: str) -> str | None:
    """A branch the headline names when GDELT's organizations do not: "Guilford Salvation Army
    Angel Tree program photos" gives "guilford salvation army". Only capitalized words count,
    and the name itself must be capitalized, so "Volunteers at Salvation Army", "Finding
    Solutions: Angel Tree" and "Massive red kettle donation" give none."""
    for m in _TITLE_BEFORE.finditer(title):
        if m.group(2)[0].isupper():
            name = f"{m.group(1)}{m.group(2)}".lower()
            if _branch(name):
                return name
    m = _TITLE_AFTER.search(title)
    if m and m.group(1)[0].isupper() and _branch(m.group(0).lower()):
        return m.group(0).lower()
    return None


def is_national(name: str) -> bool:
    """A national charity or chain named without a branch."""
    return bool(_NATIONAL.search(name)) and _branch(name) is None


def _specific(names: Iterable[str]) -> set[str]:
    return {
        n
        for n in names
        if n
        and n not in GENERIC_NAMES
        and n not in ADMIN_REGIONS
        and len(n) > 2
        and not is_national(n)
    }


def different_branches(places: Iterable[str], orgs: Iterable[str], cand: StoryCandidate) -> bool:
    """Both sides are about the same yearly drive, both say where, and the places differ: two
    towns' drives, however alike they read."""
    orgs, cand_orgs = list(orgs), list(cand.organizations)
    found = {m.group(0) for o in orgs for m in [_DRIVES.search(o)] if m}
    if not found & {m.group(0) for o in cand_orgs for m in [_DRIVES.search(o)] if m}:
        return False
    here = {b for o in orgs if (b := _branch(o))} | _specific(
        p for p in places if not _NATIONAL.search(p)
    )
    there = {b for o in cand_orgs if (b := _branch(o))} | _specific(
        p for p in cand.places if not _NATIONAL.search(p)
    )
    # Compared word by word, so "jefferson" and "jefferson city" count as the same place.
    words = lambda names: {w for n in names for w in n.split() if w not in _FILLER}  # noqa: E731
    return bool(here) and bool(there) and not words(here) & words(there)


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
        if different_branches(places, orgs, cand):
            continue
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
