"""Duplicate removal, country choice and the cheap stage 1 filter.

Stage 1 runs on every GDELT record, so it uses only what the GKG already gives: tone, themes
and outlet. Its job is to cut the stream to a few thousand candidates a day while dropping as
little real good news as possible; the good-news model makes the actual call.
"""

from __future__ import annotations

import json
import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pipeline.fetch.countries import ISO_NAMES

# ---------------------------------------------------------------- URLs and titles

_TRACKING_PARAMS = re.compile(r"^(utm_|fbclid$|gclid$|mc_|ref$|ref_src$|cmpid$|ocid$|taid$)")


def normalize_url(url: str) -> str:
    parts = urlsplit(url.strip())
    host = parts.netloc.lower().removeprefix("www.").removeprefix("m.")
    path = re.sub(r"/+$", "", parts.path) or "/"
    query = [(k, v) for k, v in parse_qsl(parts.query) if not _TRACKING_PARAMS.match(k.lower())]
    return urlunsplit(("https", host, path, urlencode(sorted(query)), ""))


_SUFFIX = re.compile(r"\s+[|\-–—:]\s+[^|\-–—:]{2,60}$")


def clean_title(title: str) -> str:
    """Drop a trailing ' - Outlet' or ' | Outlet' when the rest is still a real headline."""
    t = " ".join(title.split())
    for _ in range(2):
        m = _SUFFIX.search(t)
        if m and len(t[: m.start()].split()) >= 5:
            t = t[: m.start()]
    return t


def title_key(title: str) -> str:
    t = unicodedata.normalize("NFKD", clean_title(title)).lower()
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


def dedupe(
    items: Iterable[dict], seen_urls: set[str] | None = None, seen_titles: set[str] | None = None
) -> list[dict]:
    """Keep the first item per normalized URL and per normalized title.

    Each item needs 'url' and 'title'. Short titles are not used as keys because generic
    headlines ("Good news", "Weather") repeat across unrelated articles.
    """
    seen_urls = set() if seen_urls is None else seen_urls
    seen_titles = set() if seen_titles is None else seen_titles
    out = []
    for it in items:
        u = normalize_url(it["url"])
        k = title_key(it["title"])
        if u in seen_urls or (len(k.split()) >= 5 and k in seen_titles):
            continue
        seen_urls.add(u)
        if len(k.split()) >= 5:
            seen_titles.add(k)
        out.append(it)
    return out


# ---------------------------------------------------------------- countries

# Country-code top-level domains that are not the ISO code, or are used as generic domains.
_TLD_OVERRIDES = {"uk": "GB"}
_GENERIC_CCTLDS = {
    "co",
    "io",
    "tv",
    "me",
    "fm",
    "ai",
    "ly",
    "cc",
    "ws",
    "to",
    "am",
    "gg",
    "la",
    "nu",
}


@lru_cache(maxsize=1)
def _learned_outlets() -> dict[str, str]:
    """Outlet home countries learned from where their stories happen (build_outlet_countries)."""
    path = Path(__file__).with_name("outlet_countries.json")
    return json.loads(path.read_text())["outlets"] if path.exists() else {}


def outlet_country(outlet: str) -> str | None:
    """The outlet's home country: its country-code domain, else the learned map."""
    tld = outlet.rsplit(".", 1)[-1].lower() if "." in outlet else ""
    if tld in _TLD_OVERRIDES:
        return _TLD_OVERRIDES[tld]
    if len(tld) == 2 and tld not in _GENERIC_CCTLDS and tld.upper() in ISO_NAMES:
        return tld.upper()
    return _learned_outlets().get(outlet.lower())


def story_country(country_counts: dict[str, int], outlet: str) -> str | None:
    """Most-mentioned country; ties go to the outlet's own country, then alphabetical."""
    if country_counts:
        home = outlet_country(outlet)
        best = max(country_counts.values())
        tied = sorted(c for c, n in country_counts.items() if n == best)
        return home if home in tied else tied[0]
    return outlet_country(outlet)


