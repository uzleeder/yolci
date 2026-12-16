"""TGO's own parts: account routes, the T-AI trip assistant, health and settings safety."""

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
        async def send(self, to: str, text: str) -> bool:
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
        Settings(_env_file=None, environment="production", cors_origins=["https://admin.tgo.uz"])
