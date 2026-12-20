import numpy as np
import pandas as pd
import pytest

from pipeline.fetch.filters import Stage1Rule
from pipeline.models import grouping
from pipeline.models import train_good_news as T
from pipeline.models.good_news import GoodNewsModel, keyword_score


def unit(v):
    v = np.asarray(v, dtype=float)
    return v / np.linalg.norm(v)


def test_model_json_round_trip(tmp_path):
    m = GoodNewsModel(
        version="t1",
        embedding_model="BAAI/bge-base-en-v1.5",
        coef=np.array([2.0, -1.0, 0.5]),
        intercept=-0.5,
        calib_a=1.5,
        calib_b=-1.0,
        threshold=0.7,
        meta={"note": "test"},
    )
    path = tmp_path / "t1.json"
    path.write_text(m.to_json())
    back = GoodNewsModel.load(path)
    emb = np.array([[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]])
    np.testing.assert_allclose(back.predict_proba(emb), m.predict_proba(emb))
    # p = sigmoid(1.5 * (2 - 0.5) - 1) for the first row
    assert back.predict_proba(emb)[0] == pytest.approx(1 / (1 + np.exp(-(1.5 * 1.5 - 1))))
    assert back.is_good(emb).tolist() == [True, False]
    assert back.feel_coef is None and "feel_coef" not in m.to_json()


def test_feel_good_filter_needs_both_scores(tmp_path):
    m = GoodNewsModel(
        version="t2",
        embedding_model="BAAI/bge-base-en-v1.5",
        coef=np.array([4.0, 4.0, -4.0]),
        intercept=0.0,
        calib_a=1.0,
        calib_b=0.0,
        threshold=0.7,
        meta={},
        feel_coef=np.array([1.0, -1.0, 1.0]),
        feel_intercept=0.1,
        feel_a=2.0,
        feel_b=-1.0,
        feel_cutoff=0.5,
    )
    path = tmp_path / "t2.json"
    path.write_text(m.to_json())
    back = GoodNewsModel.load(path)
    # good and warm; good but dry; warm but not good news
    assert back.is_good(np.eye(3)).tolist() == [True, False, False]
    np.testing.assert_allclose(back.feel_good(np.eye(3)), 1 / (1 + np.exp([-1.2, 2.8, -1.2])))


def test_weighted_pr_and_ap():
    y = np.array([1, 0, 1, 0])
    w = np.array([1.0, 3.0, 1.0, 1.0])
    p, r = T.weighted_pr(np.array([True, True, False, False]), y, w)
    assert p == pytest.approx(0.25)
    assert r == pytest.approx(0.5)
    # perfect ranking gives average precision 1
    assert T.weighted_ap(np.array([0.9, 0.1, 0.8, 0.2]), y, w) == pytest.approx(1.0)


def test_pick_threshold_needs_precision_and_enough_positives():
    scores = np.array([0.95, 0.9, 0.85, 0.8, 0.7, 0.6])
    y = np.array([1, 1, 1, 0, 1, 0])
    w = np.ones(6)
    grid = np.array([0.6, 0.7, 0.8, 0.9])
    # 0.7 keeps 4 of 5 good: precision 0.8 meets the target; 0.6 drops to 4/6
    assert T.pick_threshold(scores, y, w, 0.75, grid, min_positives=1) == 0.7
    # demanding 5 positives above the cut leaves nothing that qualifies
    assert np.isnan(T.pick_threshold(scores, y, w, 0.75, grid, min_positives=5))


def test_stage1_mask_matches_rule():
    df = pd.DataFrame(
        {
            "tone": [2.0, 0.5, 0.5, 5.0, None, 3.0],
            "negative": [1.0, 1.0, 1.0, 9.0, 1.0, 1.0],
            "outlet": ["a.com", "a.com", "a.com", "a.com", "a.com", "tmz.com"],
            "blocked_theme": [False, False, False, False, False, False],
            "positive_theme": [False, False, True, False, False, False],
        }
    )
    rule = Stage1Rule(min_tone=1.0, min_tone_with_positive_theme=0.0, max_negative=6.0)
    assert T.stage1_mask(df, rule).tolist() == [True, False, True, False, False, False]


def test_keyword_score_counts_progress_words():
    assert keyword_score("Dog rescued and reunited with owner", None) == 2
    assert keyword_score("Markets fall again", "Shares slid.") == 0


def test_guard_needs_shared_country_or_specific_name():
    cand = grouping.StoryCandidate(1, 0.9, "US", {"leeds"}, {"rspca"})
    assert grouping.guard_passes("US", [], [], cand)
    assert grouping.guard_passes("GB", ["leeds"], [], cand)
    assert grouping.guard_passes(None, [], ["rspca"], cand)
    assert not grouping.guard_passes("GB", ["london"], ["reuters"], cand)  # generic names
    assert grouping.guard_passes(None, [], [], cand)  # no country: no evidence of a conflict
    assert not grouping.guard_passes("FR", [], [], grouping.StoryCandidate(2, 0.9, "US"))


