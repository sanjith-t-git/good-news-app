"""Fetch the short description publishers set for link previews, and when the article came out.

Only the page head is read (og:description, twitter:description or the meta description, and the
publication time set for search engines).
Full article text is never stored. The fetcher is polite: a plain user agent, short timeouts,
a cap on pages per outlet per GDELT file, and robots.txt is respected. Any failure returns None and
the article keeps its title only.
"""

from __future__ import annotations

import contextlib
import html
import re
import threading
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from html.parser import HTMLParser
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

import requests

from pipeline.fetch.gdelt import USER_AGENT

MAX_BYTES = 300_000
MAX_ROBOTS_BYTES = 500_000
TIMEOUT = (4, 6)  # connect, read
MAX_DESCRIPTION = 400
_TAG = re.compile(r"<[^>]*>?")
# A full date with a time of day. A date alone would be off by up to a day.
_TIME = r"\d{4}-\d\d-\d\d[T ]\d\d:\d\d[^\"'<\\]{0,20}"
_PUBLISHED = (
    re.compile(rf'"datePublished"\s*:\s*"({_TIME})"'),
    re.compile(rf'"published_time"\s*:\s*"({_TIME})"'),
)


class _HeadParser(HTMLParser):
    KEYS = ("og:description", "twitter:description", "description")
    TIME = "article:published_time"

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.found: dict[str, str] = {}
        self.done = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "meta":
            a = {k.lower(): (v or "") for k, v in attrs}
            key = (a.get("property") or a.get("name") or a.get("itemprop") or "").lower()
            if key in ("og:article:published_time", "datepublished"):
                key = self.TIME
            if key in (*self.KEYS, self.TIME) and a.get("content") and key not in self.found:
                self.found[key] = a["content"]
        elif tag == "body":
            self.done = True

    def best(self) -> str | None:
        for k in self.KEYS:
            if self.found.get(k):
                return self.found[k]
        return None


def extract_description(page: str) -> str | None:
    p = _HeadParser()
    with contextlib.suppress(Exception):  # broken markup: keep what was parsed so far
        p.feed(page)
    desc = p.best()
    if not desc:
        return None
    desc = " ".join(_TAG.sub(" ", html.unescape(desc)).split())
    if len(desc) < 25:
        return None
    if len(desc) > MAX_DESCRIPTION:
        desc = desc[: MAX_DESCRIPTION - 1].rsplit(" ", 1)[0] + "…"
    return desc


def extract_published(page: str) -> datetime | None:
    """When the page says the article came out. A time without a zone is read as UTC."""
    p = _HeadParser()
    with contextlib.suppress(Exception):
        p.feed(page)
    found = [p.found.get(p.TIME, "")]
    found += [m[1] for pattern in _PUBLISHED if (m := pattern.search(page))]
    for text in found:
        if not re.match(_TIME, text.strip()):
            continue
        with contextlib.suppress(ValueError, OverflowError):
            at = datetime.fromisoformat(text.strip())
            return (at if at.tzinfo else at.replace(tzinfo=UTC)).astimezone(UTC)
    return None


def _start_of(response: requests.Response, most: int) -> str:
    """The first part of an answer, so that an endless one can't fill the memory."""
    found = b""
    for chunk in response.iter_content(16_384):
        found += chunk
        if len(found) >= most:
            break
    return found[:most].decode("utf-8", errors="replace")


class PreviewFetcher:
    def __init__(self, per_outlet_limit: int = 20, workers: int = 16) -> None:
        self.per_outlet_limit = per_outlet_limit
        self.workers = workers
        self.published: dict[str, datetime] = {}  # by URL, for the pages that say it
        self._robots: dict[str, RobotFileParser | None] = {}
        self._lock = threading.Lock()
        self._host_counts: Counter[str] = Counter()
        self._local = threading.local()

    def start_file(self) -> None:
        """Reset the per-outlet cap, so late files in a long catch-up run still get previews."""
        with self._lock:
            self._host_counts.clear()
            self.published.clear()

    def _session(self) -> requests.Session:
        s = getattr(self._local, "s", None)
        if s is None:
            s = requests.Session()
            s.headers.update({"User-Agent": USER_AGENT, "Accept": "text/html,*/*;q=0.5"})
            self._local.s = s
        return s

    def _allowed(self, url: str) -> bool:
        parts = urlsplit(url)
        origin = f"{parts.scheme}://{parts.netloc}"
        with self._lock:
            known = origin in self._robots
            rp = self._robots.get(origin)
        if not known:
            rp = RobotFileParser()
            try:
                url_robots = origin + "/robots.txt"
                with self._session().get(url_robots, timeout=TIMEOUT, stream=True) as r:
                    if r.status_code in (401, 403):
                        rp = None  # robots.txt itself refused: treat the site as off limits
                    elif r.status_code >= 400:
                        rp.parse([])
                    else:
                        rp.parse(_start_of(r, MAX_ROBOTS_BYTES).splitlines())
            except requests.RequestException:
                rp.parse([])
            with self._lock:
                self._robots[origin] = rp
        return rp is not None and rp.can_fetch(USER_AGENT, url)

    def fetch(self, url: str) -> str | None:
        host = urlsplit(url).netloc.lower()
        with self._lock:
            if self._host_counts[host] >= self.per_outlet_limit:
                return None
            self._host_counts[host] += 1
        try:
            if not self._allowed(url):
                return None
            with self._session().get(url, timeout=TIMEOUT, stream=True) as r:
                if r.status_code != 200 or "html" not in r.headers.get("Content-Type", "html"):
                    return None
                chunks, size = [], 0
                for chunk in r.iter_content(16_384):
                    chunks.append(chunk)
                    size += len(chunk)
                    if size >= MAX_BYTES or b"</head>" in chunk.lower():
                        break
                enc = r.encoding if r.encoding and r.encoding.lower() != "iso-8859-1" else "utf-8"
                page = b"".join(chunks).decode(enc, errors="replace")
            if at := extract_published(page):
                with self._lock:
                    self.published[url] = at
            return extract_description(page)
        except Exception:
            return None

    def fetch_many(self, urls: list[str]) -> dict[str, str | None]:
        with ThreadPoolExecutor(self.workers) as pool:
            return dict(zip(urls, pool.map(self.fetch, urls), strict=True))
