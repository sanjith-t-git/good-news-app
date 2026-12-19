from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest

from pipeline.fetch import gdelt
from pipeline.fetch.previews import PreviewFetcher
from pipeline.jobs import run as job


@pytest.fixture
def setup(monkeypatch):
    """A run over six files ending `age` ago, with no network, models or database."""

    def make(missing: int | None = None, age: timedelta = timedelta(0)):
        now = datetime.now(UTC) - age
        stamps = [gdelt.format_stamp(now - (5 - i) * gdelt.STEP) for i in range(6)]
        clock = SimpleNamespace(now=0.0)

        def download(stamp):
            clock.now += 60  # each file takes a minute
            if missing is not None and stamp == stamps[missing]:
                raise gdelt.FileNotReady(stamp)
            return b""

        monkeypatch.setattr(
            job, "active_model", lambda: SimpleNamespace(threshold=0.5, feel_coef=None)
        )
        monkeypatch.setattr(gdelt, "latest_stamp", lambda: stamps[-1])
        monkeypatch.setattr(gdelt, "pending_stamps", lambda *a, max_files: stamps[:max_files])
        monkeypatch.setattr(gdelt, "download", download)
        monkeypatch.setattr(gdelt, "parse_file", lambda _: [])
        monkeypatch.setattr(job.time, "monotonic", lambda: clock.now)
        return stamps

    return make


def test_run_stops_starting_files_when_the_time_is_used(setup):
    stamps = setup()
    assert job.run(48, True, max_minutes=3)["files"] == stamps[:3]
    assert job.run(48, True)["files"] == stamps
    assert job.run(2, True, max_minutes=3)["files"] == stamps[:2]


def test_a_new_missing_file_stops_the_run_so_it_is_retried(setup):
    stamps = setup(missing=4)
    assert job.run(48, True)["files"] == stamps[:4]


def test_an_old_missing_file_is_skipped(setup):
    stamps = setup(missing=4, age=timedelta(hours=6))
    assert job.run(48, True)["files"] == stamps[:4] + stamps[5:]


def test_outlet_cap_applies_per_file(monkeypatch):
    f = PreviewFetcher(per_outlet_limit=1)
    tried = []
    monkeypatch.setattr(f, "_allowed", lambda url: tried.append(url))
    for _ in range(2):
        f.start_file()
        f.fetch("https://a.org/1")
        f.fetch("https://a.org/2")
    assert tried == ["https://a.org/1", "https://a.org/1"]
