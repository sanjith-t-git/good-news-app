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


# Country names that are also first names, US states, animals or everyday words. "Turkey trot" and
# "Chad Smith" are far more common in good news than the countries are.
_AMBIGUOUS_NAMES = {"Chad", "Georgia", "Guinea", "Jersey", "Jordan", "Turkey"}
_OTHER_NAMES = {
    "Britain": "GB",
    "England": "GB",
    "Northern Ireland": "GB",
    "Scotland": "GB",
    "Wales": "GB",
    "UK": "GB",
}
# Adjectives and large cities also say where a story is, but less surely ("Greek life", London in
# Ontario), so they count only together with clear mentions.
_HINTS = {
    "AF": "Afghan|Kabul",
    "AU": "Australian|Melbourne|Brisbane",
    "BD": "Bangladeshi|Dhaka",
    "BR": "Brazilian|Sao Paulo|Rio de Janeiro",
    "CA": "Canadian|Toronto|Vancouver",
    "CN": "Chinese|Beijing|Shanghai",
    "CO": "Colombian|Bogota",
    "DE": "German|Berlin|Munich",
    "EG": "Egyptian|Cairo",
    "ES": "Spanish|Madrid|Barcelona",
    "ET": "Ethiopian|Addis Ababa",
    "FR": "French|Paris",
    "GB": "British|Scottish|Welsh|London|Glasgow|Edinburgh",
    "GH": "Ghanaian|Accra",
    "GR": "Greece's|Athenian",
    "HT": "Haitian|Port-au-Prince",
    "ID": "Indonesian|Jakarta",
    "IE": "Irish|Dublin",
    "IL": "Israeli|Jerusalem|Tel Aviv",
    "IN": "Indian|Delhi|Mumbai|Bengaluru",
    "IT": "Italian|Milan",
    "JP": "Japanese|Tokyo",
    "KE": "Kenyan|Nairobi",
    "KR": "South Korean|Seoul",
    "MX": "Mexican|Mexico City",
    "NG": "Nigerian|Lagos|Abuja",
    "NP": "Nepali|Nepalese|Kathmandu",
    "NZ": "Auckland",
    "PH": "Filipino|Philippine|Manila",
    "PK": "Pakistani|Karachi|Lahore",
    "PS": "Palestinian|Gaza",
    "TR": "Turkish|Istanbul",
    "UA": "Ukrainian|Kyiv",
    "UG": "Ugandan|Kampala",
    "US": "American|New York|Los Angeles",
    "ZA": "South African|Cape Town|Johannesburg",
}
CLEAR_MENTIONS = 3
# Enough to outweigh everything else, when the outlet's own country is hardly mentioned.
OVERWHELMING_MENTIONS = 12
# Towns here share their names with the rest of the world (Athens, Damascus, Lisbon, Surrey), and
# GDELT often picks the famous one, so mentions alone never move these outlets' stories abroad.
_BORROWED_TOWN_NAMES = {"US", "CA"}


@lru_cache(maxsize=1)
def _outlet_map() -> dict:
    path = Path(__file__).with_name("outlet_countries.json")
    return json.loads(path.read_text()) if path.exists() else {}


def _learned_outlets() -> dict[str, str]:
    """Outlet home countries learned from where their stories happen (build_outlet_countries)."""
    return _outlet_map().get("outlets", {})


def domain_country(outlet: str) -> str | None:
    """The country of a country-code domain."""
    tld = outlet.rsplit(".", 1)[-1].lower() if "." in outlet else ""
    if tld in _TLD_OVERRIDES:
        return _TLD_OVERRIDES[tld]
    if len(tld) == 2 and tld not in _GENERIC_CCTLDS and tld.upper() in ISO_NAMES:
        return tld.upper()
    return None


def outlet_country(outlet: str) -> str | None:
    """The outlet's home country: its country-code domain, else the learned map. None for
    outlets that mostly report on other countries, such as news agencies."""
    if outlet.lower() in _outlet_map().get("wide", ()):
        return None
    return domain_country(outlet) or _learned_outlets().get(outlet.lower())


@lru_cache(maxsize=1)
def _country_names() -> tuple[re.Pattern[str], dict[str, str]]:
    names = {n: c for c, n in ISO_NAMES.items() if n not in _AMBIGUOUS_NAMES} | _OTHER_NAMES
    longest = sorted(names, key=len, reverse=True)
    return re.compile(r"(?<![\w-])(?:" + "|".join(map(re.escape, longest)) + r")(?!\w)"), names


