import io
import zipfile
from datetime import UTC, datetime

import pytest

from pipeline.fetch import filters, gdelt, previews
from pipeline.fetch.countries import FIPS_TO_ISO, ISO_REGION


def gkg_row(**over) -> list[str]:
    cols = [""] * gdelt.N_COLUMNS
    cols[gdelt.COL_ID] = "20261216010000-1"
    cols[gdelt.COL_DATE] = "20261216010000"
    cols[gdelt.COL_COLLECTION] = "1"
    cols[gdelt.COL_SOURCE] = "Example.co.uk"
    cols[gdelt.COL_URL] = "https://example.co.uk/news/dog-rescued"
    cols[gdelt.COL_THEMES] = "RESCUE,10;TAX_ANIMAL_DOG,20;RESCUE,40"
    cols[gdelt.COL_LOCATIONS] = (
        "1#United Kingdom#UK#UK##54#-2#UK#5;"
        "4#Leeds, West Yorkshire, United Kingdom#UK#UKH3##1#1#x#9;"
        "1#Australia#AS#AS##-25#135#AS#30"
    )
    cols[gdelt.COL_ORGS] = "RSPCA,12;Leeds City Council,80"
    cols[gdelt.COL_TONE] = "4.5,6.1,1.6,7.7,20.1,0,512"
    cols[gdelt.COL_EXTRAS] = "<PAGE_TITLE>Dog &amp;amp; owner reunited</PAGE_TITLE>"
    for k, v in over.items():
        cols[getattr(gdelt, k)] = v
    return cols


