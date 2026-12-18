"""Tune story grouping and the meaningful update rule on labeled follow-up articles.

data/labels/followups.csv holds every follow-up article (an article that joined an existing
story) from five weeks of past news grouped with the first rule (build_story_history.py).
Each is labeled against the story's first article:
- x: a different story that was wrongly joined
- n: the same story, nothing new (a copy, a rewrite, the same news a day later)
- u: the same story, a meaningful new development
- r: the same story, a development that finishes it

Grouping: rules are compared on the earlier weeks and the chosen one is checked on the
later weeks (time split at SPLIT). Join precision is the share of joins that are right;
"kept" is how many right joins of the first rule a stricter rule still makes (recall
relative to the first rule; data/labels/pairs.csv gives absolute pair recall).

Update rule: each story's right articles are replayed in time order through
tracking.decide(), with novelty measured against the story's earlier right articles. With
20 real updates in the sample the thresholds are a starting point, to be retuned on live data
(PLAN section 11), and the reported precision and recall are in-sample.

Writes pipeline/models/grouping.json and pipeline/models/tracking.json.

    python -m pipeline.models.tune_tracking
"""

from __future__ import annotations

import json
import sys
from dataclasses import asdict
from itertools import product
from pathlib import Path

import numpy as np
import pandas as pd

from pipeline.models.embed import article_text
from pipeline.models.grouping import _specific
from pipeline.models.tracking import Earlier, RecentUpdate, StageModel, TrackingConfig, decide
from pipeline.models.train_good_news import cached_embeddings, wilson

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"
MODELS = Path(__file__).resolve().parent
SPLIT = pd.Timestamp("2026-12-01", tz="UTC")
TARGET_JOIN_PRECISION = 0.88
HISTORY_EMB_CACHE = RAW / "history_classifier_emb.npz"


def load() -> tuple[pd.DataFrame, pd.DataFrame, np.ndarray]:
    h = pd.read_parquet(RAW / "history_articles.parquet")
    emb = np.load(RAW / "history_grouping_emb.npy").astype(np.float32)
    lab = pd.read_csv(ROOT / "data" / "labels" / "followups.csv")
    row = pd.Series(h.index, index=h["record_id"])
    lab["row"] = lab["record_id"].map(row)
    assert lab["row"].notna().all(), "history_articles.parquet does not match the labels"
    return h, lab.set_index("row"), emb


def follow_features(h: pd.DataFrame, lab: pd.DataFrame, emb: np.ndarray) -> pd.DataFrame:
    def ents(i: int) -> set[str]:
        return _specific({x.lower() for x in [*h.at[i, "places"], *h.at[i, "organizations"]]})

    out = []
    for i, r in lab.iterrows():
        prev = h.index[(h["story"] == h.at[i, "story"]) & (h.index < i)]
        seen = set().union(*[ents(j) for j in prev])
        out.append(
            {
                "row": i,
                "label": r["label"],
                "t": h.at[i, "published_at"],
                "first_sim": float(emb[prev[0]] @ emb[i]),
                "shared": bool(seen & ents(i)),
            }
        )
    f = pd.DataFrame(out)
    f["right"] = f["label"] != "x"
    f["update"] = f["label"].isin(["u", "r"])
    return f


def grouping_table(f: pd.DataFrame) -> list[dict]:
    rows = []
    for a, b in product((0.80, 0.82, 0.84, 0.85, 0.86, 0.88, 0.90), (None, 0.76, 0.78, 0.80, 0.82)):
        if b is not None and b >= a:
            continue
        joins = f["first_sim"] >= a
        if b is not None:
            joins |= (f["first_sim"] >= b) & f["shared"]
        row = {"threshold": a, "entity_threshold": b}
        for part, sel in (("early", f["t"] < SPLIT), ("late", f["t"] >= SPLIT)):
            m = joins & sel
            right = f["right"] & sel
            row[part] = {
                "joins": int(m.sum()),
                "precision": round(float(f.loc[m, "right"].mean()), 3) if m.any() else None,
                "kept": int((m & f["right"]).sum()),
                "of": int(right.sum()),
                "updates_kept": int((m & f["update"]).sum()),
                "updates": int((f["update"] & sel).sum()),
            }
        rows.append(row)
    return rows