def test_national_charities_without_a_branch_prove_nothing():
    assert grouping._specific({"salvation army", "salvation army angel tree", "food bank"}) == set()
    assert grouping._specific({"salvation army of racine"}) == {"salvation army of racine"}
    assert grouping._branch("regina salvation army") == "regina"
    assert grouping._branch("salvation army in jefferson city") == "jefferson"
    assert grouping._branch("nancy ball of the salvation army") is None  # a person
    assert grouping._branch("humane society of the united states") is None


def test_headline_names_the_branch():
    assert grouping.headline_branch("Racine Salvation Army seeks $70,000") == (
        "racine salvation army"
    )
    assert grouping.headline_branch("Salvation Army of Augusta hands out gifts") == (
        "salvation army of augusta"
    )
    assert grouping.headline_branch("Volunteers at Salvation Army hand out gifts") is None
    assert grouping.headline_branch("Finding Solutions: Angel Tree brings gifts") is None
    assert grouping.headline_branch("Massive red kettle donation helps Salvation Army") is None


def test_branches_in_different_towns_never_merge():
    regina = grouping.StoryCandidate(1, 0.93, "CA", set(), {"regina salvation army"})
    racine = ["salvation army", "salvation army of racine"]
    assert grouping.different_branches([], racine, regina)
    assert grouping.choose_story("US", [], racine, [regina], 0.85, 0.82) is None
    # a shared town, or no town on one side, is no conflict
    racine_story = grouping.StoryCandidate(2, 0.9, "US", {"racine"}, {"salvation army"})
    assert not grouping.different_branches([], racine, racine_story)
    unknown = grouping.StoryCandidate(3, 0.9, "US", set(), {"salvation army angel tree"})
    assert not grouping.different_branches([], racine, unknown)
    # sharing only the national name no longer lowers the bar to the entity threshold
    near = grouping.StoryCandidate(4, 0.83, "US", set(), {"salvation army"})
    assert grouping.choose_story("US", [], ["salvation army"], [near], 0.85, 0.82) is None


def test_choose_story_respects_threshold_and_guard():
    cands = [
        grouping.StoryCandidate(1, 0.95, "FR"),
        grouping.StoryCandidate(2, 0.85, "US"),
        grouping.StoryCandidate(3, 0.60, "US"),
    ]
    # the most similar story fails the guard, so the next one that passes is chosen
    assert grouping.choose_story("US", [], [], cands, threshold=0.8) == 2
    assert grouping.choose_story("US", [], [], cands, threshold=0.9) is None


def test_in_memory_grouper_merges_and_splits():
    g = grouping.InMemoryGrouper(threshold=0.8)
    a = g.add(unit([1, 0.05, 0]), "US", [], [])
    b = g.add(unit([1, 0.0, 0.05]), "US", [], [])
    c = g.add(unit([0, 1, 0]), "US", [], [])
    d = g.add(unit([1, 0.02, 0]), "KE", ["nairobi"], [])  # same text, other country
    assert a == b
    assert c != a
    assert d not in (a, c)
    assert g.sizes[a] == 2
    assert np.linalg.norm(g.centroids[a]) == pytest.approx(1.0)


def test_choose_title_prefers_central_short_headline():
    centroid = unit([1, 0])
    titles = [
        "A clear short headline about the rescue",
        "An extremely long headline that rambles on and on about the very same rescue "
        "with many extra words",
    ]
    embs = np.vstack([unit([1, 0.01]), unit([1, 0.0])])
    assert grouping.choose_title(titles, embs, centroid) == titles[0]


# ---------------------------------------------------------------- tracking

from datetime import UTC, datetime, timedelta  # noqa: E402

from pipeline.models.grouping import StoryCandidate as _Cand  # noqa: E402
from pipeline.models.grouping import choose_story as _choose  # noqa: E402
from pipeline.models.tracking import (  # noqa: E402
    Earlier,
    RecentUpdate,
    TrackingConfig,
    decide,
    next_status,
    update_text,
)

T0 = datetime(2026, 12, 1, tzinfo=UTC)
CFG = TrackingConfig(novelty_min=0.15, min_gap_hours=24, progress_min=0.0, corroborating_outlets=3)


def _e(aid, outlet, hours, sim, nov=None, in_update=False):
    return Earlier(aid, outlet, T0 + timedelta(hours=hours), sim, nov, in_update)


def test_entity_path_joins_below_threshold_only_with_a_specific_shared_name():
    cand = _Cand(7, 0.83, "US", {"bozeman"}, set())
    assert _choose("US", {"bozeman"}, set(), [cand], 0.85, 0.82) == 7
    state_only = _Cand(7, 0.83, "US", {"montana"}, set())
    assert _choose("US", {"montana"}, set(), [state_only], 0.85, 0.82) is None
    assert _choose("US", set(), set(), [_Cand(7, 0.86, "US")], 0.85, 0.82) == 7


def test_first_article_is_never_an_update():
    d = decide(1, "a.com", T0, 0.9, 0.9, [], [], CFG)
    assert d.novelty is None and not d.meaningful