def zipped(rows: list[list[str]]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("x.gkg.csv", "\n".join("\t".join(r) for r in rows) + "\n")
    return buf.getvalue()


def test_parse_record_fields():
    rec = gdelt.parse_file(zipped([gkg_row()]))[0]
    assert rec.title == "Dog & owner reunited"  # double-escaped entity
    assert rec.outlet == "example.co.uk"
    assert rec.tone == 4.5 and rec.negative == 1.6 and rec.word_count == 512
    assert rec.themes == ["RESCUE", "TAX_ANIMAL_DOG"]
    assert rec.country_counts == {"GB": 2, "AU": 1}  # FIPS UK -> GB, AS -> AU
    assert rec.places == ["leeds"]
    assert rec.organizations == ["rspca", "leeds city council"]


def test_parse_skips_translated_untitled_and_short_rows():
    rows = [
        gkg_row(COL_TRANSLATION="srclc:fra;eng:Moses"),
        gkg_row(COL_EXTRAS=""),
        gkg_row(COL_COLLECTION="2"),
        ["too", "short"],
    ]
    assert gdelt.parse_file(zipped(rows)) == []


def test_stamps_walk_the_grid():
    assert gdelt.stamps_between("20261216004500", "20261216013000") == [
        "20261216010000",
        "20261216011500",
        "20261216013000",
    ]
    assert gdelt.pending_stamps(None, "20261216013000") == ["20261216013000"]
    assert len(gdelt.pending_stamps("20261215000000", "20261216013000", max_files=8)) == 8
    with pytest.raises(ValueError):
        gdelt.stamp_of("lastupdate.txt")


def test_country_tables():
    assert FIPS_TO_ISO["UK"] == "GB" and FIPS_TO_ISO["GM"] == "DE" and FIPS_TO_ISO["AS"] == "AU"
    assert ISO_REGION["MX"] == "latin_america_caribbean"
    assert ISO_REGION["US"] == "north_america"
    assert ISO_REGION["IL"] == "middle_east"
    assert ISO_REGION["KE"] == "africa"


def test_normalize_url_drops_tracking_and_www():
    a = filters.normalize_url("http://www.Example.com/a/b/?utm_source=x&id=3#top")
    b = filters.normalize_url("https://example.com/a/b?id=3")
    assert a == b


def test_clean_title_and_dedupe():
    assert filters.clean_title("Village clinic opens its doors to patients - The Star") == (
        "Village clinic opens its doors to patients"
    )
    assert filters.clean_title("Short one - The Star") == "Short one - The Star"
    items = [
        {
            "url": "https://a.com/1",
            "title": "Village clinic opens its doors to patients - The Star",
        },
        {"url": "https://b.com/9", "title": "Village clinic opens its doors to patients | B News"},
        {"url": "https://www.a.com/1/", "title": "Different headline about something else here"},
        {"url": "https://c.com/2", "title": "Weather"},
        {"url": "https://d.com/3", "title": "Weather"},
    ]
    kept = filters.dedupe(items)
    assert [i["url"] for i in kept] == ["https://a.com/1", "https://c.com/2", "https://d.com/3"]


def test_story_country_prefers_mentions_then_outlet():
    assert filters.story_country({"KE": 3, "US": 1}, "nation.co.ke") == "KE"
    assert filters.story_country({"KE": 2, "GB": 2}, "bbc.co.uk") == "GB"
    assert filters.story_country({}, "bbc.co.uk") == "GB"
    assert filters.story_country({}, "example.com") is None
    assert filters.outlet_country("news.co") is None


def test_a_stray_mention_does_not_move_a_story_abroad():
    country = filters.story_country
    us, gb = "ketv.com", "basingstokegazette.co.uk"
    assert country({"TD": 3}, us, "How a gift inspired Robin Redfern") == "US"
    assert country({"TR": 14}, us, "Turkey Trot raises $20,000 for shelter") == "US"
    assert country({"SY": 3}, us, "Damascus Library reopens after renovations") == "US"
    assert country({"US": 1}, gb, "Birdworld gives Bordon Men's Shed a defibrillator") == "GB"
    assert country({"GM": 6}, "westernadvocate.com.au", "Bags for homeless men in Bathurst") == "AU"


def test_a_story_from_abroad_keeps_its_country():
    country = filters.story_country
    us, gb = "ketv.com", "basingstokegazette.co.uk"
    assert country({"KE": 2, "US": 1}, us, "Nurses open a clinic in Kenya") == "KE"
    assert country({"NP": 2}, us, "A new clinic opens", "It serves families in Nepal.") == "NP"
    assert country({"GB": 5, "US": 1}, us, "Firefighters in London rescue a swan") == "GB"
    assert country({"GB": 24, "US": 1}, us, "Stonehenge will host weddings") == "GB"
    assert country({"US": 2}, gb, "First pictures from a new space telescope") == "US"
    assert country({"TR": 5}, gb, "Turkish rescuers save a family") == "TR"


def test_country_names_inside_other_names_are_ignored():
    assert filters.named_countries("Chad and Jordan raise money in New Mexico") == set()
    assert filters.named_countries("Northern Ireland and Niger") == {"GB", "NE"}


def test_outlets_that_report_on_everywhere_have_no_home():
    assert filters.outlet_country("finanznachrichten.de") is None
    assert filters.story_country({"US": 2}, "finanznachrichten.de", "Employees volunteer") == "US"


def test_an_unknown_outlets_story_needs_more_than_a_mention():
    country = filters.story_country
    local, wire = "whidbeynewstimes.com", "finanznachrichten.de"
    assert filters.outlet_country(local) is None
    assert country({"DE": 2}, local, "Oak Harbor boy faces long wait for a new heart") is None
    assert country({"US": 1}, local, "Oak Harbor boy faces long wait for a new heart") == "US"
    assert country({"JP": 2}, wire, "Japanese office building shifts solar to winter") == "JP"
    assert country({"CN": 1, "PE": 1}, wire, "Peru uncovers 677 live tarantulas") == "PE"
    assert country({"QA": 21}, wire, "Municipality opens a beach for women") == "QA"


def test_sponsored_posts_are_recognized_by_their_label():
    ad = filters.is_sponsored
    assert ad("Pet of the Week: Meet Cocoa!", "SPONSORED: Cocoa, 5, is in foster care.")
    assert ad("[Sponsored] Five gifts that give back", None)
    assert ad("Five gifts that give back | Paid Content", None)
    assert ad("Five gifts", "Sponsored content by Acme. Give back this year.")
    assert not ad("Local bank sponsors toy drive", "The drive was sponsored by a bank.")
    assert not ad("Sponsored walk raises £5,000 for hospice", "Sponsored by 40 local shops.")
    assert not ad("Sponsored swim helps children's ward", None)


def test_stage1_rule():
    rule = filters.Stage1Rule(min_tone=2, min_tone_with_positive_theme=1, max_negative=4)
    ok = dict(tone=2.5, negative=1.0, themes=["EDUCATION"], outlet="x.com", rule=rule)
    assert filters.passes_stage1(**ok)
    assert not filters.passes_stage1(**{**ok, "themes": ["KILL", "EDUCATION"]})
    assert not filters.passes_stage1(**{**ok, "outlet": "iheart.com"})
    assert not filters.passes_stage1(**{**ok, "negative": 6.0})
    assert not filters.passes_stage1(**{**ok, "tone": 1.5, "themes": ["TAX_ETHNICITY"]})
    assert filters.passes_stage1(**{**ok, "tone": 1.5, "themes": ["RESCUE"]})
    assert not filters.passes_stage1(**{**ok, "tone": None})


def test_extract_description_prefers_og_and_trims():
    page = (
        '<html><head><meta name="description" content="Plain description that is long enough">'
        '<meta property="og:description" content="Volunteers rebuilt the dunes &amp; the '
        'turtles came back to nest.">'
        "</head><body>full text never read</body></html>"
    )
    assert previews.extract_description(page) == (
        "Volunteers rebuilt the dunes & the turtles came back to nest."
    )
    assert previews.extract_description('<meta name="description" content="Too short">') is None
    long = '<meta name="description" content="' + ("word " * 200) + '">'
    out = previews.extract_description(long)
    assert out is not None and len(out) <= previews.MAX_DESCRIPTION and out.endswith("…")


def test_extract_description_strips_markup():
    page = (
        '<meta name="description" content="A local nonprofit fulfilled wish lists for children'
        ' &lt;a class=&quot;more&quot; href=&quot;/x&quot;&gt;Read more&lt;/a&gt;">'
    )
    assert previews.extract_description(page) == (
        "A local nonprofit fulfilled wish lists for children Read more"
    )


def test_extract_published_reads_the_pages_own_time():
    at = datetime(2026, 12, 22, 21, 0, tzinfo=UTC)
    meta = '<meta property="article:published_time" content="2026-12-22T16:00:00-05:00">'
    linked = '<script>{"datePublished": "2026-12-22T21:00:00.000Z"}</script>'
    item = '<meta itemprop="datePublished" content="2026-12-22T21:00:00Z" />'
    town = '<script>{"published_time":"2026-12-22T21:00:00Z"}</script>'
    for page in (meta, linked, item, town, meta + linked.replace("22T", "20T")):
        assert previews.extract_published(page) == at
    no_zone = meta.replace("16:00:00-05:00", "21:00:00")
    assert previews.extract_published(no_zone) == at
    for page in (
        "",
        meta.replace("T16:00:00-05:00", ""),
        meta.replace("2026-12-22T", "2026-13-45T"),
    ):
        assert previews.extract_published(page) is None


class FakeAnswer:
    """An answer that never ends, or a short one."""

    def __init__(self, first: bytes, *, endless: bool = False, status: int = 200) -> None:
        self.status_code, self.first, self.endless, self.given = status, first, endless, 0

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return None

    def iter_content(self, size: int):
        yield self.first
        while self.endless:
            self.given += size
            yield b"#" * size


def allowed(monkeypatch, answer: FakeAnswer) -> bool:
    fetcher = previews.PreviewFetcher()

    class Session:
        def get(self, url, **options):
            assert url == "https://a.org/robots.txt" and options["stream"]
            return answer

    monkeypatch.setattr(fetcher, "_session", Session)
    return fetcher._allowed("https://a.org/private/1")


def test_robots_file_is_respected_and_never_read_without_end(monkeypatch):
    rules = b"User-agent: *\nDisallow: /private\n"
    assert not allowed(monkeypatch, FakeAnswer(rules))
    assert allowed(monkeypatch, FakeAnswer(b"User-agent: *\nDisallow: /other\n"))
    assert allowed(monkeypatch, FakeAnswer(rules, status=404))
    assert not allowed(monkeypatch, FakeAnswer(b"", status=403))
    endless = FakeAnswer(rules, endless=True)
    assert not allowed(monkeypatch, endless)
    assert endless.given <= previews.MAX_ROBOTS_BYTES + 16_384
