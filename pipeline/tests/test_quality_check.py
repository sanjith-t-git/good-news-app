import random
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import numpy as np

from pipeline.jobs.quality_check import run_report, story_report
from pipeline.jobs.run import Scored, left_out

START = datetime(2026, 12, 18, 21, tzinfo=UTC)


def run_row(minutes, status="succeeded", errors=()):
    return {
        "started_at": (START + timedelta(minutes=minutes)).isoformat(),
        "status": status,
        "articles_fetched": 10,
        "good_news": 1,
        "new_stories": 1,
        "updates": 0,
        "errors": list(errors),
    }


def test_missing_starts_and_gaps_are_counted():
    runs = [run_row(0), run_row(15, "failed"), run_row(90, errors=[{"error": "not published"}])]
    r = run_report(runs, START, START + timedelta(minutes=120))
    assert r["success_rate"] == 0.667
    assert (r["expected"], r["started_share"]) == (8, 0.375)
    assert r["longest_gap_minutes"] == 75
    assert r["missing_files"] == 1


def test_no_runs_at_all():
    r = run_report([], START, START + timedelta(hours=2))
    assert r["started_share"] == 0 and r["longest_gap_minutes"] == 120


def test_story_shares():
    base = {"category": None, "country": None, "context": None, "context_checked_at": None}
    r = story_report([base, {**base, "context": "Text", "context_checked_at": "x"}], 12)
    assert r["per_day"] == 4
    assert (r["with_text"], r["text_not_reached"]) == (0.5, 0.5)


def test_left_out_keeps_the_closest_and_a_few_others():
    def item(n, p, feel):
        rec = SimpleNamespace(url=f"https://a.org/{n}")
        return Scored(rec, f"Title {n}", None, p, np.array([feel]))

    model = SimpleNamespace(threshold=0.6, feel_good=lambda e: e[:, 0])
    rest = [item(0, 0.1, 0.99), item(1, 0.9, 0.8), item(2, 0.9, 0.7), item(3, 0.7, 0.2)]
    rest += [item(n, 0.1, 0.1) for n in range(4, 10)]
    got = left_out(rest, model, random.Random(1))
    assert [g["title"] for g in got[:3]] == ["Title 1", "Title 2", "Title 3"]
    assert [g["pick"] for g in got] == ["near"] * 3 + ["random"] * 2
    assert left_out([], model, random.Random(1)) == []
