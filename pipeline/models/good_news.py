"""Good-news model: features, baselines and a dependency-light scorer.

The model is a logistic regression on the bge-base embedding of the headline plus preview
description, with Platt calibration and a threshold chosen for precision. GDELT tone and theme
flags were tried as extra features and lowered out-of-fold average precision, so they are kept
only for analysis and the baselines (docs/model-report.md). The trained model is saved as JSON
(weights, calibration and threshold), so the live pipeline scores with numpy alone and every
model version can be committed and diffed.

A version can also carry a feel-good filter: a second logistic regression on the same embedding,
trained to pick out the moving stories (feel-good score 3) and passed through a sigmoid, so each
article gets a smooth feel-good score from 0 to 1 to rank by. An article is kept when it passes
the good-news threshold and its feel-good score reaches a low-volume floor.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

import numpy as np

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"

# GDELT theme flags (matched as prefixes), stored on labeled articles for analysis.
KEY_THEMES = (
    "RESCUE",
    "MEDICAL",
    "MED_",
    "HEALTH",
    "TAX_DISEASE",
    "ENV_",
    "NATURAL_DISASTER",
    "SCIENCE",
    "EDUCATION",
    "EDU",
    "AID_HUMANITARIAN",
    "CHARITY",
    "WILDLIFE",
    "TAX_ANIMAL",
    "TAX_FNCACT_VOLUNTEER",
    "INFRASTRUCTURE",
    "AGRICULTURE",
    "WB_1462_WATER",
    "LEGISLATION",
    "PEACE",
    "CEASEFIRE",
    "HUMAN_RIGHTS",
    "ECON_",
    "ELECTION",
    "TAX_FNCACT_ACTOR",
    "TAX_FNCACT_SINGER",
    "SOC_POINTSOFINTEREST",
    "MOVEMENT_",
    "KILL",
    "CRIME",
    "ARREST",
    "PROTEST",
    "TERROR",
    "MILITARY",
    "CRISISLEX",
    "SPORTS",
    "TOURISM",
    "USPEC_POLITICS",
)

# Baseline 2: progress words in the headline or description.
PROGRESS_WORDS = re.compile(
    r"\b(rescued|rescues|saved|recovered|recovers|reunited|adopted|opened|opens|inaugurated|"
    r"completed|launched|approved|cured|breakthrough|discovered|restored|returned|released into|"
    r"donated|donates|raised|funded|built|planted|protected|record number|first ever|"
    r"milestone|wins? (?:fight|battle|case)|signed|freed|clean(?:ed)? up|vaccinated|"
    r"graduated|scholarship|volunteers?)\b",
    re.I,
)


def theme_flags(themes: list[str]) -> list[str]:
    """The KEY_THEMES prefixes present in an article's GDELT themes."""
    return [k for k in KEY_THEMES if any(t.startswith(k) for t in themes)]


def keyword_score(title: str, description: str | None) -> int:
    return len(PROGRESS_WORDS.findall(f"{title} {description or ''}"))


@dataclass
class GoodNewsModel:
    version: str
    embedding_model: str
    coef: np.ndarray  # over the embedding
    intercept: float
    calib_a: float  # calibrated p = sigmoid(a * raw_logit + b)
    calib_b: float
    threshold: float
    meta: dict
    feel_coef: np.ndarray | None = None  # feel-good filter; None means no filter
    feel_intercept: float = 0.0
    feel_a: float = 1.0  # feel-good score = sigmoid(a * raw_logit + b)
    feel_b: float = 0.0
    feel_cutoff: float = 0.0

    def logits(self, emb: np.ndarray) -> np.ndarray:
        return np.asarray(emb, dtype=np.float64) @ self.coef + self.intercept

    def predict_proba(self, emb: np.ndarray) -> np.ndarray:
        z = self.calib_a * self.logits(emb) + self.calib_b
        return 1.0 / (1.0 + np.exp(-z))

    def is_good(self, emb: np.ndarray) -> np.ndarray:
        good = self.predict_proba(emb) >= self.threshold
        if self.feel_coef is None:
            return good
        return good & (self.feel_good(emb) >= self.feel_cutoff)

    def feel_good(self, emb: np.ndarray) -> np.ndarray:
        """Feel-good score from 0 to 1: the estimated chance that the labeling guide would call a
        flagged article warm or moving (score 2 or 3)."""
        if self.feel_coef is None:
            raise ValueError(f"{self.version} has no feel-good filter")
        raw = np.asarray(emb, dtype=np.float64) @ self.feel_coef + self.feel_intercept
        return 1.0 / (1.0 + np.exp(-(self.feel_a * raw + self.feel_b)))

    def to_json(self) -> str:
        feel = {}
        if self.feel_coef is not None:
            feel = {
                "feel_coef": [round(float(c), 6) for c in self.feel_coef],
                "feel_intercept": float(self.feel_intercept),
                "feel_a": float(self.feel_a),
                "feel_b": float(self.feel_b),
                "feel_cutoff": float(self.feel_cutoff),
            }
        return json.dumps(
            {
                "version": self.version,
                "embedding_model": self.embedding_model,
                "coef": [round(float(c), 6) for c in self.coef],
                "intercept": float(self.intercept),
                "calib_a": float(self.calib_a),
                "calib_b": float(self.calib_b),
                "threshold": float(self.threshold),
                "meta": self.meta,
                **feel,
            },
            indent=1,
        )

    @classmethod
    def load(cls, path: Path) -> GoodNewsModel:
        d = json.loads(Path(path).read_text())
        feel = d.get("feel_coef")
        return cls(
            version=d["version"],
            embedding_model=d["embedding_model"],
            coef=np.asarray(d["coef"], dtype=np.float64),
            intercept=d["intercept"],
            calib_a=d["calib_a"],
            calib_b=d["calib_b"],
            threshold=d["threshold"],
            meta=d.get("meta", {}),
            feel_coef=None if feel is None else np.asarray(feel, dtype=np.float64),
            feel_intercept=d.get("feel_intercept", 0.0),
            feel_a=d.get("feel_a", 1.0),
            feel_b=d.get("feel_b", 0.0),
            feel_cutoff=d.get("feel_cutoff", 0.0),
        )


def active_model() -> GoodNewsModel:
    """The model named in artifacts/ACTIVE (a version such as gn-2026-12-18)."""
    version = (ARTIFACT_DIR / "ACTIVE").read_text().strip()
    return GoodNewsModel.load(ARTIFACT_DIR / f"{version}.json")
