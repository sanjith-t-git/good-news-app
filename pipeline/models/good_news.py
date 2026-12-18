"""Good-news model: features, baselines and a dependency-light scorer.

The model is a logistic regression on the bge-base embedding of the headline plus preview
description, with Platt calibration and a threshold chosen for precision. GDELT tone and theme
flags were tried as extra features and lowered out-of-fold average precision, so they are kept
only for analysis and the baselines (docs/model-report.md). The trained model is saved as JSON
(weights, calibration and threshold), so the live pipeline scores with numpy alone and every
model version can be committed and diffed.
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

    def logits(self, emb: np.ndarray) -> np.ndarray:
        return np.asarray(emb, dtype=np.float64) @ self.coef + self.intercept

    def predict_proba(self, emb: np.ndarray) -> np.ndarray:
        z = self.calib_a * self.logits(emb) + self.calib_b
        return 1.0 / (1.0 + np.exp(-z))

    def is_good(self, emb: np.ndarray) -> np.ndarray:
        return self.predict_proba(emb) >= self.threshold

    def to_json(self) -> str:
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
            },
            indent=1,
        )

    @classmethod
    def load(cls, path: Path) -> GoodNewsModel:
        d = json.loads(Path(path).read_text())
        return cls(
            version=d["version"],
            embedding_model=d["embedding_model"],
            coef=np.asarray(d["coef"], dtype=np.float64),
            intercept=d["intercept"],
            calib_a=d["calib_a"],
            calib_b=d["calib_b"],
            threshold=d["threshold"],
            meta=d.get("meta", {}),
        )


def active_model() -> GoodNewsModel:
    """The model named in artifacts/ACTIVE (a version such as gn-2026-12-18)."""
    version = (ARTIFACT_DIR / "ACTIVE").read_text().strip()
    return GoodNewsModel.load(ARTIFACT_DIR / f"{version}.json")
