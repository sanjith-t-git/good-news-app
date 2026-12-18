"""Train, calibrate and evaluate the good-news model from data/labels/articles.csv.

Sampling design (see docs/model-report.md):
- Every labeled article carries `weight`, the inverse of its chance of being picked for
  labeling, so weighted counts estimate counts in the whole article stream.
- Articles published before TEST_START train the model. Articles from TEST_START on are never
  used for fitting, calibration or the threshold: the random ones (round 1) estimate recall,
  and the blind evaluation batch (random samples of what each method flags) estimates precision.
- The live pipeline runs the model only on articles that pass stage 1, so calibration, the
  threshold and all precision figures are computed on stage 1 survivors.

    python -m pipeline.models.train_good_news --version gn-2026-12-18-v3 --feel-good-share 0.14
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold

from pipeline.fetch.filters import BLOCKED_OUTLETS, DEFAULT_RULE, Stage1Rule
from pipeline.models.embed import CLASSIFIER, article_text, embed
from pipeline.models.good_news import (
    ARTIFACT_DIR,
    PROGRESS_WORDS,
    GoodNewsModel,
)

ROOT = Path(__file__).resolve().parents[2]
LABELS = ROOT / "data" / "labels" / "articles.csv"
DESCRIPTIONS = ROOT / "data" / "raw" / "label_descriptions.parquet"
EMB_CACHE = ROOT / "data" / "raw" / "label_embeddings_base.npz"
TEST_START = pd.Timestamp("2026-12-10", tz="UTC")
TARGET_PRECISION = 0.85
MARGIN = 0.03  # aim for 0.88 out of fold, so the held-out figure has some room
C_GRID = (0.1, 0.3, 1.0, 3.0, 10.0)
WEIGHT_CAP = 20.0
FEEL_C = 1.0
SCORED_WEEK = ROOT / "data" / "raw" / "eval_scored2.parquet"
SCORED_WEEK_PREVIEWS = ROOT / "data" / "raw" / "eval_descriptions2.parquet"


@dataclass
class Data:
    df: pd.DataFrame
    emb: np.ndarray
    y: np.ndarray
    w: np.ndarray
    stage1: np.ndarray


def stage1_mask(df: pd.DataFrame, rule: Stage1Rule = DEFAULT_RULE) -> np.ndarray:
    """passes_stage1, recomputed from the columns stored in articles.csv."""
    floor = np.where(df["positive_theme"], rule.min_tone_with_positive_theme, rule.min_tone)
    return (
        df["tone"].notna()
        & ~df["outlet"].isin(BLOCKED_OUTLETS)
        & ~df["blocked_theme"].astype(bool)
        & ~(df["negative"] > rule.max_negative)
        & (df["tone"] >= floor)
    ).to_numpy()


def load(path: Path = LABELS) -> Data:
    df = pd.read_csv(path)
    df["published_at"] = pd.to_datetime(df["published_at"], utc=True)
    desc = pd.read_parquet(DESCRIPTIONS).set_index("url")["description"]
    descs = [d if isinstance(d, str) else None for d in df["url"].map(desc)]
    df["has_description"] = [d is not None for d in descs]
    texts = [article_text(t, d) for t, d in zip(df["title"], descs, strict=True)]
    emb = cached_embeddings(texts)
    y = (df["label"] == "good").astype(int).to_numpy()
    return Data(df, emb, y, df["weight"].to_numpy(dtype=float), stage1_mask(df))


def cached_embeddings(texts: list[str], cache_path: Path = EMB_CACHE) -> np.ndarray:
    cache: dict[str, np.ndarray] = {}
    if cache_path.exists():
        z = np.load(cache_path, allow_pickle=False)
        cache = dict(zip(z["texts"].tolist(), z["vecs"], strict=True))
    missing = sorted({t for t in texts if t not in cache})
    if missing:
        for t, v in zip(missing, embed(missing, model=CLASSIFIER), strict=True):
            cache[t] = v
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        keys = list(cache)
        np.savez_compressed(
            cache_path, texts=np.array(keys), vecs=np.vstack([cache[k] for k in keys])
        )
    return np.vstack([cache[t] for t in texts]).astype(np.float64)


# ---------------------------------------------------------------- fitting


def fit_lr(emb, y, w, c: float) -> LogisticRegression:
    lr = LogisticRegression(C=c, max_iter=5000, class_weight="balanced")
    return lr.fit(emb, y, sample_weight=w)


def _hgb() -> HistGradientBoostingClassifier:
    return HistGradientBoostingClassifier(
        max_iter=300,
        learning_rate=0.05,
        max_leaf_nodes=15,
        l2_regularization=1.0,
        class_weight="balanced",
        random_state=0,
    )


def oof_scores(kind: str, emb, y, w, c: float = 1.0, seed: int = 0) -> np.ndarray:
    """Out-of-fold raw scores: LR logits, or HGB log-odds."""
    out = np.zeros(len(y))
    for tr, te in StratifiedKFold(5, shuffle=True, random_state=seed).split(emb, y):
        if kind == "lr":
            out[te] = fit_lr(emb[tr], y[tr], w[tr], c).decision_function(emb[te])
        else:
            hgb = _hgb().fit(emb[tr], y[tr], sample_weight=w[tr])
            p = np.clip(hgb.predict_proba(emb[te])[:, 1], 1e-6, 1 - 1e-6)
            out[te] = np.log(p / (1 - p))
    return out


def platt(scores: np.ndarray, y: np.ndarray, w: np.ndarray) -> tuple[float, float]:
    """Weighted Platt scaling: p = sigmoid(a * score + b)."""
    m = LogisticRegression(C=1e6, max_iter=1000)
    m.fit(scores.reshape(-1, 1), y, sample_weight=w)
    return float(m.coef_[0, 0]), float(m.intercept_[0])


def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


# ---------------------------------------------------------------- metrics


def weighted_pr(flag, y, w) -> tuple[float, float]:
    flag = np.asarray(flag, dtype=bool)
    tp = float(np.sum(w * flag * y))
    fp = float(np.sum(w * flag * (1 - y)))
    fn = float(np.sum(w * ~flag * y))
    precision = tp / (tp + fp) if tp + fp else float("nan")
    recall = tp / (tp + fn) if tp + fn else float("nan")
    return precision, recall


def weighted_ap(scores, y, w) -> float:
    """Weighted average precision (area under the precision-recall curve)."""
    order = np.argsort(-scores, kind="stable")
    y, w = y[order], w[order]
    tp = np.cumsum(w * y)
    fp = np.cumsum(w * (1 - y))
    prec = tp / (tp + fp)
    return float(np.sum(prec * w * y) / np.sum(w * y))


def pick_threshold(scores, y, w, target: float, grid, min_positives: int = 20) -> float:
    """Lowest threshold (most recall) whose weighted precision on everything at or above it
    meets the target, among thresholds that keep at least `min_positives` labeled good
    articles, so the top few rows alone cannot decide it."""
    best = float("nan")
    for t in grid[::-1]:
        flag = scores >= t
        if flag.sum() == 0 or (flag * y).sum() < min_positives:
            continue
        p, _ = weighted_pr(flag, y, w)
        if p >= target:
            best = float(t)
    return best


def bootstrap_pr(flag, y, w, n: int = 2000, seed: int = 0) -> dict:
    """Point estimates with 90% bootstrap intervals (resampling labeled rows)."""
    rng = np.random.default_rng(seed)
    flag = np.asarray(flag, dtype=bool)
    p0, r0 = weighted_pr(flag, y, w)
    ps, rs = [], []
    for _ in range(n):
        i = rng.integers(0, len(y), len(y))
        p, r = weighted_pr(flag[i], y[i], w[i])
        ps.append(p)
        rs.append(r)

    def q(v):
        v = np.array(v, dtype=float)
        v = v[~np.isnan(v)]
        return [float(np.percentile(v, 5)), float(np.percentile(v, 95))] if len(v) else None

    return {"precision": p0, "precision_90": q(ps), "recall": r0, "recall_90": q(rs)}


def wilson(k: int, n: int, z: float = 1.645) -> list[float]:
    """90% Wilson interval for a proportion."""
    if n == 0:
        return [float("nan"), float("nan")]
    p = k / n
    mid = (p + z * z / (2 * n)) / (1 + z * z / n)
    half = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return [float(mid - half), float(mid + half)]


def keyword_flag(titles) -> np.ndarray:
    """Baseline 2: at least one progress word in the headline."""
    return np.array([bool(PROGRESS_WORDS.search(t)) for t in titles])


# ---------------------------------------------------------------- feel-good filter


def add_feel_good(model: GoodNewsModel, emb, score, w, w_fit, flagged, share: float) -> None:
    """Fit the feel-good filter (score 3 against everything else), its sigmoid and its floor.

    The sigmoid is fitted out of fold on the training articles the good-news model flags, so the
    score reads as the chance that an article is warm or moving (score 2 or 3).

    The floor decides how many stories are shown, not how accurate they are, so it comes from
    volume: the warmest `share` of the articles the good-news model flags in the test week
    (pipeline.jobs.label_eval, batch 2). No labels from that week are used."""
    moving = (score >= 3).astype(int)
    raw = oof_scores("lr", emb, moving, w_fit, FEEL_C)
    warm = (score >= 2).astype(int)
    model.feel_a, model.feel_b = platt(raw[flagged], warm[flagged], w[flagged])
    lr = fit_lr(emb, moving, w_fit, FEEL_C)
    model.feel_coef, model.feel_intercept = lr.coef_[0], float(lr.intercept_[0])
    week = pd.read_parquet(SCORED_WEEK)
    week = week[week["p"] >= model.threshold]
    desc = pd.read_parquet(SCORED_WEEK_PREVIEWS).set_index("url")["description"]
    texts = [article_text(t, desc.get(u)) for t, u in zip(week["title"], week["url"], strict=True)]
    feel = model.feel_good(cached_embeddings(texts))
    model.feel_cutoff = round(float(np.quantile(feel, 1 - share)), 2)
    model.meta["feel_good"] = {
        "trained_on_score_3": int((score >= 3).sum()),
        "share_kept": share,
        "test_week_flagged": len(week),
        "test_week_kept": int((feel >= model.feel_cutoff).sum()),
    }


# ---------------------------------------------------------------- main


def train(version: str, out_dir: Path = ARTIFACT_DIR, feel_good_share: float | None = None) -> dict:
    d = load()
    df = d.df
    known = (df["label"] != "unsure").to_numpy()
    before = (df["published_at"] < TEST_START).to_numpy()
    labeled = df["sample"].isin(["round1", "round2", "round3"]).to_numpy()
    tr = known & before & labeled
    emb, y, w, s1 = d.emb[tr], d.y[tr], d.w[tr], d.stage1[tr]
    # Inverse-probability weights make the fit follow the stream; capping them stops a few
    # heavily weighted random negatives from swamping the rest.
    w_fit = np.minimum(w / np.median(w), WEIGHT_CAP)

    # C by weighted log loss of calibrated out-of-fold predictions on stage 1 survivors.
    losses = {}
    for c in C_GRID:
        s = oof_scores("lr", emb, y, w_fit, c)
        a, b = platt(s[s1], y[s1], w[s1])
        p = np.clip(sigmoid(a * s[s1] + b), 1e-6, 1 - 1e-6)
        losses[c] = float(
            -np.sum(w[s1] * (y[s1] * np.log(p) + (1 - y[s1]) * np.log(1 - p))) / w[s1].sum()
        )
    best_c = min(losses, key=losses.get)

    s_lr = oof_scores("lr", emb, y, w_fit, best_c)
    s_hgb = oof_scores("hgb", emb, y, w_fit)
    a, b = platt(s_lr[s1], y[s1], w[s1])
    ah, bh = platt(s_hgb[s1], y[s1], w[s1])
    p_lr, p_hgb = sigmoid(a * s_lr + b), sigmoid(ah * s_hgb + bh)
    grid = np.round(np.arange(0.20, 0.99, 0.01), 2)
    thr = pick_threshold(p_lr[s1], y[s1], w[s1], TARGET_PRECISION + MARGIN, grid)
    thr_h = pick_threshold(p_hgb[s1], y[s1], w[s1], TARGET_PRECISION + MARGIN, grid)
    tone = df.loc[tr, "tone"].to_numpy()
    tone_grid = np.round(np.arange(1.0, 15.0, 0.25), 2)
    thr_tone = pick_threshold(tone[s1], y[s1], w[s1], TARGET_PRECISION + MARGIN, tone_grid)
    if np.isnan(thr_tone):  # tone never reaches the target: use the most precise cut-off
        prec = [weighted_pr(tone[s1] >= t, y[s1], w[s1])[0] for t in tone_grid]
        thr_tone = float(tone_grid[int(np.nanargmax(prec))])
    kw = keyword_flag(df.loc[tr, "title"])

    def oof_row(flag, scores=None):
        p, r = weighted_pr(flag[s1], y[s1], w[s1])
        out = {
            "precision_stage1": p,
            "recall_given_stage1": r,
            "flag_rate_stage1": float((w[s1] * flag[s1]).sum() / w[s1].sum()),
        }
        if scores is not None:
            out["avg_precision_stage1"] = weighted_ap(scores[s1], y[s1], w[s1])
        return out

    oof = {
        "logistic": {"threshold": thr, **oof_row(p_lr >= thr, p_lr)},
        "boosting": {"threshold": thr_h, **oof_row(p_hgb >= thr_h, p_hgb)},
        "tone_only": {"threshold": thr_tone, **oof_row(tone >= thr_tone, tone)},
        "keywords": oof_row(kw),
        "logloss_by_c": losses,
    }

    lr = fit_lr(emb, y, w_fit, best_c)
    model = GoodNewsModel(
        version=version,
        embedding_model=CLASSIFIER,
        coef=lr.coef_[0],
        intercept=float(lr.intercept_[0]),
        calib_a=a,
        calib_b=b,
        threshold=thr,
        meta={
            "trained_on": int(tr.sum()),
            "positives": int(y.sum()),
            "c": best_c,
            "test_start": TEST_START.date().isoformat(),
            "features": "768-d embedding of headline + description",
            "stage1_rule": DEFAULT_RULE.__dict__,
            "tone_baseline_threshold": thr_tone,
        },
    )

    score = df["feel_good"].fillna(0).to_numpy(dtype=int)
    if feel_good_share is not None:
        add_feel_good(model, emb, score[tr], w, w_fit, s1 & (p_lr >= thr), feel_good_share)

    # Held-out random test articles: recall of the whole pipeline (stage 1, then the model).
    te = known & ~before & (df["sample"] == "round1").to_numpy()
    p_te = model.predict_proba(d.emb[te])
    s1_te, y_te, w_te = d.stage1[te], d.y[te], d.w[te]
    test = {
        "articles": int(te.sum()),
        "good": int(y_te.sum()),
        "stage1_recall": weighted_pr(s1_te, y_te, w_te)[1],
        "model": bootstrap_pr(s1_te & model.is_good(d.emb[te]), y_te, w_te),
        "tone_only": bootstrap_pr(s1_te & (df.loc[te, "tone"].to_numpy() >= thr_tone), y_te, w_te),
        "keywords": bootstrap_pr(s1_te & keyword_flag(df.loc[te, "title"]), y_te, w_te),
        "good_articles": df.loc[te]
        .assign(p=p_te, stage1=s1_te)
        .loc[lambda x: x["label"] == "good", ["title", "reason", "p", "stage1", "weight"]]
        .round(3)
        .to_dict("records"),
    }

    # Blind evaluation batches: precision of what each method flags in the test window. Batch
    # eval_blind sampled model gn-2026-12-18 and the baselines; eval_blind2 sampled
    # gn-2026-12-18-v2 ("model") and gn-2026-12-18 again ("previous"). The newest batch that
    # sampled a method is the one reported.
    # With a feel-good filter, "model" counts only the picks that pass it.
    blind = {}
    shown = model.is_good(d.emb)
    ev = df["sample"].str.startswith("eval_blind").to_numpy() & known
    if ev.any():
        picks = df[ev].assign(
            method=df.loc[ev, "eval_methods"].str.split("|"), shown=shown[ev], score=score[ev]
        )
        picks = picks.explode("method")
        if feel_good_share is not None:
            picks = picks[(picks["method"] != "model") | picks["shown"]]
        for (_, method), grp in picks.groupby(["sample", "method"]):  # batches in order
            yy = (grp["label"] == "good").to_numpy().astype(int)
            blind[method] = {
                "labeled": len(yy),
                "precision": float(yy.mean()),
                "precision_90": wilson(int(yy.sum()), len(yy)),
            }
            if grp["feel_good"].notna().any():
                blind[method]["share_score_2_or_3"] = float((grp["score"] >= 2).mean())
                blind[method]["share_score_3"] = float((grp["score"] == 3).mean())

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / f"{version}.json").write_text(model.to_json())
    metrics = {
        "version": version,
        "c": best_c,
        "train_rows": int(tr.sum()),
        "train_good": int(y.sum()),
        "train_stage1_rows": int(s1.sum()),
        "out_of_fold": oof,
        "test": test,
        "blind_eval": blind,
    }
    (out_dir / f"{version}.metrics.json").write_text(json.dumps(metrics, indent=1, default=float))
    return metrics


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", required=True)
    ap.add_argument("--feel-good-share", type=float, help="keep only the warmest share of picks")
    args = ap.parse_args(argv)
    m = train(args.version, feel_good_share=args.feel_good_share)
    m["test"].pop("good_articles")
    print(json.dumps(m, indent=1, default=lambda x: round(float(x), 3)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
