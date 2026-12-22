"""Settings read from environment variables.

Secrets live in GitHub Actions secrets or a git-ignored .env file, never in the
repository. Error messages name missing settings but never print values.
"""

from __future__ import annotations

import os
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path

ALL_SETTINGS = (
    "SUPABASE_URL",
    "SUPABASE_SECRET_KEY",
    "VAPID_PRIVATE_KEY",
    "SENTRY_DSN",
    "SUPABASE_PUBLISHABLE_KEY",
    "REVIEWER_TOKEN",
)


class SettingsError(RuntimeError):
    """Raised when required settings are missing or malformed."""


@dataclass(frozen=True)
class Settings:
    supabase_url: str | None
    supabase_secret_key: str | None
    vapid_private_key: str | None
    sentry_dsn: str | None
    # The update reviewer's restricted access (pipeline/jobs/review_queue.py).
    supabase_publishable_key: str | None = None
    reviewer_token: str | None = None


def with_env_file(path: Path | None = None) -> dict[str, str]:
    """The environment, filled up from the .env file, for jobs somebody starts by hand."""
    path = path or Path(__file__).resolve().parent.parent / ".env"
    found = {}
    if path.is_file():
        for line in path.read_text().splitlines():
            name, sep, value = line.strip().removeprefix("export ").partition("=")
            if sep and not name.startswith("#"):
                found[name.strip()] = value.strip().strip("\"'")
    return {**found, **{k: v for k, v in os.environ.items() if v}}


def load_settings(
    required: Iterable[str] = (),
    env: Mapping[str, str] | None = None,
) -> Settings:
    """Read settings, failing loudly if any name in `required` is missing.

    Each job passes only what it needs, so a job that never sends push
    notifications doesn't need the push keys.
    """
    env = os.environ if env is None else env
    values = {name: (env.get(name) or "").strip() or None for name in ALL_SETTINGS}

    unknown = sorted(set(required) - set(ALL_SETTINGS))
    if unknown:
        raise SettingsError(f"Unknown settings requested: {', '.join(unknown)}")

    missing = sorted(name for name in required if values[name] is None)
    if missing:
        raise SettingsError(f"Missing required settings: {', '.join(missing)}")

    url = values["SUPABASE_URL"]
    if url is not None and not url.startswith("https://"):
        raise SettingsError("SUPABASE_URL must start with https://")

    return Settings(
        supabase_url=url,
        supabase_secret_key=values["SUPABASE_SECRET_KEY"],
        vapid_private_key=values["VAPID_PRIVATE_KEY"],
        sentry_dsn=values["SENTRY_DSN"],
        supabase_publishable_key=values["SUPABASE_PUBLISHABLE_KEY"],
        reviewer_token=values["REVIEWER_TOKEN"],
    )
