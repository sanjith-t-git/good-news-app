"""Create or revoke the update reviewer's token.

The token lets its holder list pending updates and approve or reject them, nothing else
(supabase/migrations/20261218000500_reviewer_token.sql). Only its SHA-256 hash is stored in the
database. `create` writes the token to the git-ignored .env file as REVIEWER_TOKEN and never
prints it; copy it from there into the environment where the reviewer runs.

    python -m pipeline.jobs.reviewer_token create --label scheduled-reviewer
    python -m pipeline.jobs.reviewer_token revoke-all
"""

from __future__ import annotations

import argparse
import hashlib
import secrets
import sys
from datetime import UTC, datetime
from pathlib import Path

from pipeline.config import load_settings
from pipeline.db import Supabase

ENV_FILE = Path(".env")


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def write_env(path: Path, name: str, value: str) -> None:
    """Set name=value in an env file, replacing an earlier line for the same name."""
    lines = path.read_text().splitlines() if path.exists() else []
    lines = [ln for ln in lines if not ln.startswith(f"{name}=")]
    lines.append(f"{name}={value}")
    path.write_text("\n".join(lines) + "\n")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="command", required=True)
    c = sub.add_parser("create")
    c.add_argument("--label", default="scheduled-reviewer")
    sub.add_parser("revoke-all")
    args = ap.parse_args(argv)

    db = Supabase(load_settings(["SUPABASE_URL", "SUPABASE_SECRET_KEY"]))
    if args.command == "revoke-all":
        rows = db.update(
            "reviewer_tokens", {"revoked_at": datetime.now(UTC).isoformat()}, revoked_at="is.null"
        )
        print(f"revoked {len(rows)} token(s)")
        return 0
    token = secrets.token_urlsafe(32)
    db.insert("reviewer_tokens", {"token_hash": token_hash(token), "label": args.label[:60]})
    write_env(ENV_FILE, "REVIEWER_TOKEN", token)
    print(f"created a reviewer token ({args.label}); saved as REVIEWER_TOKEN in {ENV_FILE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