# ---------------------------------------------------------------- stage 1


@dataclass(frozen=True)
class Stage1Rule:
    min_tone: float
    # Articles with one of these themes pass at a lower tone.
    min_tone_with_positive_theme: float
    max_negative: float  # GDELT negative score (0-100); very negative wording is dropped


# Themes whose presence means the article is about harm. Matched as prefixes. MILITARY and
# REFUGEES are left out on purpose: GDELT tags "Salvation Army" as military, and help for
# refugees is often good news.
BLOCKED_THEME_PREFIXES = (
    "KILL",
    "TERROR",
    "ARMEDCONFLICT",
    "WOUND",
    "CRIME",
    "ARREST",
    "TRIAL",
    "SEIGE",
    "SUICIDE",
    "RAPE",
    "EXTREMISM",
    "ASSASSINATION",
    "TORTURE",
    "KIDNAP",
    "EVACUATION",
    "SELF_IDENTIFIED_ATROCITY",
    "GENOCIDE",
    "BLOCKADE",
    "CRISISLEX_T03_DEAD",
    "CRISISLEX_T02_INJURED",
    "MANMADE_DISASTER",
    "NATURAL_DISASTER",
    "TAX_TERROR",
    "WB_2433_CONFLICT_AND_VIOLENCE",
    "SCANDAL",
    "CORRUPTION",
    "POLITICAL_TURMOIL",
    "PROTEST",
    "STRIKE",
    "RIOT",
    "ECON_STOCKMARKET",
    "TAX_FNCACT_CRIMINAL",
)

# Themes that often mark concrete progress.
POSITIVE_THEMES = (
    "RESCUE",
    "MEDICAL",
    "HEALTH_PANDEMIC_VACCINE",
    "MED_",
    "ENV_",
    "WB_1462_WATER",
    "SCIENCE",
    "EDU",
    "AID_HUMANITARIAN",
    "WB_621_HEALTH",
    "GRANT",
    "CHARITY",
    "DONATION",
    "WILDLIFE",
    "SPECIES",
    "CONSERVATION",
    "TAX_FNCACT_VOLUNTEER",
    "WB_1406_DISEASES",
    "AGRICULTURE",
    "INFRASTRUCTURE",
    "TAX_DISEASE",
    "PEACEKEEPING",
    "RECONCILIATION",
)

# Outlets that are mostly entertainment, shopping or press-release feeds.
BLOCKED_OUTLETS = frozenset(
    {
        "iheart.com",
        "einpresswire.com",
        "prnewswire.com",
        "globenewswire.com",
        "businesswire.com",
        "accesswire.com",
        "benzinga.com",
        "marketscreener.com",
        "tmz.com",
        "eonline.com",
        "people.com",
        "usmagazine.com",
        "hollywoodreporter.com",
        "dailymail.co.uk",
        "thesun.co.uk",
        "mirror.co.uk",
        "express.co.uk",
    }
)


def has_blocked_theme(themes: Iterable[str]) -> bool:
    return any(t.startswith(BLOCKED_THEME_PREFIXES) for t in themes)


def has_positive_theme(themes: Iterable[str]) -> bool:
    return any(any(p in t for p in POSITIVE_THEMES) for t in themes)


def passes_stage1(
    tone: float | None, negative: float | None, themes: list[str], outlet: str, rule: Stage1Rule
) -> bool:
    if tone is None or outlet in BLOCKED_OUTLETS or has_blocked_theme(themes):
        return False
    if negative is not None and negative > rule.max_negative:
        return False
    floor = rule.min_tone_with_positive_theme if has_positive_theme(themes) else rule.min_tone
    return tone >= floor


# Tuned on the weighted labels (docs/model-report.md, "Stage 1"): keeps about 3 in 4 good
# articles while passing about 28% of the stream on to preview fetching and the model.
DEFAULT_RULE = Stage1Rule(min_tone=1.0, min_tone_with_positive_theme=0.0, max_negative=6.0)