def choose_grouping(table: list[dict]) -> dict:
    ok = [r for r in table if (r["early"]["precision"] or 0) >= TARGET_JOIN_PRECISION]
    return max(ok, key=lambda r: (r["early"]["kept"], r["early"]["precision"]))


def pair_check(threshold: float, entity_threshold: float | None) -> dict:
    """The chosen rule on the labeled pairs (pairwise, so the anchor is the other article)."""
    p = pd.read_csv(ROOT / "data" / "labels" / "pairs.csv")
    p = p[p["label"] != "unsure"]
    same = (p["label"] == "same").to_numpy()
    w = p["weight"].to_numpy(dtype=float)
    cos = p["cosine"].to_numpy()
    guard = (p["same_country"] | p["shared_place"] | p["shared_org"]).to_numpy(dtype=bool)
    shared = (p["shared_place"] | p["shared_org"]).to_numpy(dtype=bool)
    m = (cos >= threshold) & guard
    if entity_threshold is not None:
        m |= (cos >= entity_threshold) & shared
    return {
        "precision": round(float((w * m * same).sum() / max((w * m).sum(), 1e-9)), 3),
        "recall": round(float((w * m * same).sum() / max((w * same).sum(), 1e-9)), 3),
        "note": "shared places here still count states, so the pair check is approximate",
    }


