"""Web push messages: what a notification says, and sending one to a phone's push service.

A message is encrypted for the one browser that asked for it and signed with our private key, so
the push service in between can't read it and nobody else can send in our name. The body follows
the Declarative Web Push format: newer iPhones show it by themselves, and the site's service
worker (web/public/sw.js) reads the same fields everywhere else.
"""

from __future__ import annotations

import base64
import json
import re
from dataclasses import dataclass

import requests
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from py_vapid import Vapid
from pywebpush import WebPushException, webpush

SITE = "https://goody-news.vercel.app"
KEEP_HOURS = 12  # a phone that is off this long doesn't get the message any more
TITLE_MAX = 80
BODY_MAX = 160
EMOJI = {
    "animals_wildlife": "🐾",
    "environment_climate": "🌱",
    "health_medicine": "🩺",
    "science_space": "🔭",
    "community": "🤝",
    "education": "📚",
    "innovation_technology": "💡",
    "rescue_recovery": "🛟",
    "culture_heritage": "🎨",
    "human_rights_peace": "🕊️",
}
# The database accepts only these too (push_devices.endpoint).
SERVICES = re.compile(
    r"^https://(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com"
    r"|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/[!-~]+$"
)


@dataclass(frozen=True)
class Outcome:
    """sent, gone (this address will never work again) or failed (worth another try)."""

    result: str
    status: int | None = None


def base64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def new_private_key() -> str:
    number = ec.generate_private_key(ec.SECP256R1()).private_numbers().private_value
    return base64url(number.to_bytes(32, "big"))


def signer(private_key: str) -> Vapid:
    return Vapid.from_string(private_key)


def public_key(key: Vapid) -> str:
    """The half that browsers need to subscribe. It is no secret."""
    return base64url(key.public_key.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint))


def shorten(text: str, most: int) -> str:
    text = " ".join(text.split())
    if len(text) <= most:
        return text
    return text[: most - 1].rsplit(" ", 1)[0].rstrip(",;:-–—") + "…"


def message(due: dict) -> dict:
    """The notification for one row of push_due()."""
    text = due["update_text"]
    return {
        "web_push": 8030,  # marks the declarative format
        "notification": {
            "title": f"{EMOJI.get(due['category'], '🌰')} {shorten(due['title'], TITLE_MAX)}",
            "body": shorten(f"Story completed: {text}" if due["resolved"] else text, BODY_MAX),
            "navigate": f"{SITE}/story/{due['story_id']}",
            "tag": f"story-{due['story_id']}",
            "lang": "en",
            "dir": "ltr",
        },
    }


def send(due: dict, key: Vapid, session: requests.Session, timeout: float = 10) -> Outcome:
    if not SERVICES.match(due["endpoint"]):
        return Outcome("gone")
    try:
        webpush(
            {
                "endpoint": due["endpoint"],
                "keys": {"p256dh": due["p256dh"], "auth": due["auth"]},
            },
            json.dumps(message(due), ensure_ascii=False),
            vapid_private_key=key,
            vapid_claims={"sub": SITE},  # filled in for this one address, so never shared
            ttl=KEEP_HOURS * 3600,
            timeout=timeout,
            # A newer message about the same story replaces one that is still waiting.
            headers={"Topic": f"story-{due['story_id']}", "Urgency": "normal"},
            requests_session=session,
        )
    except WebPushException as exc:
        status = None if exc.response is None else exc.response.status_code
        return Outcome("gone" if status in (404, 410) else "failed", status)
    except (requests.RequestException, ValueError):  # no connection, or a key that isn't one
        return Outcome("failed")
    return Outcome("sent")
