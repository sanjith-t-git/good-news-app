import json

import http_ece
import pytest
import requests
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from py_vapid import Vapid

from pipeline.jobs import notify, push_key
from pipeline.notify import push

PHONE = ec.generate_private_key(ec.SECP256R1())
SECRET = b"0123456789abcdef"
KEY = push.signer(push.new_private_key())


def due(**changes):
    row = {
        "device_id": 1,
        "endpoint": "https://fcm.googleapis.com/fcm/send/abc",
        "p256dh": push.base64url(
            PHONE.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
        ),
        "auth": push.base64url(SECRET),
        "story_id": 145,
        "title": "Orphaned bear cub",
        "category": "animals_wildlife",
        "update_text": "The cub was found and is in care",
        "resolved": False,
        "through": "2026-12-21T12:00:00.123456+00:00",
    }
    return row | changes


class Service(requests.Session):
    """A push service that answers with one status and remembers what it got."""

    def __init__(self, status):
        super().__init__()
        self.status, self.calls = status, []

    def post(self, url, data=None, headers=None, **kwargs):
        self.calls.append((url, data, dict(headers), kwargs))
        answer = requests.Response()
        answer.status_code = self.status
        answer._content = b""
        return answer


def test_message_is_short_and_opens_the_story():
    n = push.message(due())["notification"]
    assert n["title"] == "🐾 Orphaned bear cub"
    assert n["body"] == "The cub was found and is in care"
    assert n["navigate"] == "https://goody-news.vercel.app/story/145"
    ended = push.message(due(resolved=True, category=None, title="word " * 60))["notification"]
    assert ended["body"].startswith("Story completed: The cub")
    assert ended["title"].endswith("word…") and len(ended["title"]) <= push.TITLE_MAX + 2


def test_every_category_has_an_emoji():
    sql = push.__file__.replace(
        "pipeline/notify/push.py", "supabase/migrations/20261218000000_initial_schema.sql"
    )
    with open(sql) as f:
        listed = f.read().split("create type public.story_category as enum (")[1].split(")")[0]
    assert {c.strip(" \n'") for c in listed.split(",")} == set(push.EMOJI)


def test_only_the_phone_can_read_the_message_and_the_signature_is_ours():
    service = Service(201)
    assert push.send(due(), KEY, service) == push.Outcome("sent")
    url, body, headers, kwargs = service.calls[0]
    assert url == "https://fcm.googleapis.com/fcm/send/abc"
    assert b"bear" not in body
    plain = http_ece.decrypt(body, private_key=PHONE, auth_secret=SECRET, version="aes128gcm")
    assert json.loads(plain) == push.message(due())
    low = {k.lower(): v for k, v in headers.items()}
    assert (low["topic"], low["ttl"]) == ("story-145", str(12 * 3600))
    assert Vapid.verify(low["authorization"])
    assert push.public_key(KEY) in low["authorization"]
    assert kwargs["timeout"] == 10


@pytest.mark.parametrize(
    ("status", "result"), [(404, "gone"), (410, "gone"), (429, "failed"), (500, "failed")]
)
def test_answers_of_the_push_service(status, result):
    assert push.send(due(), KEY, Service(status)) == push.Outcome(result, status)


def test_never_calls_an_address_that_is_no_push_service():
    for endpoint in (
        "https://evil.example/x",
        "http://fcm.googleapis.com/x",
        "https://fcm.googleapis.com@evil.example/x",
    ):
        service = Service(201)
        assert push.send(due(endpoint=endpoint), KEY, service).result == "gone"
        assert service.calls == []


def test_one_broken_key_does_not_stop_the_others():
    assert push.send(due(p256dh="A" * 87), KEY, Service(201)).result == "failed"


def test_private_key_survives_being_stored_as_text():
    text = push.new_private_key()
    assert len(text) == 43
    assert push.public_key(push.signer(text)) == push.public_key(push.signer(text))
    assert len(push.public_key(push.signer(text))) == 87


class Database:
    def __init__(self, known=None):
        self.known, self.calls = known, []

    def select(self, table, **_):
        return [{"value": self.known}] if self.known else []

    def insert(self, table, row, **_):
        self.calls.append(("insert", table, row))

    def rpc(self, name, **args):
        self.calls.append((name, args))


def test_writes_down_what_arrived_and_forgets_phones_that_are_gone():
    db = Database()
    answers = {1: "sent", 2: "gone", 3: "failed"}
    rows = [due(device_id=d, story_id=s) for d in (1, 2, 3) for s in (145, 146)]
    tried = []

    def send(row):
        tried.append(row["device_id"])
        return push.Outcome(answers[row["device_id"]], 500 if row["device_id"] == 3 else None)

    result = notify.deliver(db, rows, send)
    assert tried == [1, 1, 2, 3, 3]
    assert result == {"due": 6, "sent": 2, "gone": 1, "failed": 2, "failures": {"500": 2}}
    names = [c[0] for c in db.calls]
    assert names == ["push_sent", "push_sent", "push_gone"]
    # Handed back exactly as it came, or news from the same second would be sent twice.
    assert db.calls[0][1]["p_through"] == "2026-12-21T12:00:00.123456+00:00"


def test_stops_when_nothing_gets_through():
    tried = []
    rows = [due(device_id=d) for d in range(100)]
    notify.deliver(Database(), rows, lambda r: tried.append(r) or push.Outcome("failed", 403))
    assert len(tried) == notify.MAX_FAILURES


def test_public_key_is_written_once():
    db = Database(known="same")
    notify.share_public_key(db, "same")
    assert db.calls == []
    notify.share_public_key(db, "new")
    assert db.calls[0][2]["value"] == "new"


def test_does_nothing_without_a_key(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "x")
    monkeypatch.delenv("VAPID_PRIVATE_KEY", raising=False)
    assert "skipped" in notify.run()


def test_key_is_stored_without_being_shown(monkeypatch, capsys):
    calls = []

    def gh(*args, stdin=None):
        calls.append((args, stdin))
        return json.dumps(existing)

    monkeypatch.setattr(push_key, "gh", gh)
    existing = [{"name": "SUPABASE_URL"}]
    push_key.main([])
    args, secret = calls[-1]
    assert args == ("secret", "set", "VAPID_PRIVATE_KEY") and len(secret) == 43
    assert secret not in capsys.readouterr().out
    existing = [{"name": "VAPID_PRIVATE_KEY"}]
    push_key.main([])
    assert calls[-1][0][:2] == ("secret", "list")
