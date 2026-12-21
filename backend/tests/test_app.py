"""Yölçi's own parts: account routes, the T-AI trip assistant, health and settings safety."""

from __future__ import annotations

import re

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings

API = "/api/v1"


def sms_user(app_factory, settings, phone: str = "+998901234500") -> tuple[TestClient, dict]:
    app = app_factory(settings=settings.model_copy(update={"sms_provider": "console"}))
    sent = []

    class Inbox:
        async def send(self, to: str, text: str, code: str) -> bool:
            sent.append(text)
            return True

    app.state.taxi_sms = Inbox()  # read the code instead of logging it
    c = TestClient(app)
    assert c.post(f"{API}/taxi/auth/sms/send", json={"phone": phone}).status_code == 202
    code = re.search(r"\d{6}", sent[-1]).group(0)
    r = c.post(f"{API}/taxi/auth/sms/verify", json={"phone": phone, "code": code, "mobile": True})
    assert r.status_code == 200, r.text
    return c, {"Authorization": f"Bearer {r.json()['token']}"}


def test_name_change_and_account_deletion(app_factory, settings):
    c, auth = sms_user(app_factory, settings)
    r = c.patch(f"{API}/me", json={"display_name": "  Dilnoza   Karimova "}, headers=auth)
    assert r.status_code == 200 and r.json()["display_name"] == "Dilnoza Karimova"
    me = c.get(f"{API}/me", headers=auth).json()["user"]
    assert me["phone"] == "+998901234500" and "email" not in me
    assert c.delete(f"{API}/me", headers=auth).status_code == 204
    assert c.get(f"{API}/me", headers=auth).status_code == 401


def test_browsers_preflight_every_method_the_app_uses(client):
    for method in ("PATCH", "PUT", "DELETE", "POST"):
        r = client.options(
            f"{API}/me",
            headers={"Origin": "http://localhost:3100", "Access-Control-Request-Method": method},
        )
        assert r.status_code == 200, method


def ask(client, text: str, lang: str = "uz") -> dict:
    r = client.post(f"{API}/assistant", json={"text": text, "ui_language": lang})
    assert r.status_code == 200, r.text
    return r.json()


def test_tai_turns_uzbek_russian_and_english_requests_into_a_search(client):
    uz = ask(client, "Sariosiyodan Toshkentga ertaga 2 kishi")
    assert uz["language"] == "uz"
    assert uz["search"] == {
        "origin_id": "district-surxondaryo-sariosiyo",
        "origin_name": "Sariosiyo tumani",
        "destination_id": "tashkent",
        "destination_name": "Tashkent",
        "date": "2026-11-12",
        "seats": 2,
    }
    ru = ask(client, "из Термеза в Ташкент послезавтра, трое", "ru")
    assert ru["language"] == "ru"
    assert (ru["search"]["origin_id"], ru["search"]["destination_id"]) == ("termez", "tashkent")
    assert ru["search"]["date"] == "2026-11-13" and ru["search"]["seats"] == 3
    en = ask(client, "Denov to Samarkand on 20.11, 3 people", "en")
    assert (en["search"]["origin_id"], en["search"]["destination_id"]) == (
        "district-surxondaryo-denov",
        "samarkand",
    )
    assert en["search"]["date"] == "2026-11-20" and en["search"]["seats"] == 3


def test_tai_uses_the_default_origin_and_never_claims_a_free_taxi(client):
    r = ask(client, "Toshkentga")
    assert r["search"]["origin_id"] == "district-surxondaryo-sariosiyo"
    assert r["search"]["destination_id"] == "tashkent"
    assert "bor" not in r["answer"].split()  # "there is a taxi" is only for the search to say


def test_tai_keeps_the_pilot_area_and_asks_when_unclear(client):
    outside = ask(client, "Samarqanddan Buxoroga ertaga")
    assert outside["search"] is None and "Surxondaryo" in outside["answer"]
    unclear = ask(client, "salom")
    assert unclear["search"] is None and unclear["quick_replies"]


def test_tai_answers_what_to_see_from_the_guide(client):
    r = ask(client, "Samarqandda nima koʻrish mumkin?")
    assert r["region_id"] == "samarkand" and r["search"] is None
    assert r["places"] and r["places"][0]["name"]


def test_health_reports_the_database(client):
    body = client.get("/health").json()
    assert body["status"] == "ok" and body["database"] == "ok"


def test_production_refuses_development_settings():
    # _env_file=None so a developer's own backend/.env cannot change what is being checked.
    with pytest.raises(ValueError, match="development password"):
        Settings(_env_file=None, environment="production", cors_origins=["https://admin.yolci.uz"])


