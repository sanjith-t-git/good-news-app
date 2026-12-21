"""Daily upkeep: quiet stories, cleanup and the health summary.

1. Stories with no meaningful update for 60 days become quiet (they come back to developing
   when news arrives). Proposed updates nobody reviewed within a day expire, and science picks
   after 36 hours.
2. Cleanup: storyless articles after 3 days; embeddings and centroids of finished or long
   inactive stories; pipeline run rows after 90 days; phones that haven't opened Goody for
   half a year.
3. Health summary of the last 24 hours, saved on the job's pipeline_runs row for the admin
   page: runs and their success rate, articles fetched, good news, new stories, updates.

    python -m pipeline.jobs.daily
"""

from __future__ import annotations

import json
import logging
import sys
from datetime import UTC, datetime, timedelta

from pipeline.config import load_settings
from pipeline.db import Supabase
from pipeline.models.science import active_science_model

log = logging.getLogger("pipeline.daily")
QUIET_DAYS = 60
EXPIRE_HOURS = 24
SCIENCE_HOURS = 36


def health_summary(runs: list[dict]) -> dict:
    """Totals over the given pipeline_runs rows of the 15-minute job."""
    done = [r for r in runs if r["status"] in ("succeeded", "failed")]
    ok = sum(r["status"] == "succeeded" for r in done)
    return {
        "runs": len(runs),
        "succeeded": ok,
        "failed": len(done) - ok,
        "still_running": len(runs) - len(done),
        "success_rate": round(ok / len(done), 3) if done else None,
        "articles_fetched": sum(r["articles_fetched"] for r in runs),
        "good_news": sum(r["good_news"] for r in runs),
        "new_stories": sum(r["new_stories"] for r in runs),
        "updates": sum(r["updates"] for r in runs),
    }


def run() -> dict:
    db = Supabase(load_settings(["SUPABASE_URL", "SUPABASE_SECRET_KEY"]))
    run_id = db.insert("pipeline_runs", {"job": "daily"})[0]["id"]
    status, details = "failed", {}
    try:
        details["quiet"] = db.rpc("mark_quiet_stories", p_days=QUIET_DAYS)
        details["expired_updates"] = db.rpc("expire_pending_updates", p_hours=EXPIRE_HOURS)
        if active_science_model():
            details["expired_science"] = db.rpc("expire_science_candidates", p_hours=SCIENCE_HOURS)
        details["cleanup"] = db.rpc("cleanup_pipeline_data")
        if db.select("pipeline_state", key="eq.push_public_key", select="key"):
            details["old_devices"] = db.rpc("forget_old_push_devices")
        since = (datetime.now(UTC) - timedelta(hours=24)).isoformat()
        runs = db.select(
            "pipeline_runs",
            job="eq.run",
            started_at=f"gte.{since}",
            select="status,articles_fetched,good_news,new_stories,updates",
        )
        details["last_24h"] = health_summary(runs)
        status = "succeeded"
        return details
    finally:
        db.update(
            "pipeline_runs",
            {"finished_at": datetime.now(UTC).isoformat(), "status": status, "details": details},
            id=f"eq.{run_id}",
        )


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    print(json.dumps(run(), indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