def named_countries(text: str | None) -> set[str]:
    """Countries a headline or summary names outright."""
    pattern, names = _country_names()
    # "New Mexico" and "New England" are not Mexico and England.
    text = re.sub(r"\bNew (?:Mexico|England|Jersey|South Wales)\b", " ", text or "")
    return {names[m] for m in pattern.findall(text)}


@lru_cache(maxsize=1)
def _hint_patterns() -> dict[str, re.Pattern[str]]:
    return {c: re.compile(rf"\b(?:{words})\b") for c, words in _HINTS.items()}


def hinted_countries(text: str) -> set[str]:
    """Countries a text points to by an adjective or a large city."""
    return {c for c, pattern in _hint_patterns().items() if pattern.search(text)}


def most_mentioned(counts: dict[str, int], home: str | None = None) -> str:
    best = max(counts.values())
    tied = sorted(c for c, n in counts.items() if n == best)
    return home if home in tied else tied[0]


_TURKEY_THE_BIRD = re.compile(
    r"\bturkeys?\b|\bTurkeys\b|\bThanksgiving\b|\bTurkey (?:Day|Drive|Giveaway|Run|Takeaway|Trot)\b"
)


def _without_known_mistakes(counts: dict[str, int], text: str) -> dict[str, int]:
    """Drop mentions GDELT is known to get wrong: the bird as Turkey, and the Australian city of
    Bathurst as the Gambian capital, which had that name until 1973."""
    wrong = set()
    if _TURKEY_THE_BIRD.search(text) and "TR" not in hinted_countries(text):
        wrong.add("TR")
    if "GM" not in named_countries(text):
        wrong.add("GM")
    return {c: n for c, n in counts.items() if c not in wrong}


def story_country(
    country_counts: dict[str, int], outlet: str, title: str = "", description: str | None = None
) -> str | None:
    """Where the story happens.

    GDELT's place mentions contain mistakes: a turkey trot is filed under Turkey and Damascus,
    Maryland under Syria. So a country other than the outlet's own needs better evidence. Either
    the headline names it, or the summary names it and it is mentioned at least twice, or the text
    points to it and it is mentioned clearly. Otherwise the story is filed under the outlet's home
    country. For an outlet without a known home nothing says which mentions are mistakes, so the
    country stays open unless the text or a great many mentions back it. American places are
    recognized reliably and need no backing. The reviewer settles the rest when reading the article.
    """
    home = outlet_country(outlet)
    text = f"{title} {description or ''}"
    country_counts = _without_known_mistakes(country_counts, text)
    if not country_counts:
        return home
    top = most_mentioned(country_counts, home)
    if top == home:
        return top
    for part, needed in ((title, 1), (description, 2)):
        named = {c: country_counts.get(c, 0) for c in named_countries(part)}
        named = {c: n for c, n in named.items() if n >= needed}
        if named:
            return most_mentioned(named, home)
    if home is None:
        backed = top in named_countries(text) | hinted_countries(text)
        return (
            top if top == "US" or backed or country_counts[top] >= OVERWHELMING_MENTIONS else None
        )
    n, own = country_counts[top], country_counts.get(home, 0)
    if n >= CLEAR_MENTIONS and top in hinted_countries(text):
        return top
    if n >= OVERWHELMING_MENTIONS and n >= 3 * own:
        return top
    # American places are recognized reliably, so two mentions of them are enough.
    enough = 2 if top == "US" else CLEAR_MENTIONS
    if home not in _BORROWED_TOWN_NAMES and own == 0 and n >= enough:
        return top
    return home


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


_AD = (
    r"(?:sponsored|advertorial|advertisement"
    r"|(?:paid|partner|promoted|sponsored) (?:content|post|partnership|story|article))"
)
_AD_LABEL = re.compile(
    rf"^\W*{_AD}\s*(?:[:|\])–—]|-\s|$)"  # "SPONSORED: ...", "[Sponsored] ..."
    rf"|[|(\[–—]\s*{_AD}\W*$"  # "... | Paid content"
    r"|^\W*(?:paid|partner|promoted|sponsored) (?:content|post)\b",  # "Sponsored content by ..."
    re.IGNORECASE,
)


def is_sponsored(title: str, description: str | None) -> bool:
    """Whether the site itself labels the article as an advertisement. A story that only mentions
    a sponsor ("Local bank sponsors toy drive") is not one."""
    return any(_AD_LABEL.search(text.strip()) for text in (title, description or ""))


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
