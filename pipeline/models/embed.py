"""Sentence embeddings for article titles and descriptions.

Two models from the same family, both MIT licensed and run through fastembed's ONNX runtime on
a CPU without PyTorch:

- CLASSIFIER (bge-base-en-v1.5, 768 dimensions) feeds the good-news model. It lifted average
  precision from 0.52 to 0.61 over the small model on the same labels (docs/model-report.md).
- GROUPING (bge-small-en-v1.5, 384 dimensions) is stored in the database for story grouping,
  where the smaller vector keeps storage and egress down.

Vectors are L2-normalized, so a dot product is the cosine similarity.
"""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

import numpy as np

CLASSIFIER = "BAAI/bge-base-en-v1.5"
GROUPING = "BAAI/bge-small-en-v1.5"
DIMS = {CLASSIFIER: 768, GROUPING: 384}
MODEL_NAME = GROUPING  # the vector stored in article_embeddings
DIM = DIMS[GROUPING]
CACHE_DIR = Path(os.environ.get("EMBED_CACHE_DIR", Path(__file__).resolve().parents[2] / ".cache"))


def article_text(title: str, description: str | None) -> str:
    title = title.strip()
    if description:
        return f"{title}. {description.strip()}"
    return title


@lru_cache(maxsize=2)
def _model(name: str):
    from fastembed import TextEmbedding

    return TextEmbedding(name, cache_dir=str(CACHE_DIR / "fastembed"), threads=4)


def embed(texts: list[str], model: str = GROUPING, batch_size: int = 64) -> np.ndarray:
    if not texts:
        return np.zeros((0, DIMS[model]), dtype=np.float32)
    vecs = np.asarray(list(_model(model).embed(texts, batch_size=batch_size)), dtype=np.float32)
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    return vecs / np.clip(norms, 1e-12, None)