@pytest.mark.parametrize(
    "written",
    ["tgo_bot", "@tgo_bot", "t.me/tgo_bot", "https://t.me/tgo_bot", "https://t.me/tgo_bot/"],
)
def test_bot_username_is_taken_out_of_a_pasted_link(written: str) -> None:
    # The sign-in link is built as https://t.me/{username}; a pasted URL left as it was written
    # would make https://t.me/https://t.me/tgo_bot and the button would open nothing.
    s = Settings(_env_file=None, telegram_bot_username=written)
    assert s.telegram_bot_username == "tgo_bot"


def test_production_refuses_the_gateway_without_a_token() -> None:
    with pytest.raises(ValueError, match="YOLCI_TELEGRAM_GATEWAY_TOKEN"):
        Settings(
            _env_file=None,
            environment="production",
            cors_origins=["https://admin.yolci.uz"],
            session_secret="x" * 64,
            sms_provider="telegram_gateway",
        )


def test_production_refuses_a_fixed_sign_in_code() -> None:
    # It would let anybody sign in as anybody; it must not be reachable outside development.
    with pytest.raises(ValueError, match="YOLCI_OTP_DEV_CODE"):
        Settings(
            _env_file=None,
            environment="production",
            cors_origins=["https://admin.yolci.uz"],
            session_secret="x" * 64,
            otp_dev_code="424242",
        )


def test_private_profile_photo(app_factory, settings):
    import base64

    c, auth = sms_user(app_factory, settings)
    url = f"{API}/me"
    header = bytes.fromhex("ffd8 ffc0 0011 08 0100 0100 03 012200 021101 031101 ffd9")
    photo = "data:image/jpeg;base64," + base64.b64encode(header).decode()
    body = {"display_name": "Ali Karimov", "profile_photo": photo}
    assert c.patch(url, json=body, headers=auth).json()["profile_photo"] == photo
    assert c.patch(url, json={"display_name": "Ali"}, headers=auth).status_code == 200
    assert c.get(url, headers=auth).json()["user"]["profile_photo"] == photo
    for invalid in ("invalid", "data:image/jpeg;base64,!!", "data:image/jpeg;base64,YWJj"):
        assert c.patch(url, json={"profile_photo": invalid}, headers=auth).status_code == 422
    assert c.get(url, headers=auth).json()["user"]["profile_photo"] == photo
    r = c.patch(url, json={"profile_photo": None}, headers=auth)
    assert r.json()["display_name"] == "Ali" and r.json()["profile_photo"] is None
    assert c.get(url, headers=auth).json()["user"]["profile_photo"] is None


def home_only_client(app_factory, settings) -> TestClient:
    """A client configured the way the Sariosiyo pilot actually runs: both ends in Surxondaryo."""
    strict = settings.model_copy(update={"taxi_home_routes_only": True})
    return TestClient(app_factory(settings=strict))


@pytest.mark.parametrize(
    ("lang", "marker"),
    [("uz", "Surxondaryo"), ("ru", "Сурхандарь"), ("en", "Surxondaryo")],
)
def test_tai_refuses_a_route_out_of_the_region_in_the_language_it_was_asked_in(
    app_factory, settings, lang, marker
):
    # The refusal used to come back in English whatever the question was, because it was the
    # API's own error text passed straight through to a person.
    text = {
        "uz": "Sariosiyodan Toshkentga ertaga",
        "ru": "Из Сариасии в Ташкент завтра",
        "en": "From Sariosiyo to Tashkent tomorrow",
    }[lang]
    with home_only_client(app_factory, settings) as client:
        reply = ask(client, text, lang)
    assert reply["language"] == lang
    assert reply["search"] is None
    assert marker in reply["answer"]
    if lang == "ru":
        assert not re.search(r"[A-Za-z]{4}", reply["answer"]), reply["answer"]


def test_tai_only_offers_examples_the_pilot_can_answer(app_factory, settings):
    # An example that the rule refuses teaches the shape of a question and then rejects it.
    with home_only_client(app_factory, settings) as client:
        reply = ask(client, "salom", "uz")
        assert reply["quick_replies"], reply
        for chip in reply["quick_replies"]:
            answered = ask(client, chip["text"], "uz")
            assert answered["search"] or answered["places"], chip


def test_the_app_is_told_which_route_rule_is_in_force(app_factory, settings):
    with home_only_client(app_factory, settings) as client:
        assert client.get(f"{API}/taxi/config").json()["home_routes_only"] is True
    with TestClient(app_factory()) as client:
        assert client.get(f"{API}/taxi/config").json()["home_routes_only"] is False
