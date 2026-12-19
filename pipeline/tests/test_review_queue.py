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
    assert review_queue.main(["write", "7"]) == 0
    text = "One line, still $5,000.\n\nSecond."
    assert calls == [("set_context", {"p_story_id": 7, "p_text": text})]
    assert "story 7 text saved" in capsys.readouterr().out


def test_write_needs_a_text(calls, monkeypatch):
    monkeypatch.setattr("sys.stdin", io.StringIO(" \n\n"))
    with pytest.raises(SystemExit):
        review_queue.main(["write", "7"])
    assert calls == []


def test_notext_and_texts(calls, capsys):
    assert review_queue.main(["notext", "7"]) == 0
    assert calls == [("set_context", {"p_story_id": 7, "p_text": None})]
    capsys.readouterr()
    assert review_queue.main(["texts", "--limit", "5"]) == 0
    assert json.loads(capsys.readouterr().out) == [{"story_id": 7}]
    assert calls[-1] == ("context_queue", {"p_limit": 5})