def test_quick_rewrite_is_not_an_update_but_a_later_new_development_is():
    earlier = [_e(1, "a.com", 0, 0.80)]
    quick = decide(2, "b.com", T0 + timedelta(hours=3), 0.9, 0.5, earlier, [], CFG)
    assert quick.novelty == pytest.approx(0.2) and not quick.meaningful
    later = decide(2, "b.com", T0 + timedelta(hours=60), 0.9, 0.5, earlier, [], CFG)
    assert later.meaningful and later.new_update_articles == [2]
    copy = decide(2, "b.com", T0 + timedelta(hours=60), 0.9, 0.5, [_e(1, "a", 0, 0.95)], [], CFG)
    assert not copy.meaningful  # not novel


def test_later_report_of_a_posted_development_attaches_to_its_update():
    earlier = [_e(1, "a.com", 0, 0.6), _e(2, "b.com", 60, 0.9, 0.4, True)]
    upd = [RecentUpdate(5, [2], T0 + timedelta(hours=60))]
    d = decide(3, "c.com", T0 + timedelta(hours=62), 0.9, 0.5, earlier, upd, CFG)
    assert d.attach_to_update == 5 and not d.meaningful


def test_several_outlets_confirm_an_unposted_novel_report():
    earlier = [_e(1, "a.com", 0, 0.5), _e(2, "b.com", 10, 0.9, 0.3), _e(3, "c.com", 11, 0.88, 0.1)]
    d = decide(4, "d.com", T0 + timedelta(hours=12), 0.9, 0.5, earlier, [], CFG)
    assert d.meaningful and d.new_update_articles == [2, 3, 4] and d.text_from_article == 2


def test_resolution_suggested_only_for_stories_that_started_unfinished():
    earlier = [_e(1, "a.com", 0, 0.7)]
    t = T0 + timedelta(hours=72)
    assert decide(2, "b.com", t, 0.9, 0.95, earlier, [], CFG).suggest_resolution
    finished = decide(2, "b.com", t, 0.9, 0.95, earlier, [], CFG, first_report_finished=True)
    assert finished.meaningful and not finished.suggest_resolution


def test_update_text_and_status():
    assert update_text("  Library   opens  ") == "Library opens"
    long = "word " * 60
    assert len(update_text(long)) <= 140 and update_text(long).endswith("…")
    assert next_status("new", True) == "developing"
    assert next_status("quiet", True) == "developing"
    assert next_status("new", False) == "new"


def test_health_summary_counts_runs():
    from pipeline.jobs.daily import health_summary

    runs = [
        {
            "status": "succeeded",
            "articles_fetched": 10,
            "good_news": 2,
            "new_stories": 1,
            "updates": 0,
        },
        {"status": "failed", "articles_fetched": 0, "good_news": 0, "new_stories": 0, "updates": 0},
        {
            "status": "running",
            "articles_fetched": 5,
            "good_news": 1,
            "new_stories": 1,
            "updates": 1,
        },
    ]
    s = health_summary(runs)
    assert s["success_rate"] == 0.5 and s["still_running"] == 1 and s["articles_fetched"] == 15


def test_reviewer_token_hash_matches_database_and_env_file_is_updated(tmp_path):
    from pipeline.jobs.reviewer_token import token_hash, write_env

    # Same as encode(sha256(convert_to(token, 'UTF8')), 'hex') in the migration.
    assert token_hash("abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    env = tmp_path / ".env"
    env.write_text("SUPABASE_URL=https://x.supabase.co\nREVIEWER_TOKEN=old\n")
    write_env(env, "REVIEWER_TOKEN", "new")
    assert env.read_text() == "SUPABASE_URL=https://x.supabase.co\nREVIEWER_TOKEN=new\n"


def test_review_queue_uses_token_functions(monkeypatch, capsys):
    from pipeline.jobs import review_queue

    calls = []

    def fake_rpc(self, name, **args):
        calls.append((name, args))
        return {"moved": True} if "move" in name else True

    monkeypatch.setattr(review_queue.Supabase, "rpc", fake_rpc)
    env = {
        "SUPABASE_URL": "https://x.supabase.co",
        "SUPABASE_PUBLISHABLE_KEY": "pub",
        "REVIEWER_TOKEN": "tok",
    }
    for k in ("SUPABASE_SECRET_KEY",):
        monkeypatch.delenv(k, raising=False)
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    assert review_queue.main(["move", "5", "9", "--note", "Same  clinic"]) == 0
    assert review_queue.main(["keep", "7"]) == 0
    assert review_queue.main(["approve", "3", "--note", "Opened"]) == 0
    assert calls == [
        (
            "reviewer_move_article",
            {"p_token": "tok", "p_article_id": 5, "p_to_story": 9, "p_note": "Same clinic"},
        ),
        ("reviewer_keep_story", {"p_token": "tok", "p_story_id": 7}),
        (
            "reviewer_decide",
            {"p_token": "tok", "p_update_id": 3, "p_approve": True, "p_note": "Opened"},
        ),
    ]
