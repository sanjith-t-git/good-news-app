"""The version 2 label revisions: how they are applied, and that the committed file is sound."""

import pandas as pd
import pytest

from pipeline.jobs.build_labels import OUT, RECHECK, apply_recheck


def frame(**extra):
    return pd.DataFrame(
        {
            "lid": [1, 2, 3],
            "sample": "round1",
            "label": ["good", "not_good", "not_good"],
            "reason": ["built_opened", "routine", "harm"],
            "labeled_on": "2026-12-17",
            "feel_good": None,
        }
        | extra
    )


def write(tmp_path, text):
    path = tmp_path / "recheck.csv"
    path.write_text("lid,label,reason,feel_good\n" + text)
    return path


def test_revised_rows_change_and_others_stay(tmp_path):
    path = write(tmp_path, "1,not_good,routine,\n2,good,call_to_help,2\n")
    out = apply_recheck(frame(), path).set_index("lid")
    assert out["label"].tolist() == ["not_good", "good", "not_good"]
    assert out["reason"].tolist() == ["routine", "call_to_help", "harm"]
    assert out.loc[2, "feel_good"] == 2 and pd.isna(out.loc[1, "feel_good"])
    assert out.loc[1, "labeled_on"] != out.loc[3, "labeled_on"]


def test_a_good_article_without_a_score_is_an_error(tmp_path):
    with pytest.raises(ValueError, match="feel-good"):
        apply_recheck(frame(), write(tmp_path, "2,good,funded,1\n"))


def test_unknown_ids_are_an_error(tmp_path):
    with pytest.raises(ValueError, match="not labeled"):
        apply_recheck(frame(), write(tmp_path, "9,good,funded,1\n"))


def test_committed_labels_match_the_recheck_file():
    labels = pd.read_csv(OUT).set_index("lid")
    new = pd.read_csv(RECHECK).set_index("lid")
    assert (labels.loc[new.index, "label"] == new["label"]).all()
    good = labels["label"] == "good"
    assert labels.loc[good, "feel_good"].isin([1, 2, 3]).all()
    assert labels.loc[~good, "feel_good"].isna().all()
