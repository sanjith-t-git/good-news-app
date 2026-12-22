"""Let somebody who runs Goody see the numbers page (/numbers).

    python -m pipeline.jobs.make_admin            # asks for the email they sign in with
    python -m pipeline.jobs.make_admin --remove   # takes it away again

They need an account first. No reader can do this for themselves: the database lets nobody change it
through the website (supabase/migrations/20261218000100_row_level_security.sql).
"""

from __future__ import annotations

import argparse
import sys

from pipeline.config import load_settings, with_env_file
from pipeline.db import Supabase


def find_user(db: Supabase, email: str) -> str | None:
    """The id of the account with this email. Accounts are listed by the sign-in service."""
    base = db.base.removesuffix("/rest/v1")
    page = 1
    while True:
        r = db.session.get(
            f"{base}/auth/v1/admin/users",
            params={"page": page, "per_page": 200},
            timeout=db.timeout,
        )
        r.raise_for_status()
        users = r.json()["users"]
        for user in users:
            if (user.get("email") or "").lower() == email:
                return user["id"]
        if len(users) < 200:
            return None
        page += 1


def main(argv: list[str] | None = None, db: Supabase | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--remove", action="store_true")
    args = ap.parse_args(argv)
    db = db or Supabase(load_settings(["SUPABASE_URL", "SUPABASE_SECRET_KEY"], with_env_file()))
    email = input("The email you sign in to Goody with: ").strip().lower()
    user = find_user(db, email) if email else None
    if not user:
        print("No account has that email. Sign in on the website once, then try again.")
        return 1
    db.update("profiles", {"is_admin": not args.remove}, user_id=f"eq.{user}")
    done = "can't see the numbers any more" if args.remove else "can now open /numbers"
    print(f"Done. That account {done}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
