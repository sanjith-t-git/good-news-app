"""Fetch and parse GDELT 2.0 Global Knowledge Graph (GKG) files.

The English GKG stream publishes one zipped, tab-separated file every 15 minutes. File names
are UTC timestamps (YYYYMMDDHHMMSS.gkg.csv.zip) on a 15-minute grid. Live runs never guess
names from the clock: the newest name comes from lastupdate.txt, and the run walks the grid
forward from the last processed file up to that name. A listed file can return 404 for a
while after it appears, so a missing file stops the walk and is retried on the next run.
"""

from __future__ import annotations

import html
import io
import re
import zipfile
from collections import Counter
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

import requests

from pipeline.fetch.countries import FIPS_TO_ISO

BASE_URL = "https://data.gdeltproject.org/gdeltv2/"
LASTUPDATE_URL = BASE_URL + "lastupdate.txt"
STEP = timedelta(minutes=15)
USER_AGENT = "good-news-pipeline/0.1 (+https://github.com/sanjith-t-git/good-news-app)"

# GKG 2.1 column positions
COL_ID, COL_DATE, COL_COLLECTION, COL_SOURCE, COL_URL = 0, 1, 2, 3, 4
COL_THEMES, COL_LOCATIONS, COL_ORGS, COL_TONE, COL_TRANSLATION, COL_EXTRAS = 8, 10, 14, 15, 25, 26
N_COLUMNS = 27

_TITLE_RE = re.compile(r"<PAGE_TITLE>(.*?)</PAGE_TITLE>", re.S)
_NAME_RE = re.compile(r"(\d{14})\.gkg\.csv\.zip$")


class FileNotReady(Exception):
    """The file is listed (or due) but the server does not have it yet."""


@dataclass
class GkgRecord:
    record_id: str
    published_at: datetime
    outlet: str
    url: str
    title: str
    tone: float | None
    positive: float | None
    negative: float | None
    polarity: float | None
    word_count: int | None
    themes: list[str] = field(default_factory=list)
    country_counts: dict[str, int] = field(default_factory=dict)
    places: list[str] = field(default_factory=list)
    organizations: list[str] = field(default_factory=list)


# ---------------------------------------------------------------- file names


def stamp_of(name_or_url: str) -> str:
    m = _NAME_RE.search(name_or_url)
    if not m:
        raise ValueError(f"not a GKG file name: {name_or_url}")
    return m.group(1)


def parse_stamp(stamp: str) -> datetime:
    return datetime.strptime(stamp, "%Y%m%d%H%M%S").replace(tzinfo=UTC)


def format_stamp(when: datetime) -> str:
    return when.astimezone(UTC).strftime("%Y%m%d%H%M%S")


def file_url(stamp: str) -> str:
    return f"{BASE_URL}{stamp}.gkg.csv.zip"


def latest_stamp(session: requests.Session | None = None) -> str:
    """Newest GKG file name from lastupdate.txt."""
    s = session or _session()
    resp = s.get(LASTUPDATE_URL, timeout=20)
    resp.raise_for_status()
    for line in resp.text.splitlines():
        parts = line.split()
        if parts and parts[-1].endswith(".gkg.csv.zip"):
            return stamp_of(parts[-1])
    raise RuntimeError("lastupdate.txt lists no GKG file")


def stamps_between(after: str, up_to: str) -> list[str]:
    """Grid stamps strictly after `after`, up to and including `up_to`."""
    start, end = parse_stamp(after), parse_stamp(up_to)
    out, t = [], start + STEP
    while t <= end:
        out.append(format_stamp(t))
        t += STEP
    return out


def pending_stamps(last_done: str | None, newest: str, max_files: int = 8) -> list[str]:
    """Files to process on this run. With no history, only the newest file is taken."""
    if last_done is None:
        return [newest]
    return stamps_between(last_done, newest)[:max_files]


# ---------------------------------------------------------------- download and parse


def _session() -> requests.Session:
    s = requests.Session()
    s.headers["User-Agent"] = USER_AGENT
    return s


