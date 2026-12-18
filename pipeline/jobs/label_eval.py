"""Blind evaluation batch: what each method would show from the held-out test window.

For every stage 1 survivor published on or after TEST_START (none of them were used in
training), this job works out which articles each method flags, then draws a random sample of
each method's flagged set. The samples are pooled, shuffled and labeled without knowing which
method picked them, so the share labeled good estimates each method's precision on unseen days.

The model needs preview descriptions, which are slow to fetch, so survivors are first scored on
the headline alone and only the top PRESCREEN go on to description fetching and full scoring.

A later model needs its own batch, because an older batch only samples what the older model
flagged. --compare adds a sample of an earlier model's flags, so both are measured on the same
days with labels made at the same time.

    python -m pipeline.jobs.label_eval --model pipeline/models/artifacts/gn-2026-12-18.json
    python -m pipeline.jobs.label_eval --batch 2 --seed 29 \
        --model pipeline/models/artifacts/gn-2026-12-18-v2.json \
        --compare pipeline/models/artifacts/gn-2026-12-18.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from pipeline.fetch.filters import DEFAULT_RULE, passes_stage1
from pipeline.fetch.previews import PreviewFetcher
from pipeline.models.embed import article_text, embed
from pipeline.models.good_news import PROGRESS_WORDS, GoodNewsModel
from pipeline.models.train_good_news import TEST_START

RAW = Path(__file__).resolve().parents[2] / "data" / "raw"
PRESCREEN = 1500
SAMPLES = {"model": 150, "keywords": 75, "tone_only": 50}
SAMPLES_LATER = {"model": 150, "previous": 150}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", type=Path, required=True)
    ap.add_argument("--seed", type=int, default=17)
    ap.add_argument("--batch", type=int, default=1)
    ap.add_argument("--compare", type=Path, help="earlier model to sample as well")
    args = ap.parse_args(argv)
    suffix = "" if args.batch == 1 else str(args.batch)
    previous = GoodNewsModel.load(args.compare) if args.compare else None
    model = GoodNewsModel.load(args.model)
    tone_cut = model.meta["tone_baseline_threshold"]

    cand = pd.read_parquet(RAW / "candidates.parquet")
    cand = cand[pd.to_datetime(cand["published_at"], utc=True) >= TEST_START]
    labeled = set()
    for f in ("label_sample_ordered", "label_round2_ordered", "label_round3_ordered"):
        labeled |= set(pd.read_parquet(RAW / f"{f}.parquet")["record_id"])
    cand = cand[~cand["record_id"].isin(labeled)]
    keep = [
        passes_stage1(t, n, list(th), o, DEFAULT_RULE)
        for t, n, th, o in zip(
            cand["tone"], cand["negative"], cand["themes"], cand["outlet"], strict=True
        )
    ]
    surv = cand[keep].reset_index(drop=True)
    days = (TEST_START.normalize(), pd.to_datetime(surv["published_at"], utc=True).max())
    print(f"test-window survivors: {len(surv)}", flush=True)

    cache = RAW / "eval_title_emb.npy"
    if cache.exists():
        head_emb = np.load(cache)
    else:
        head_emb = embed(surv["title"].tolist(), model=model.embedding_model)
        np.save(cache, head_emb)
    head_p = model.predict_proba(head_emb)
    top = np.argsort(-head_p)[:PRESCREEN]
    if previous:
        top = np.union1d(top, np.argsort(-previous.predict_proba(head_emb))[:PRESCREEN])
    desc = {}
    for f in RAW.glob("eval_descriptions*.parquet"):  # previews fetched for an earlier batch
        desc.update(pd.read_parquet(f).set_index("url")["description"])
    todo = [u for u in surv.loc[top, "url"] if u not in desc]
    desc.update(PreviewFetcher(per_outlet_limit=40, workers=24).fetch_many(todo))
    surv["description"] = surv["url"].map(desc)
    texts = [
        article_text(t, d if isinstance(d, str) else None)
        for t, d in zip(surv.loc[top, "title"], surv.loc[top, "description"], strict=True)
    ]
    surv["p"] = 0.0
    emb = embed(texts, model=model.embedding_model)
    surv.loc[top, "p"] = model.predict_proba(emb)
    surv["shown"] = False
    surv.loc[top, "shown"] = model.is_good(emb)
    surv["p_previous"] = 0.0
    if previous:
        surv.loc[top, "p_previous"] = previous.predict_proba(emb)

    surv["head_p"] = head_p
    # Every scored survivor, kept for the story grouping pairs (pipeline/jobs/label_pairs.py).
    surv.drop(columns=["description"]).assign(
        has_description=surv["description"].notna()
    ).to_parquet(RAW / f"eval_scored{suffix}.parquet", compression="zstd")
    surv[["url", "description"]].dropna().to_parquet(RAW / f"eval_descriptions{suffix}.parquet")

    flagged = {
        "model": surv.index[surv["shown"]],
        "keywords": surv.index[surv["title"].str.contains(PROGRESS_WORDS, regex=True)],
        "tone_only": surv.index[surv["tone"] >= tone_cut],
    }
    if previous:
        flagged["previous"] = surv.index[surv["p_previous"] >= previous.threshold]
    sizes = SAMPLES_LATER if previous else SAMPLES
    rng = np.random.default_rng(args.seed)
    methods: dict[int, list[str]] = {}
    summary = {"survivors": len(surv), "days": str(days), "prescreen": PRESCREEN}
    for name, size in sizes.items():
        idx = flagged[name]
        pick = rng.choice(idx, size=min(size, len(idx)), replace=False)
        for i in pick:
            methods.setdefault(int(i), []).append(name)
        summary[name] = {"flagged": int(len(idx)), "sampled": int(len(pick))}

    out = surv.loc[sorted(methods)].copy()
    out["eval_methods"] = ["|".join(methods[i]) for i in out.index]
    missing = out["description"].isna()
    if missing.any():  # keyword and tone picks outside the prescreen still need a preview
        more = PreviewFetcher(per_outlet_limit=40, workers=24).fetch_many(
            out.loc[missing, "url"].tolist()
        )
        out.loc[missing, "description"] = out.loc[missing, "url"].map(more)
    out = out.sample(frac=1, random_state=args.seed).reset_index(drop=True)
    out["lid"] = range(4001 + 1000 * args.batch, 4001 + 1000 * args.batch + len(out))
    out.to_parquet(RAW / f"label_eval{suffix}_ordered.parquet", compression="zstd")
    (RAW / f"eval_summary{suffix}.json").write_text(json.dumps(summary, indent=1))
    for b in range(0, len(out), 150):
        with open(RAW / "lab" / f"ev{suffix}_b{b // 150 + 1:02d}.txt", "w") as f:
            for r in out.iloc[b : b + 150].itertuples():
                d = r.description[:190] if isinstance(r.description, str) else ""
                f.write(f"{r.lid}|{r.title[:150]}|{d}\n")
    print(json.dumps(summary, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
