"""Make the key that signs notifications and store it as a GitHub secret.

    python -m pipeline.jobs.push_key             # once
    python -m pipeline.jobs.push_key --replace   # a new key: every phone has to sign up again

The key goes straight into the repository's secrets through the GitHub CLI. It is not printed and
not saved on this computer. The public half needs no setting up: the pipeline works it out and
writes it to the database, where the website finds it (pipeline/jobs/notify.py).
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys

from pipeline.notify.push import new_private_key

NAME = "VAPID_PRIVATE_KEY"


def gh(*args: str, stdin: str | None = None) -> str:
    done = subprocess.run(["gh", *args], input=stdin, capture_output=True, text=True, check=False)
    if done.returncode:
        raise SystemExit(f"GitHub said no: {done.stderr.strip()[:300]}")
    return done.stdout


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--replace", action="store_true")
    args = ap.parse_args(argv)
    names = {s["name"] for s in json.loads(gh("secret", "list", "--json", "name"))}
    if NAME in names and not args.replace:
        print("There is a key already. Phones signed up with it, so it was left alone.")
        return 0
    gh("secret", "set", NAME, stdin=new_private_key())
    print("The key is in the GitHub secrets. The next pipeline run switches notifications on.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