def download(stamp: str, session: requests.Session | None = None, timeout: float = 60) -> bytes:
    s = session or _session()
    resp = s.get(file_url(stamp), timeout=timeout)
    if resp.status_code == 404:
        raise FileNotReady(stamp)
    resp.raise_for_status()
    return resp.content


def read_rows(zipped: bytes) -> list[list[str]]:
    with zipfile.ZipFile(io.BytesIO(zipped)) as zf:
        name = zf.namelist()[0]
        raw = zf.read(name)
    text = raw.decode("utf-8", errors="replace")
    rows = []
    for line in text.split("\n"):
        if not line:
            continue
        cols = line.rstrip("\r").split("\t")
        if len(cols) >= N_COLUMNS:
            rows.append(cols)
    return rows


def _float(s: str) -> float | None:
    try:
        return float(s)
    except ValueError:
        return None


def parse_tone(field_: str) -> tuple[float | None, ...]:
    parts = field_.split(",")
    vals = [_float(p) for p in parts[:7]] + [None] * (7 - len(parts[:7]))
    tone, pos, neg, pol, _, _, wc = vals
    return tone, pos, neg, pol, (int(wc) if wc is not None else None)


def parse_themes(field_: str) -> list[str]:
    seen: dict[str, None] = {}
    for item in field_.split(";"):
        if item:
            seen.setdefault(item.split(",", 1)[0], None)
    return list(seen)


def parse_locations(field_: str) -> tuple[dict[str, int], list[str]]:
    """Mention counts per ISO country, and place names below country level.

    Entry format: Type#FullName#CountryCode#ADM1#ADM2#Lat#Long#FeatureID#Offset.
    Types 1 (country) and 4/5 (world city/state) use FIPS codes; 2 and 3 are US places.
    """
    counts: Counter[str] = Counter()
    places: dict[str, None] = {}
    for item in field_.split(";"):
        parts = item.split("#")
        if len(parts) < 3:
            continue
        loc_type, full_name, code = parts[0], parts[1], parts[2]
        iso = "US" if loc_type in ("2", "3") else FIPS_TO_ISO.get(code)
        if iso:
            counts[iso] += 1
        if loc_type != "1" and full_name:
            places.setdefault(full_name.split(",")[0].strip().lower(), None)
    return dict(counts), list(places)


def parse_orgs(field_: str) -> list[str]:
    seen: dict[str, None] = {}
    for item in field_.split(";"):
        if item:
            seen.setdefault(item.rsplit(",", 1)[0].strip().lower(), None)
    return list(seen)


def parse_title(extras: str) -> str:
    m = _TITLE_RE.search(extras)
    if not m:
        return ""
    # Titles arrive HTML-escaped, sometimes twice.
    return " ".join(html.unescape(html.unescape(m.group(1))).split())


def parse_record(cols: list[str]) -> GkgRecord | None:
    if cols[COL_COLLECTION] != "1" or cols[COL_TRANSLATION]:
        return None  # web articles from the English stream only
    title = parse_title(cols[COL_EXTRAS])
    url = cols[COL_URL].strip()
    if not title or not url.startswith(("http://", "https://")):
        return None
    tone, pos, neg, pol, wc = parse_tone(cols[COL_TONE])
    counts, places = parse_locations(cols[COL_LOCATIONS])
    return GkgRecord(
        record_id=cols[COL_ID],
        published_at=parse_stamp(cols[COL_DATE]),
        outlet=cols[COL_SOURCE].strip().lower(),
        url=url,
        title=title,
        tone=tone,
        positive=pos,
        negative=neg,
        polarity=pol,
        word_count=wc,
        themes=parse_themes(cols[COL_THEMES]),
        country_counts=counts,
        places=places,
        organizations=parse_orgs(cols[COL_ORGS]),
    )


def parse_file(zipped: bytes) -> list[GkgRecord]:
    out = []
    for cols in read_rows(zipped):
        rec = parse_record(cols)
        if rec is not None:
            out.append(rec)
    return out
