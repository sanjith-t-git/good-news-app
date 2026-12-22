import pytest

from pipeline.config import with_env_file
from pipeline.jobs import make_admin


class Answer:
    def __init__(self, users):
        self.users = users

    def raise_for_status(self):
        pass

    def json(self):
        return {"users": self.users}


class Database:
    """Two pages of accounts, and a note of what was changed."""

    base = "https://db.example/rest/v1"
    timeout = 5

    def __init__(self):
        self.changed = []
        self.session = self

    def get(self, url, params, timeout):
        assert url == "https://db.example/auth/v1/admin/users"
        first = [{"id": f"u{i}", "email": f"r{i}@example.com"} for i in range(200)]
        return Answer({1: first, 2: [{"id": "me", "email": "Ada@Example.com"}]}[params["page"]])

    def update(self, table, values, **filters):
        self.changed.append((table, values, filters))


@pytest.mark.parametrize(("args", "admin"), [([], True), (["--remove"], False)])
def test_changes_only_the_account_with_that_email(monkeypatch, args, admin):
    db = Database()
    monkeypatch.setattr("builtins.input", lambda _: " ada@example.com ")
    assert make_admin.main(args, db) == 0
    assert db.changed == [("profiles", {"is_admin": admin}, {"user_id": "eq.me"})]


@pytest.mark.parametrize("typed", ["", "nobody@example.com"])
def test_changes_nothing_without_a_match(monkeypatch, typed):
    db = Database()
    monkeypatch.setattr("builtins.input", lambda _: typed)
    assert make_admin.main([], db) == 1
    assert db.changed == []


def test_finds_its_settings_in_the_env_file(monkeypatch, tmp_path):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "from-outside")
    file = tmp_path / ".env"
    file.write_text(
        '# notes=1\nSUPABASE_URL="https://db.example"\nSUPABASE_SECRET_KEY=from-file\n\nEMPTY=\n'
    )
    env = with_env_file(file)
    assert env["SUPABASE_URL"] == "https://db.example"
    assert (env["SUPABASE_SECRET_KEY"], env["EMPTY"]) == ("from-outside", "")
    assert "SUPABASE_URL" not in with_env_file(tmp_path / "missing")