def stage_scores(h: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
    texts = [
        article_text(t, d if isinstance(d, str) else None)
        for t, d in zip(h["title"], h["description"], strict=True)
    ]
    emb = cached_embeddings(texts, HISTORY_EMB_CACHE)
    prog = StageModel.load(MODELS / "artifacts" / "progress.json").predict_proba(emb)
    res = StageModel.load(MODELS / "artifacts" / "resolution.json").predict_proba(emb)
    return prog, res


def replay(
    h: pd.DataFrame, lab: pd.DataFrame, emb: np.ndarray, prog, res, cfg: TrackingConfig
) -> pd.DataFrame:
    """Run the update rule over each story's right articles, oldest first."""
    rows = []
    right = set(lab.index[lab["label"] != "x"])
    for _sid, g in h[h["story"].isin(h.loc[list(right), "story"])].groupby("story"):
        members = [i for i in g.index if i not in lab.index or i in right]  # start + right
        updates: list[RecentUpdate] = []
        state: dict[int, tuple[float | None, bool]] = {}
        first_finished = res[members[0]] >= cfg.resolution_min
        for k, i in enumerate(members):
            t = h.at[i, "published_at"].to_pydatetime()
            earlier = [
                Earlier(
                    j,
                    h.at[j, "outlet"],
                    h.at[j, "published_at"].to_pydatetime(),
                    float(emb[j] @ emb[i]),
                    state[j][0],
                    state[j][1],
                )
                for j in members[:k]
            ]
            d = decide(
                i,
                h.at[i, "outlet"],
                t,
                float(prog[i]),
                float(res[i]),
                earlier,
                updates,
                cfg,
                first_report_finished=bool(first_finished),
            )
            state[i] = (d.novelty, False)
            if d.attach_to_update is not None:
                state[i] = (d.novelty, True)
            if d.meaningful:
                updates.append(RecentUpdate(len(updates) + 1, d.new_update_articles, t))
                for j in d.new_update_articles:
                    state[j] = (state[j][0], True)
            if k:
                rows.append(
                    {
                        "row": i,
                        "label": lab.at[i, "label"],
                        "posted": d.meaningful,
                        "covered": d.meaningful or d.attach_to_update is not None,
                        "suggest": d.suggest_resolution,
                        "novelty": d.novelty,
                        "progress": float(prog[i]),
                        "resolution": float(res[i]),
                    }
                )
    return pd.DataFrame(rows)


def update_metrics(r: pd.DataFrame) -> dict:
    pos = r["label"].isin(["u", "r"])
    posted = r["posted"]
    tp = int((posted & pos).sum())
    out = {
        "updates_posted": int(posted.sum()),
        "true_updates": int(pos.sum()),
        "precision": round(tp / max(int(posted.sum()), 1), 3),
        "precision_interval": [round(x, 3) for x in wilson(tp, int(posted.sum()))],
        "recall": round(tp / max(int(pos.sum()), 1), 3),
        "recall_interval": [round(x, 3) for x in wilson(tp, int(pos.sum()))],
    }
    sug = r["suggest"]
    fin = r["label"] == "r"
    out["resolution"] = {
        "suggested": int(sug.sum()),
        "right": int((sug & fin).sum()),
        "finishing_updates": int(fin.sum()),
    }
    return out


# The live proposal rule (see main).
PROPOSER = {
    "novelty_min": 0.05,
    "min_gap_hours": 12,
    "progress_min": 0.0,
    "corroborating_outlets": 99,
}


def main() -> int:
    h, lab, emb = load()
    f = follow_features(h, lab, emb)
    table = grouping_table(f)
    chosen = choose_grouping(table)
    grouping = {
        "rule": "anchor",
        "threshold": chosen["threshold"],
        "entity_threshold": chosen["entity_threshold"],
        "target_join_precision": TARGET_JOIN_PRECISION,
        "split": str(SPLIT.date()),
        "chosen": chosen,
        "first_rule": {
            "rule": "moving centroid",
            "threshold": 0.80,
            "early_precision": round(float(f.loc[f["t"] < SPLIT, "right"].mean()), 3),
            "late_precision": round(float(f.loc[f["t"] >= SPLIT, "right"].mean()), 3),
        },
        "pairs": pair_check(chosen["threshold"], chosen["entity_threshold"]),
        "table": table,
    }
    (MODELS / "grouping.json").write_text(json.dumps(grouping, indent=1))

    prog, res = stage_scores(h)
    results = []
    grid = product((0.0, 0.05, 0.1, 0.15), (0, 12, 24, 48, 72), (0.0, 0.5, 0.8), (2, 3, 99))
    for nov, gap, pmin, corro in grid:
        cfg = TrackingConfig(
            novelty_min=nov, min_gap_hours=gap, progress_min=pmin, corroborating_outlets=corro
        )
        m = update_metrics(replay(h, lab, emb, prog, res, cfg))
        f1 = 2 * m["precision"] * m["recall"] / max(m["precision"] + m["recall"], 1e-9)
        results.append((f1, m["precision"], asdict(cfg), m))
    best = max(results, key=lambda x: (x[0], x[1]))
    # The rule only proposes updates; a reviewer decides (story tracking report, section 7). So
    # it is set for recall, not F1: the best-F1 rule held back half the real updates before the
    # reviewer saw them.
    cfg = TrackingConfig(**PROPOSER)
    chosen = next(x for x in results if x[2] == asdict(cfg))
    labeled = replay(h, lab, emb, prog, res, cfg)
    tracking = asdict(cfg) | {
        "chosen_by": (
            "Proposer for the review queue, set for recall: any follow-up 12h or more after the "
            "story's previous article that is not a near copy (novelty >= 0.05). See section 7 "
            "of docs/story-tracking-report.md."
        ),
        "metrics": chosen[3],
        "best_f1_rule": {"config": best[2], "metrics": best[3]},
        "grid": [{"f1": round(x[0], 3), "config": x[2], "metrics": x[3]} for x in results],
    }
    (MODELS / "tracking.json").write_text(json.dumps(tracking, indent=1))
    labeled.to_parquet(RAW / "tracking_replay.parquet")
    print(
        json.dumps(
            {
                "grouping": {k: grouping[k] for k in ("chosen", "first_rule", "pairs")},
                "tracking": asdict(cfg),
                "update_metrics": chosen[3],
            },
            indent=1,
            default=str,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
