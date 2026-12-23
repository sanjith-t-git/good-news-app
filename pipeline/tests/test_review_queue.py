import io
import json

import pytest

from pipeline.jobs import review_queue


@pytest.fixture
def calls(monkeypatch):
    seen = []

    class FakeQueue:
        def call(self, name, **args):
            seen.append((name, args))
            return [{"story_id": 7}] if name == "context_queue" else True

    monkeypatch.setattr(review_queue, "Queue", FakeQueue)
    return seen


def test_write_tidies_the_text(calls, monkeypatch, capsys):
    monkeypatch.setattr("sys.stdin", io.StringIO("One  line,\nstill $5,000.\r\n\r\n \nSecond.\n"))
    assert review_queue.main(["write", "7", "--country", "uk"]) == 0
    text = "One line, still $5,000.\n\nSecond."
    assert calls == [
        ("set_country", {"p_story_id": 7, "p_country": "GB", "p_region": "europe"}),
        ("set_context", {"p_story_id": 7, "p_text": text}),
    ]
    assert "story 7 text saved" in capsys.readouterr().out


def test_write_needs_a_text(calls, monkeypatch):
    monkeypatch.setattr("sys.stdin", io.StringIO(" \n\n"))
    with pytest.raises(SystemExit):
        review_queue.main(["write", "7", "--country", "US"])
    assert calls == []


def test_write_needs_a_real_country_or_none(calls, monkeypatch):
    for wrong in ([], ["--country", "XX"], ["--country", "Germany"]):
        monkeypatch.setattr("sys.stdin", io.StringIO("A text."))
        with pytest.raises(SystemExit):
            review_queue.main(["write", "7", *wrong])
    assert calls == []
    assert review_queue.main(["write", "7", "--country", "none"]) == 0
    assert calls[0] == ("set_country", {"p_story_id": 7, "p_country": None, "p_region": None})


def test_unsure_keeps_the_country_as_it_is(calls, monkeypatch):
    monkeypatch.setattr("sys.stdin", io.StringIO("A text."))
    assert review_queue.main(["write", "7", "--country", "unsure"]) == 0
    assert calls == [("set_context", {"p_story_id": 7, "p_text": "A text."})]


def test_notext_and_texts(calls, capsys):
    assert review_queue.main(["notext", "7"]) == 0
    assert calls == [("set_context", {"p_story_id": 7, "p_text": None})]
    capsys.readouterr()
    assert review_queue.main(["texts", "--limit", "5"]) == 0
    assert json.loads(capsys.readouterr().out) == [{"story_id": 7}]
    assert calls[-1] == ("context_queue", {"p_limit": 5})
