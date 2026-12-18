import pytest

from pipeline.config import SettingsError, load_settings

FULL_ENV = {
    "SUPABASE_URL": "https://example.supabase.co",
    "SUPABASE_SECRET_KEY": "sb_secret_do_not_print",
    "VAPID_PUBLIC_KEY": "public",
    "VAPID_PRIVATE_KEY": "private_do_not_print",
    "VAPID_SUBJECT": "https://goodnews.example",
}


def test_loads_settings_from_the_environment():
    settings = load_settings(required=FULL_ENV, env=FULL_ENV)
    assert settings.supabase_url == "https://example.supabase.co"
    assert settings.sentry_dsn is None


def test_names_missing_settings_without_printing_any_values():
    env = {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SECRET_KEY": "  "}
    with pytest.raises(SettingsError) as err:
        load_settings(
            required=["SUPABASE_URL", "SUPABASE_SECRET_KEY", "VAPID_PRIVATE_KEY"], env=env
        )
    message = str(err.value)
    assert "SUPABASE_SECRET_KEY" in message
    assert "VAPID_PRIVATE_KEY" in message
    assert "example.supabase.co" not in message


def test_only_requires_what_a_job_asks_for():
    settings = load_settings(
        required=["SUPABASE_URL"], env={"SUPABASE_URL": "https://x.supabase.co"}
    )
    assert settings.vapid_private_key is None


def test_rejects_unknown_setting_names():
    with pytest.raises(SettingsError, match="Unknown"):
        load_settings(required=["SUPABASE_SERVICE_KEY"], env={})


@pytest.mark.parametrize(
    ("name", "value"),
    [("SUPABASE_URL", "http://insecure.example"), ("VAPID_SUBJECT", "someone")],
)
def test_rejects_malformed_values(name, value):
    with pytest.raises(SettingsError, match=name):
        load_settings(env={name: value})
