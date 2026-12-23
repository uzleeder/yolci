"""Yölçi: sign-in, driver approval, both booking modes, deadlines, payments, admin."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import struct
import zlib
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.taxi import sms
from tests.conftest import ADMIN_PHONE, API, NOW, SECRET, csrf_headers

SARIOSIYO = "district-surxondaryo-sariosiyo"
DENOV = "district-surxondaryo-denov"
TERMIZ = "termez"
TASHKENT = "tashkent"
SAMARKAND = "samarkand"
TOMORROW_9 = (NOW + timedelta(days=1)).replace(hour=4)  # 09:00 in Tashkent


def png(width: int = 40, height: int = 40) -> bytes:
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    raw = b"".join(b"\x00" + b"\x80\x80\x80" * width for _ in range(height))
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
    )


def hook(app, tg_id: int, *, text: str | None = None, contact: dict | None = None, secret: str = SECRET):
    message = {"chat": {"id": tg_id, "type": "private"}, "from": {"id": tg_id, "first_name": f"U{tg_id}"}}
    if text is not None:
        message["text"] = text
    if contact is not None:
        message["contact"] = contact
    return TestClient(app).post(
        f"{API}/telegram/webhook",
        json={"message": message},
        headers={"X-Telegram-Bot-Api-Secret-Token": secret},
    )


def sign_in(app, tg_id: int, phone: str) -> TestClient:
    c = TestClient(app)
    code = c.post(f"{API}/auth/telegram/start").json()["code"]
    assert c.post(f"{API}/auth/telegram/finish", json={"code": code}).status_code == 202
    hook(app, tg_id, text=f"/start {code}")
    hook(app, tg_id, contact={"user_id": tg_id, "phone_number": phone.lstrip("+")})
    r = c.post(f"{API}/auth/telegram/finish", json={"code": code})
    assert r.status_code == 200, r.text
    assert r.json()["user"]["phone"] == phone
    return c


def post(c: TestClient, path: str, body: dict | None = None, **kw):
    return c.post(f"{API}{path}", json=body if body is not None else {}, headers=csrf_headers(c), **kw)


def approved_driver(app, admin: TestClient, tg_id: int = 501, phone: str = "+998901112233", seats: int = 4):
    d = sign_in(app, tg_id, phone)
    r = post(
        d,
        "/driver/profile",
        {
            "full_name": "Vali Aliyev",
            "vehicle": {
                "make_model": "Chevrolet Cobalt",
                "color": "oq",
                "plate": f"75 A {tg_id} BC",
                "seats": seats,
            },
        },
    )
    assert r.status_code == 200, r.text
    assert set(r.json()["missing_documents"]) == {"driving_licence", "vehicle_registration", "driver_photo"}
    assert post(d, "/trips", trip_body()).status_code == 403  # not approved yet
    for kind in ("driving_licence", "vehicle_registration", "driver_photo"):
        up = d.post(
            f"{API}/driver/documents?kind={kind}",
            content=png(),
            headers={**csrf_headers(d), "Content-Type": "image/png"},
        )
        assert up.status_code == 201, up.text
    assert post(d, "/driver/submit").json()["status"] == "submitted"
    queue = admin.get(f"{API}/admin/drivers").json()
    entry = next(x for x in queue if x["phone"] == phone)
    driver_id, doc_id = entry["id"], entry["documents"][0]["id"]
    image = admin.get(f"{API}/admin/documents/{doc_id}")
    assert image.status_code == 200 and image.headers["content-type"] == "image/png"
    r = post(admin, f"/admin/drivers/{driver_id}/review", {"decision": "approve"})
    assert r.json()["status"] == "approved"
    return d


def trip_body(**kw) -> dict:
    return {
        "origin_id": SARIOSIYO,
        "destination_id": TERMIZ,
        "departs_at": TOMORROW_9.isoformat(),
        "seats": 3,
        "seat_price": 50_000,
        **kw,
    }


# --- sign-in -----------------------------------------------------------------------------------------
def test_telegram_sign_in_needs_the_senders_own_number(taxi):
    app = taxi()
    c = TestClient(app)
    code = c.post(f"{API}/auth/telegram/start").json()
    assert code["bot_url"] == f"https://t.me/uz_tg_name_bot?start={code['code']}"
    hook(app, 77, text=f"/start {code['code']}")
    hook(app, 77, contact={"user_id": 99, "phone_number": "998905556677"})  # somebody else's contact
    assert c.post(f"{API}/auth/telegram/finish", json={"code": code["code"]}).status_code == 202
    hook(app, 77, contact={"user_id": 77, "phone_number": "+998 90 555 66 77"})
    r = c.post(f"{API}/auth/telegram/finish", json={"code": code["code"]})
    assert r.status_code == 200 and r.json()["user"]["phone"] == "+998905556677"
    assert c.get("/api/v1/me").json()["user"]["phone"] == "+998905556677"
    # A code works once.
    assert c.post(f"{API}/auth/telegram/finish", json={"code": code["code"]}).status_code == 410
    assert app.state.taxi_sender.heard(77, "Faqat oʻzingizning raqamingizni yuboring")
    assert app.state.taxi_sender.heard(77, "Raqamingiz tasdiqlandi")


def test_signing_in_again_finds_the_same_account(taxi):
    app = taxi()
    first = sign_in(app, 5, "+998901000005").get("/api/v1/me").json()["user"]["id"]
    second = sign_in(app, 5, "+998901000005").get("/api/v1/me").json()["user"]["id"]
    assert first == second


def test_webhook_rejects_a_wrong_secret_and_unconfigured_bots(taxi):
    app = taxi()
    assert hook(app, 1, text="/start x", secret="wrong").status_code == 404
    bare = taxi(telegram_bot_token=None)
    assert TestClient(bare).post(f"{API}/auth/telegram/start").status_code == 503
    assert hook(bare, 1, text="/start x").status_code == 404


def test_admins_come_from_the_configured_phones(taxi):
    app = taxi()
    passenger = sign_in(app, 10, "+998901000010")
    assert passenger.get(f"{API}/admin/stats").status_code == 403
    admin = sign_in(app, 1, ADMIN_PHONE)
    assert admin.get(f"{API}/admin/stats").status_code == 200


# --- mode A: published trips ------------------------------------------------------------------------
def test_holding_seats_then_confirming_them_and_phone_privacy(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    assert trip["status"] == "published" and trip["driver"]["vehicle"]["plate"]

    public = TestClient(app).get(
        f"{API}/trips", params={"origin_id": SARIOSIYO, "destination_id": TERMIZ, "date": "2026-11-12"}
    )
    assert [t["id"] for t in public.json()] == [trip["id"]]
    assert public.json()[0]["driver"]["vehicle"]["plate"] is None  # hidden from the public

    passenger = sign_in(app, 20, "+998901000020")
    seats = TestClient(app).get(f"{API}/trips/{trip['id']}/seats").json()
    assert [s["label"] for s in seats] == ["A1", "B1", "B2"] and not any(s["taken"] for s in seats)

    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 2, "labels": ["B1", "B2"]}).json()
    # Held, not booked: the seats are the passenger's while they read the fare, the driver has
    # not been told, and there is no boarding code because there is nothing yet to board.
    assert (b["status"], b["total"], b["payment_method"], b["other"]["phone"]) == (
        "held",
        100_000,
        "cash",
        None,
    )
    assert b["seat_labels"] == ["B1", "B2"] and b["boarding_code"] is None
    assert not app.state.taxi_sender.heard(501, "Yangi yoʻlovchi")
    assert [s["taken"] for s in TestClient(app).get(f"{API}/trips/{trip['id']}/seats").json()] == [
        False,
        True,
        True,
    ]

    assert post(driver, f"/bookings/{b['id']}/confirm").status_code == 403  # only the passenger
    confirmed = post(passenger, f"/bookings/{b['id']}/confirm").json()
    # The passenger now sees the driver's number; "other" is the far side of the booking.
    assert confirmed["status"] == "confirmed" and confirmed["other"]["phone"] == "+998901112233"
    assert len(confirmed["boarding_code"]) == 6 and confirmed["seat_labels"] == ["B1", "B2"]
    assert app.state.taxi_sender.heard(501, "Yangi yoʻlovchi: B1, B2")
    # "A repeated confirmation returns the original booking."
    assert post(passenger, f"/bookings/{b['id']}/confirm").json()["id"] == b["id"]
    mine = passenger.get(f"{API}/bookings/mine").json()[0]
    assert mine["other"]["phone"] == "+998901112233" and mine["trip"]["driver"]["vehicle"]["plate"]
    assert TestClient(app).get(f"{API}/trips/{trip['id']}").json()["seats_free"] == 1


def test_two_passengers_never_get_the_same_seat(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body(seats=2)).json()
    a, b = sign_in(app, 21, "+998901000021"), sign_in(app, 22, "+998901000022")
    first = post(a, f"/trips/{trip['id']}/bookings", {"seats": 2}).json()
    assert first["seat_labels"] == ["A1", "B1"]
    assert TestClient(app).get(f"{API}/trips/{trip['id']}").json()["status"] == "full"
    assert post(b, f"/trips/{trip['id']}/bookings", {"seats": 1}).status_code == 409
    assert post(a, f"/bookings/{first['id']}/cancel").json()["status"] == "cancelled_by_passenger"
    again = TestClient(app).get(f"{API}/trips/{trip['id']}").json()
    assert (again["status"], again["seats_free"]) == ("published", 2)
    assert post(b, f"/trips/{trip['id']}/bookings", {"seats": 1}).status_code == 201


def test_an_unconfirmed_hold_expires_and_frees_the_seats(taxi, clock):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    passenger = sign_in(app, 23, "+998901000023")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 3}).json()
    assert b["seat_labels"] == ["A1", "B1", "B2"]
    clock.at = NOW + timedelta(minutes=6)  # the hold is five
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "expired"
    assert TestClient(app).get(f"{API}/trips/{trip['id']}").json()["seats_free"] == 3
    # The seats go back on the map by name, not just back into the count.
    assert not any(s["taken"] for s in TestClient(app).get(f"{API}/trips/{trip['id']}/seats").json())
    assert post(passenger, f"/bookings/{b['id']}/confirm").status_code == 409


def test_trips_must_start_or_end_in_surxondaryo(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    away = post(driver, "/trips", trip_body(origin_id=SAMARKAND, destination_id=TASHKENT))
    assert away.status_code == 422
    assert post(driver, "/trips", trip_body(origin_id=TASHKENT, destination_id=SARIOSIYO)).status_code == 201
    assert post(driver, "/trips", trip_body(origin_id=SARIOSIYO, destination_id=SARIOSIYO)).status_code == 422
    assert post(driver, "/trips", trip_body(seats=5)).status_code == 422  # the car has 4 seats
    past = post(driver, "/trips", trip_body(departs_at=(NOW + timedelta(minutes=5)).isoformat()))
    assert past.status_code == 422


def test_trip_lifecycle_and_ratings(taxi, clock):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    passenger = sign_in(app, 24, "+998901000024")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    code = post(passenger, f"/bookings/{b['id']}/confirm").json()["boarding_code"]
    assert post(driver, f"/trips/{trip['id']}/start").status_code == 409  # too early
    clock.at = TOMORROW_9 - timedelta(minutes=30)
    # Nothing leaves with a paid seat unaccounted for.
    assert post(driver, f"/trips/{trip['id']}/start").status_code == 409
    post(driver, f"/bookings/{b['id']}/check-in", {"code": code})
    assert post(driver, f"/trips/{trip['id']}/start").json()["status"] == "in_progress"
    assert post(passenger, f"/bookings/{b['id']}/cancel").status_code == 409
    assert post(driver, f"/trips/{trip['id']}/complete").json()["status"] == "completed"
    done = passenger.get(f"{API}/bookings/{b['id']}").json()
    assert done["status"] == "completed" and done["can_rate"]
    assert post(passenger, f"/bookings/{b['id']}/rating", {"stars": 5, "comment": "Zoʻr"}).status_code == 201
    assert post(passenger, f"/bookings/{b['id']}/rating", {"stars": 4}).status_code == 409
    rated = TestClient(app).get(f"{API}/trips/{trip['id']}").json()["driver"]
    assert (rated["rating"], rated["ratings_count"]) == (5.0, 1)


# --- mode B: requests and offers ----------------------------------------------------------------------
def test_request_offers_and_acceptance(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    d1 = approved_driver(app, admin, 501, "+998901112233")
    d2 = approved_driver(app, admin, 502, "+998901112244")
    passenger = sign_in(app, 30, "+998901000030")
    req = post(
        passenger,
        "/requests",
        {
            "origin_id": SARIOSIYO,
            "destination_id": TASHKENT,
            "earliest_at": (NOW + timedelta(hours=20)).isoformat(),
            "latest_at": (NOW + timedelta(hours=26)).isoformat(),
            "seats": 2,
            "whole_car": True,
        },
    ).json()
    assert req["status"] == "open"
    assert app.state.taxi_sender.heard(502, "Yangi soʻrov")
    assert passenger.get(f"{API}/requests/open").status_code == 403  # passengers are not drivers

    seen = d1.get(f"{API}/requests/open").json()
    assert [r["id"] for r in seen] == [req["id"]] and seen[0]["offers"] == []
    when = (NOW + timedelta(hours=22)).isoformat()
    o1 = post(d1, f"/requests/{req['id']}/offers", {"price": 900_000, "departs_at": when}).json()
    o2 = post(d2, f"/requests/{req['id']}/offers", {"price": 850_000, "departs_at": when}).json()
    outside = post(
        d2,
        f"/requests/{req['id']}/offers",
        {"price": 850_000, "departs_at": (NOW + timedelta(hours=30)).isoformat()},
    )
    assert outside.status_code == 422

    mine = passenger.get(f"{API}/requests/{req['id']}").json()
    assert [o["price"] for o in mine["offers"]] == [850_000, 900_000]
    booking = post(passenger, f"/offers/{o2['id']}/accept").json()
    assert (booking["status"], booking["price"], booking["source"]) == ("confirmed", 850_000, "request")
    assert booking["other"]["phone"] == "+998901112244"
    assert passenger.get(f"{API}/requests/{req['id']}").json()["status"] == "accepted"
    assert post(passenger, f"/offers/{o1['id']}/accept").status_code == 409
    assert app.state.taxi_sender.heard(501, "boshqa taklifni tanladi")
    # The trip made for this request is private.
    assert TestClient(app).get(f"{API}/trips/{booking['trip']['id']}").status_code == 404


# --- payments, fares and admin ------------------------------------------------------------------------
def test_online_payment_in_the_sandbox_and_refund(taxi):
    app = taxi(taxi_payment_methods=["test"])
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    rule = post(
        admin,
        "/admin/fare-rules",
        {
            "origin": "region:Surxondaryo viloyati",
            "destination": TERMIZ,
            "seat_min": 30_000,
            "seat_max": 80_000,
            "car_min": 100_000,
            "car_max": 300_000,
            "commission_percent": 5,
        },
    )
    assert rule.status_code == 200, rule.text
    assert post(driver, "/trips", trip_body(seat_price=90_000)).status_code == 422  # above the rule
    trip = post(driver, "/trips", trip_body(seat_price=60_000)).json()
    assert trip["seat_commission"] == 3_000

    passenger = sign_in(app, 40, "+998901000040")
    # Turning the sandbox on does not take cash away: it is what the pilot runs on and the app
    # offers it first. Only an unknown method is refused.
    cash = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1})
    assert cash.status_code == 201 and cash.json()["payment_method"] == "cash"
    post(passenger, f"/bookings/{cash.json()['id']}/cancel")
    bad = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1, "payment_method": "click"})
    assert bad.status_code == 422
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 2, "payment_method": "test"}).json()
    assert (b["price"], b["commission"], b["total"]) == (120_000, 6_000, 126_000)
    assert post(passenger, f"/bookings/{b['id']}/confirm").json()["status"] == "awaiting_payment"
    pay = post(passenger, f"/bookings/{b['id']}/payments").json()
    assert pay["amount"] == 126_000 and pay["checkout_url"].endswith(pay["payment_id"])
    paid = post(passenger, f"/payments/test/{pay['payment_id']}/complete", {"paid": True}).json()
    assert paid["status"] == "confirmed"
    again = post(passenger, f"/payments/test/{pay['payment_id']}/complete", {"paid": False}).json()
    assert again["status"] == "confirmed"  # a repeated message changes nothing

    refund = post(
        admin, f"/admin/payments/{pay['payment_id']}/refund", {"amount": 26_000, "reason": "kech qoldi"}
    )
    assert refund.json()["status"] == "partially_refunded"
    assert (
        post(
            admin, f"/admin/payments/{pay['payment_id']}/refund", {"amount": 200_000, "reason": "x" * 3}
        ).status_code
        == 422
    )
    stats = admin.get(f"{API}/admin/stats").json()
    assert stats["paid_total"] == 100_000 and stats["bookings"]["confirmed"] == 1


def test_unpaid_booking_expires(taxi, clock):
    app = taxi(taxi_payment_methods=["test"])
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    passenger = sign_in(app, 41, "+998901000041")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1, "payment_method": "test"}).json()
    post(passenger, f"/bookings/{b['id']}/confirm")
    clock.at = NOW + timedelta(minutes=16)
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "expired"
    assert TestClient(app).get(f"{API}/trips/{trip['id']}").json()["seats_free"] == 3


def test_suspending_a_driver_cancels_their_trips(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    passenger = sign_in(app, 50, "+998901000050")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    driver_id = admin.get(f"{API}/admin/drivers", params={"status": "approved"}).json()[0]["id"]
    assert (
        post(admin, f"/admin/drivers/{driver_id}/review", {"decision": "suspend"}).status_code == 422
    )  # reason
    post(admin, f"/admin/drivers/{driver_id}/review", {"decision": "suspend", "reason": "shikoyatlar"})
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "cancelled_by_driver"
    assert post(driver, "/trips", trip_body()).status_code == 403


def test_complaints_reach_the_admin(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    passenger = sign_in(app, 60, "+998901000060")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    stranger = sign_in(app, 61, "+998901000061")
    assert (
        post(
            stranger, f"/bookings/{b['id']}/complaints", {"kind": "other", "text": "Bu mening safarim emas"}
        ).status_code
        == 404
    )
    assert (
        post(
            passenger,
            f"/bookings/{b['id']}/complaints",
            {"kind": "behaviour", "text": "Haydovchi qoʻpol gapirdi"},
        ).status_code
        == 201
    )
    listed = admin.get(f"{API}/admin/complaints").json()
    assert listed[0]["author_phone"] == "+998901000060"
    done = post(
        admin, f"/admin/complaints/{listed[0]['id']}", {"status": "resolved", "resolution": "Ogohlantirildi"}
    )
    assert done.json()["status"] == "resolved"
    assert app.state.taxi_sender.heard(60, "Shikoyatingiz koʻrib chiqildi")


# --- the mobile app ------------------------------------------------------------------------------
def test_mobile_sign_in_returns_a_bearer_token_that_needs_no_csrf(taxi):
    app = taxi()
    phone_app = TestClient(app)
    code = phone_app.post(f"{API}/auth/telegram/start").json()["code"]
    hook(app, 70, text=f"/start {code}")
    hook(app, 70, contact={"user_id": 70, "phone_number": "998901000070"})
    r = phone_app.post(f"{API}/auth/telegram/finish", json={"code": code, "mobile": True})
    assert r.status_code == 200 and "yolci_session" not in r.cookies
    token = r.json()["token"]
    auth = {"Authorization": f"Bearer {token}"}

    fresh = TestClient(app)  # no cookies at all, like the phone app
    assert fresh.get("/api/v1/me", headers=auth).json()["user"]["phone"] == "+998901000070"
    made = fresh.post(
        f"{API}/driver/profile",
        headers=auth,
        json={
            "full_name": "Mobil Haydovchi",
            "vehicle": {
                "make_model": "Chevrolet Lacetti",
                "color": "qora",
                "plate": "75 B 700 AA",
                "seats": 4,
            },
        },
    )
    assert made.status_code == 200, made.text
    assert fresh.get("/api/v1/me", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert fresh.get("/api/v1/me", headers={"Authorization": f"Basic {token}"}).status_code == 401


def test_browser_sessions_still_need_the_csrf_token(taxi):
    app = taxi()
    browser = sign_in(app, 71, "+998901000071")
    r = browser.post(
        f"{API}/driver/profile",
        json={
            "full_name": "Brauzer Haydovchi",
            "vehicle": {
                "make_model": "Chevrolet Lacetti",
                "color": "qora",
                "plate": "75 B 701 AA",
                "seats": 4,
            },
        },
    )
    assert r.status_code == 403


# --- SMS sign-in (the Yölçi app) ----------------------------------------------------------------------
class SmsRecorder:
    def __init__(self) -> None:
        self.sent: list[tuple[str, str, str]] = []

    async def send(self, phone: str, text: str, code: str) -> bool:
        self.sent.append((phone, text, code))
        return True

    def code(self) -> str:
        return self.sent[-1][2]


def sms_app(taxi, **overrides):
    app = taxi(sms_provider="console", **overrides)
    app.state.taxi_sms = SmsRecorder()
    return app


def test_sms_sign_in_creates_the_account_once_and_returns_a_token(taxi, clock):
    app = sms_app(taxi)
    phone_app = TestClient(app)
    r = phone_app.post(f"{API}/auth/sms/send", json={"phone": "+998 90 777 66 55"})
    assert r.status_code == 202 and r.json()["phone"] == "+998907776655"
    code = app.state.taxi_sms.code()
    wrong = phone_app.post(
        f"{API}/auth/sms/verify",
        json={"phone": "+998907776655", "code": "000000" if code != "000000" else "111111", "mobile": True},
    )
    assert wrong.status_code == 400 and "attempts left" in wrong.json()["error"]["message"]
    ok = phone_app.post(
        f"{API}/auth/sms/verify", json={"phone": "+998907776655", "code": code, "mobile": True}
    )
    assert ok.status_code == 200, ok.text
    token = ok.json()["token"]
    me = TestClient(app).get("/api/v1/me", headers={"Authorization": f"Bearer {token}"}).json()["user"]
    assert me["phone"] == "+998907776655"
    # A code works once; asking again too soon is refused; later it works and finds the same account.
    assert (
        phone_app.post(
            f"{API}/auth/sms/verify", json={"phone": "+998907776655", "code": code, "mobile": True}
        ).status_code
        == 400
    )
    assert phone_app.post(f"{API}/auth/sms/send", json={"phone": "+998907776655"}).status_code == 429
    clock.at = NOW + timedelta(minutes=2)
    phone_app.post(f"{API}/auth/sms/send", json={"phone": "+998907776655"})
    again = phone_app.post(
        f"{API}/auth/sms/verify",
        json={"phone": "+998907776655", "code": app.state.taxi_sms.code(), "mobile": True},
    )
    assert again.json()["user"]["id"] == me["id"]


def test_sms_codes_expire_and_lock_after_too_many_attempts(taxi, clock):
    app = sms_app(taxi)
    c = TestClient(app)
    c.post(f"{API}/auth/sms/send", json={"phone": "+998907776654"})
    code = app.state.taxi_sms.code()
    bad = "123456" if code != "123456" else "654321"
    for _ in range(5):
        c.post(f"{API}/auth/sms/verify", json={"phone": "+998907776654", "code": bad})
    assert c.post(f"{API}/auth/sms/verify", json={"phone": "+998907776654", "code": code}).status_code == 400
    clock.at = NOW + timedelta(minutes=2)
    c.post(f"{API}/auth/sms/send", json={"phone": "+998907776654"})
    clock.at = NOW + timedelta(minutes=10)  # past the 5-minute life of the code
    assert (
        c.post(
            f"{API}/auth/sms/verify", json={"phone": "+998907776654", "code": app.state.taxi_sms.code()}
        ).status_code
        == 400
    )


def test_sms_needs_a_provider_and_an_uzbek_number(taxi):
    off = taxi()
    assert TestClient(off).post(f"{API}/auth/sms/send", json={"phone": "+998907776655"}).status_code == 503
    assert TestClient(off).get(f"{API}/config").json()["sms_login"] is False
    app = sms_app(taxi)
    assert TestClient(app).post(f"{API}/auth/sms/send", json={"phone": "+7 999 123 45 67"}).status_code == 422
    assert TestClient(app).post(f"{API}/auth/sms/send", json={"phone": "+99890123"}).status_code == 422


def test_the_console_sms_provider_is_refused_in_production(settings):
    from pydantic import ValidationError

    from app.core.config import Settings

    with pytest.raises(ValidationError):
        Settings(
            environment="production",
            database_url="postgresql://u:strong@db/x",
            cors_origins=["https://yolci.example"],
            sms_provider="console",
        )


# --- drafts, filters, popular routes, inbox, payment status -------------------------------------------
def test_drafts_stay_private_until_published(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    draft = post(driver, "/trips", trip_body(publish=False)).json()
    assert draft["status"] == "draft"
    search = {"origin_id": SARIOSIYO, "destination_id": TERMIZ, "date": "2026-11-12"}
    assert TestClient(app).get(f"{API}/trips", params=search).json() == []
    assert post(driver, f"/trips/{draft['id']}/publish").json()["status"] == "published"
    assert len(TestClient(app).get(f"{API}/trips", params=search).json()) == 1
    other = post(driver, "/trips", trip_body(publish=False)).json()
    assert driver.delete(f"{API}/trips/{other['id']}", headers=csrf_headers(driver)).status_code == 204
    assert driver.delete(f"{API}/trips/{draft['id']}", headers=csrf_headers(driver)).status_code == 409


def test_search_filters_by_category_and_time_and_lists_popular_routes(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    post(driver, "/trips", trip_body())  # 09:00, economy car
    post(driver, "/trips", trip_body(departs_at=(TOMORROW_9 + timedelta(hours=5)).isoformat()))  # 14:00
    base = {"origin_id": SARIOSIYO, "destination_id": TERMIZ, "date": "2026-11-12"}
    pub = TestClient(app)
    assert len(pub.get(f"{API}/trips", params=base).json()) == 2
    assert len(pub.get(f"{API}/trips", params={**base, "after": "12:00"}).json()) == 1
    assert pub.get(f"{API}/trips", params={**base, "category": "comfort"}).json() == []
    assert (
        pub.get(f"{API}/trips", params={**base, "category": "economy"}).json()[0]["driver"]["vehicle"][
            "category"
        ]
        == "economy"
    )
    popular = pub.get(f"{API}/trips/popular").json()
    assert popular[0]["origin_id"] == SARIOSIYO and popular[0]["journeys"] == 2


def test_notifications_inbox_records_telegram_delivery(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    passenger = sign_in(app, 80, "+998901000080")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    assert b["payment_status"] == "unpaid"
    post(passenger, f"/bookings/{b['id']}/confirm")
    inbox = passenger.get(f"{API}/notifications").json()
    assert inbox["unread"] == 1
    assert inbox["items"][0]["kind"] == "booking_confirmed" and inbox["items"][0]["telegram_status"] == "sent"
    assert passenger.post(f"{API}/notifications/read", headers=csrf_headers(passenger)).status_code == 204
    assert passenger.get(f"{API}/notifications").json()["unread"] == 0
    kinds = {n["kind"] for n in driver.get(f"{API}/notifications").json()["items"]}
    assert {"booking_made", "driver_approved"} <= kinds


# --- admin: journeys, people, history, analytics -------------------------------------------------------
def test_admin_suspends_a_listing_and_blocks_an_account(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    passenger = sign_in(app, 90, "+998901000090")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()

    listed = admin.get(f"{API}/admin/journeys", params={"status": "published"}).json()
    assert [x["id"] for x in listed] == [trip["id"]] and listed[0]["bookings"] == 1
    assert post(admin, f"/admin/journeys/{trip['id']}/suspend", {}).status_code == 422
    done = post(admin, f"/admin/journeys/{trip['id']}/suspend", {"reason": "notoʻgʻri narx"}).json()
    assert done["status"] == "cancelled"
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "cancelled_by_driver"

    found = admin.get(f"{API}/admin/users", params={"q": "000090"}).json()
    assert len(found) == 1 and found[0]["bookings"] == 1
    me = admin.get("/api/v1/me").json()["user"]["id"]
    assert post(admin, f"/admin/users/{me}/block", {"reason": "x"}).status_code == 409
    blocked = post(admin, f"/admin/users/{found[0]['id']}/block", {"reason": "spam"}).json()
    assert blocked["is_active"] is False
    assert passenger.get("/api/v1/me").status_code == 401  # signed out everywhere
    assert post(admin, f"/admin/users/{found[0]['id']}/unblock").json()["is_active"] is True

    history = admin.get(f"{API}/admin/history", params={"subject_type": "user"}).json()
    assert history[0]["new_status"] == "active" and history[1]["reason"] == "spam"
    assert history[1]["actor_phone"] == ADMIN_PHONE
    assert driver.get(f"{API}/admin/history").status_code == 403


def test_admin_analytics_uses_real_numbers_and_marks_missing_ones(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    empty = admin.get(f"{API}/admin/analytics").json()
    assert (
        empty["bookings_total"] == 0
        and empty["booking_conversion"] is None
        and empty["average_booking_value"] is None
    )
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    p1 = sign_in(app, 91, "+998901000091")
    b = post(p1, f"/trips/{trip['id']}/bookings", {"seats": 2}).json()
    post(p1, f"/bookings/{b['id']}/confirm")
    stats = admin.get(f"{API}/admin/analytics").json()
    assert stats["bookings_total"] == 1 and stats["booking_conversion"] == 1.0
    assert stats["average_booking_value"] == 100_000 and stats["active_drivers_30d"] == 1
    assert stats["daily_bookings"][-1]["count"] == 1 and len(stats["daily_bookings"]) == 14
    # No fare rule here, so no commission: the platform carries 100 000 and earns nothing on it.
    assert stats["gross_booked"] == 100_000 and stats["commission_earned"] == 0


def test_admin_analytics_separates_what_was_booked_from_what_yolci_earned(taxi):
    """The two money figures are different money and the dashboard must not conflate them.

    gross_booked is the fares passengers owe drivers; commission_earned is Yölçi's own cut, the
    only part that is income. A cancelled booking owes nobody anything and counts in neither.
    """
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    empty = admin.get(f"{API}/admin/analytics").json()
    assert empty["gross_booked"] == 0 and empty["commission_earned"] == 0

    driver = approved_driver(app, admin)
    assert post(
        admin,
        "/admin/fare-rules",
        {
            "origin": "region:Surxondaryo viloyati",
            "destination": TERMIZ,
            "seat_min": 30_000,
            "seat_max": 80_000,
            "car_min": 100_000,
            "car_max": 300_000,
            "commission_percent": 5,
        },
    ).status_code == 200
    trip = post(driver, "/trips", trip_body(seat_price=60_000)).json()

    kept = sign_in(app, 92, "+998901000092")
    b = post(kept, f"/trips/{trip['id']}/bookings", {"seats": 2}).json()
    assert (b["price"], b["commission"], b["total"]) == (120_000, 6_000, 126_000)
    assert post(kept, f"/bookings/{b['id']}/confirm").json()["status"] == "confirmed"

    gone = sign_in(app, 93, "+998901000093")
    dropped = post(gone, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    post(gone, f"/bookings/{dropped['id']}/cancel")

    stats = admin.get(f"{API}/admin/analytics").json()
    assert stats["bookings_total"] == 2  # the cancelled one is still a booking
    assert stats["gross_booked"] == 126_000  # but its 63 000 is in neither figure
    assert stats["commission_earned"] == 6_000


def test_config_lists_categories_and_emergency_numbers(taxi):
    cfg = TestClient(taxi()).get(f"{API}/config").json()
    assert cfg["vehicle_categories"] == ["economy", "comfort", "minivan"]
    assert cfg["emergency_numbers"] == {"fire": "101", "police": "102", "ambulance": "103"}


def test_driver_profile_keeps_category_and_service_area(taxi):
    app = taxi()
    d = sign_in(app, 95, "+998901000095")
    r = post(
        d,
        "/driver/profile",
        {
            "full_name": "Kategoriya Haydovchi",
            "service_region": "Surxondaryo viloyati",
            "vehicle": {
                "make_model": "Kia Carnival",
                "color": "qora",
                "plate": "75 C 950 CC",
                "seats": 7,
                "category": "minivan",
            },
        },
    ).json()
    assert r["service_region"] == "Surxondaryo viloyati" and r["vehicle"]["category"] == "minivan"
    bad = post(
        d,
        "/driver/profile",
        {
            "full_name": "Kategoriya Haydovchi",
            "service_region": "Atlantis",
            "vehicle": {"make_model": "Kia Carnival", "color": "qora", "plate": "75 C 950 CC", "seats": 7},
        },
    )
    assert bad.status_code == 422


def test_region_guide_for_the_explore_section(client):
    en = client.get("/api/v1/regions/samarkand/guide").json()
    assert en["language"] == "en" and en["places"][0]["name"] == "Registan Square"
    assert en["places"][0]["image"] == "/media/guide/samarkand/registan.webp"
    assert client.get(en["places"][0]["image"]).headers["content-type"] == "image/webp"
    uz = client.get("/api/v1/regions/samarkand/guide", params={"lang": "uz"}).json()
    assert uz["language"] == "uz" and uz["places"][0]["name"] != "Registan Square"
    assert client.get("/api/v1/regions/atlantis/guide").status_code == 404


# --- vehicles, boarding, cash payments, route switches, features ----------------------------------------
def test_a_changed_car_needs_a_new_check_before_trips(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    profile = driver.get(f"{API}/driver/profile").json()
    assert profile["vehicle"]["status"] == "approved"  # approved together with the driver
    post(
        driver,
        "/driver/profile",
        {
            "full_name": "Vali Aliyev",
            "vehicle": {
                "make_model": "Chevrolet Gentra",
                "color": "oq",
                "plate": "75 A 501 BC",
                "seats": 4,
                "year": 2021,
            },
        },
    )
    car = driver.get(f"{API}/driver/profile").json()["vehicle"]
    assert car["status"] == "submitted" and car["year"] == 2021
    entry = next(
        x
        for x in admin.get(f"{API}/admin/drivers", params={"status": ""}).json()
        if x["phone"] == "+998901112233"
    )
    post(admin, f"/admin/drivers/{entry['id']}/review", {"decision": "approve"})
    assert post(driver, "/trips", trip_body()).status_code == 201
    rejected = post(
        admin, f"/admin/vehicles/{car['id']}/review", {"decision": "reject", "reason": "rasm aniq emas"}
    )
    assert rejected.json()["vehicle"]["status"] == "rejected"
    assert post(driver, "/trips", trip_body()).status_code == 403
    assert post(admin, f"/admin/vehicles/{car['id']}/review", {"decision": "reject"}).status_code == 422


def test_boarding_then_start_and_cash_recording_with_earnings(taxi, clock):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body(seat_price=60_000)).json()
    passenger = sign_in(app, 96, "+998901000096")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 2}).json()
    assert post(driver, f"/bookings/{b['id']}/cash-paid").status_code == 409  # not confirmed yet
    b = post(passenger, f"/bookings/{b['id']}/confirm").json()
    assert post(driver, f"/trips/{trip['id']}/board").status_code == 409  # too early
    clock.at = TOMORROW_9 - timedelta(minutes=20)
    assert post(driver, f"/trips/{trip['id']}/board").json()["status"] == "boarding"
    assert passenger.get(f"{API}/notifications").json()["items"][0]["kind"] == "driver_arrival"
    assert post(driver, f"/bookings/{b['id']}/check-in", {"code": "000000"}).status_code in (200, 422)
    assert post(passenger, f"/bookings/{b['id']}/check-in").status_code == 403  # the driver's job
    aboard = post(driver, f"/bookings/{b['id']}/check-in", {"code": b["boarding_code"]}).json()
    assert aboard["boarded_at"] is not None
    assert post(passenger, f"/bookings/{b['id']}/cash-paid").status_code == 403
    paid = post(driver, f"/bookings/{b['id']}/cash-paid").json()
    assert paid["payment_status"] == "paid"
    assert post(driver, f"/bookings/{b['id']}/cash-paid").status_code == 409
    assert post(driver, f"/trips/{trip['id']}/start").json()["status"] == "in_progress"
    post(driver, f"/trips/{trip['id']}/complete")
    earn = driver.get(f"{API}/driver/earnings").json()
    assert earn == {
        "completed_bookings": 1,
        "gross": 120_000,
        "platform_fees": 0,
        "net": 120_000,
        "paid_bookings": 1,
        "unpaid_bookings": 0,
    }
    assert passenger.get(f"{API}/driver/earnings").status_code == 403


def test_route_switches_close_unlisted_and_disabled_routes(taxi):
    app = taxi(taxi_routes_restricted=True)
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    assert post(driver, "/trips", trip_body()).status_code == 422  # no route opened yet
    rule = {
        "origin": SARIOSIYO,
        "destination": TERMIZ,
        "seat_min": 10_000,
        "seat_max": 100_000,
        "car_min": 50_000,
        "car_max": 400_000,
        "commission_percent": 0,
        "enabled": True,
    }
    post(admin, "/admin/fare-rules", rule)
    assert post(driver, "/trips", trip_body()).status_code == 201
    post(admin, "/admin/fare-rules", {**rule, "enabled": False})
    assert post(driver, "/trips", trip_body()).status_code == 422
    passenger = sign_in(app, 97, "+998901000097")
    req = post(
        passenger,
        "/requests",
        {
            "origin_id": SARIOSIYO,
            "destination_id": TERMIZ,
            "earliest_at": (NOW + timedelta(hours=20)).isoformat(),
            "latest_at": (NOW + timedelta(hours=22)).isoformat(),
            "seats": 1,
        },
    )
    assert req.status_code == 422
    assert TestClient(app).get(f"{API}/config").json()["routes_restricted"] is True


def test_extra_sections_are_a_setting_and_complaints_get_an_owner(taxi):
    assert TestClient(taxi()).get(f"{API}/config").json()["features"] == ["explore", "tai", "stays"]
    assert TestClient(taxi(taxi_app_features=[])).get(f"{API}/config").json()["features"] == []
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    passenger = sign_in(app, 98, "+998901000098")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    post(passenger, f"/bookings/{b['id']}/complaints", {"kind": "other", "text": "Haydovchi kech keldi juda"})
    c = admin.get(f"{API}/admin/complaints").json()[0]
    assert c["assigned_phone"] is None
    taken = post(admin, f"/admin/complaints/{c['id']}", {"status": "in_review"}).json()
    assert taken["assigned_phone"] == ADMIN_PHONE


# --- Telegram Gateway (the code inside Telegram instead of an SMS) ----------------------------
class _Fallback:
    def __init__(self) -> None:
        self.sent: list[tuple[str, str, str]] = []

    async def send(self, phone: str, text: str, code: str) -> bool:
        self.sent.append((phone, text, code))
        return True


def _gateway_that_cannot_deliver(monkeypatch, fallback):
    async def refuse(self, phone: str, code: str) -> bool:
        return False

    monkeypatch.setattr(sms.TelegramGatewaySms, "_deliver", refuse)
    return sms.TelegramGatewaySms("token", 300, fallback)


def test_a_number_without_telegram_is_handed_to_sms(monkeypatch) -> None:
    # Telegram reaches only people who have it, so the rest must still get their code.
    fallback = _Fallback()
    gateway = _gateway_that_cannot_deliver(monkeypatch, fallback)
    assert asyncio.run(gateway.send("+998901234567", "Yölçi: 123456", "123456")) is True
    assert fallback.sent == [("+998901234567", "Yölçi: 123456", "123456")]


def test_without_a_fallback_a_failed_delivery_is_reported(monkeypatch) -> None:
    # The route turns False into "could not send" rather than telling the caller a code is coming.
    gateway = _gateway_that_cannot_deliver(monkeypatch, None)
    assert asyncio.run(gateway.send("+998901234567", "Yölçi: 123456", "123456")) is False


def test_the_gateway_is_built_with_eskiz_behind_it() -> None:
    made = sms.make_sms(
        Settings(
            _env_file=None,
            sms_provider="telegram_gateway",
            telegram_gateway_token="gateway-token",
            eskiz_email="pilot@example.com",
            eskiz_password="secret",
        )
    )
    assert isinstance(made, sms.TelegramGatewaySms)
    assert isinstance(made.fallback, sms.EskizSms)


def test_the_gateway_needs_a_token() -> None:
    assert sms.make_sms(Settings(_env_file=None, sms_provider="telegram_gateway")) is None


# --- Telegram's own login button ---------------------------------------------------------------
def widget_payload(tg_id: int, *, when=NOW, token: str = "123:test", **extra) -> dict:
    """What Telegram's button hands the page, signed the way Telegram signs it."""
    data: dict = {"id": tg_id, "first_name": f"U{tg_id}", "auth_date": int(when.timestamp()), **extra}
    checked = "\n".join(sorted(f"{k}={v}" for k, v in data.items()))
    secret = hashlib.sha256(token.encode()).digest()
    return data | {"hash": hmac.new(secret, checked.encode(), hashlib.sha256).hexdigest()}


def test_the_telegram_button_signs_in_an_account_already_tied_to_it(taxi):
    app = taxi()
    sign_in(app, 5001, "+998901234501")  # the bot flow ties Telegram 5001 to the account
    r = TestClient(app).post(f"{API}/auth/telegram/widget", json=widget_payload(5001))
    assert r.status_code == 200, r.text
    assert r.json()["user"]["phone"] == "+998901234501"


def test_the_telegram_button_never_makes_an_account(taxi):
    # The button gives no phone number, and Yölçi cannot use an account without a verified one.
    app = taxi()
    r = TestClient(app).post(f"{API}/auth/telegram/widget", json=widget_payload(5002))
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "telegram_not_linked"


def test_an_unsigned_or_altered_payload_is_refused(taxi):
    app = taxi()
    sign_in(app, 5003, "+998901234503")
    c = TestClient(app)

    forged = widget_payload(5003) | {"hash": "0" * 64}
    assert c.post(f"{API}/auth/telegram/widget", json=forged).status_code == 410

    # Signed for a different Telegram account, then the id swapped: the signature covers every field.
    swapped = widget_payload(9999) | {"id": 5003}
    assert c.post(f"{API}/auth/telegram/widget", json=swapped).status_code == 410

    # Signed with something other than the bot token.
    other_token = widget_payload(5003, token="999:other")
    assert c.post(f"{API}/auth/telegram/widget", json=other_token).status_code == 410


def test_an_old_payload_cannot_be_replayed(taxi):
    app = taxi()
    sign_in(app, 5004, "+998901234504")
    stale = widget_payload(5004, when=NOW - timedelta(hours=2))
    assert TestClient(app).post(f"{API}/auth/telegram/widget", json=stale).status_code == 410


def test_the_button_is_off_without_a_bot(taxi):
    app = taxi(telegram_bot_token=None)
    r = TestClient(app).post(f"{API}/auth/telegram/widget", json=widget_payload(5005))
    assert r.status_code == 503


# --- the fixed development code ------------------------------------------------------------------
def test_a_development_code_stays_the_same_but_is_still_used_once(taxi, clock):
    app = sms_app(taxi, otp_dev_code="424242")
    c = TestClient(app)
    phone = {"phone": "+998907776644"}

    assert c.post(f"{API}/auth/sms/send", json=phone).status_code == 202
    assert app.state.taxi_sms.code() == "424242"
    assert c.post(f"{API}/auth/sms/verify", json=phone | {"code": "424242"}).status_code == 200

    # Knowing it is not enough: it is spent, and the next one has to be asked for.
    assert c.post(f"{API}/auth/sms/verify", json=phone | {"code": "424242"}).status_code == 400

    clock.at = NOW + timedelta(minutes=2)
    assert c.post(f"{API}/auth/sms/send", json=phone).status_code == 202
    assert app.state.taxi_sms.code() == "424242"
    assert c.post(f"{API}/auth/sms/verify", json=phone | {"code": "424242"}).status_code == 200


def test_the_development_code_does_not_escape_the_wait_between_codes(taxi):
    app = sms_app(taxi, otp_dev_code="424242")
    c = TestClient(app)
    assert c.post(f"{API}/auth/sms/send", json={"phone": "+998907776633"}).status_code == 202
    assert c.post(f"{API}/auth/sms/send", json={"phone": "+998907776633"}).status_code == 429


def test_the_screens_are_told_the_development_code(taxi):
    told = TestClient(sms_app(taxi, otp_dev_code="424242")).get(f"{API}/config").json()
    assert told["sms_development"] is True and told["sms_dev_code"] == "424242"
    plain = TestClient(sms_app(taxi)).get(f"{API}/config").json()
    assert plain["sms_dev_code"] is None


# --- how long a code is --------------------------------------------------------------------------
def test_a_code_has_the_configured_number_of_digits(taxi):
    """Four digits where the deployment asks for four, six where it does not say."""
    short = sms_app(taxi, otp_code_digits=4)
    c = TestClient(short)
    assert c.post(f"{API}/auth/sms/send", json={"phone": "+998907775511"}).status_code == 202
    code = short.state.taxi_sms.code()
    assert len(code) == 4 and code.isdigit()
    assert c.post(f"{API}/auth/sms/verify", json={"phone": "+998907775511", "code": code}).status_code == 200

    plain = sms_app(taxi)
    TestClient(plain).post(f"{API}/auth/sms/send", json={"phone": "+998907775512"})
    assert len(plain.state.taxi_sms.code()) == 6


def test_the_apps_are_told_how_long_a_code_is(taxi):
    """The code box is built to this, so a client that guessed six would never accept four."""
    assert TestClient(sms_app(taxi, otp_code_digits=4)).get(f"{API}/config").json()["otp_digits"] == 4
    assert TestClient(sms_app(taxi)).get(f"{API}/config").json()["otp_digits"] == 6


def test_a_development_code_of_the_wrong_length_is_refused_at_startup():
    """Six digits against a four-digit box is a sign-in nobody can complete; say so early."""
    with pytest.raises(ValidationError, match="must have 4 digits"):
        Settings(otp_code_digits=4, otp_dev_code="424242")
    # And the matching pair is accepted.
    assert Settings(otp_code_digits=4, otp_dev_code="0000").otp_dev_code == "0000"


def test_the_womens_seats_are_kept_for_women(taxi):
    """A reserved seat is reserved: everybody else books around the block, not into it."""
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body(seats=4, women_seats=2)).json()
    assert (trip["women_seats"], trip["women_free"]) == (2, 2)

    anyone = sign_in(app, 31, "+998901000031")
    # Three of the four seats are open to anybody; the fourth would eat into the block.
    assert post(anyone, f"/trips/{trip['id']}/bookings", {"seats": 3}).status_code == 409
    taken = post(anyone, f"/trips/{trip['id']}/bookings", {"seats": 2}).json()
    assert taken["for_women"] is False

    now = TestClient(app).get(f"{API}/trips/{trip['id']}").json()
    assert (now["seats_free"], now["women_free"]) == (2, 2)

    # The block is still whole, and only a women's booking may take it.
    woman = sign_in(app, 32, "+998901000032")
    hers = post(woman, f"/trips/{trip['id']}/bookings", {"seats": 2, "for_women": True}).json()
    assert hers["for_women"] is True
    full = TestClient(app).get(f"{API}/trips/{trip['id']}").json()
    assert (full["seats_free"], full["women_free"], full["status"]) == (0, 0, "full")

    # Cancelling gives the seats back to the block they came from.
    assert post(woman, f"/bookings/{hers['id']}/cancel").json()["status"] == "cancelled_by_passenger"
    back = TestClient(app).get(f"{API}/trips/{trip['id']}").json()
    assert (back["seats_free"], back["women_free"]) == (2, 2)


def test_a_driver_cannot_reserve_more_seats_than_the_car_has(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    assert post(driver, "/trips", trip_body(seats=3, women_seats=4)).status_code == 422


def test_the_pilot_can_be_held_to_its_own_region(taxi):
    """With taxi_home_routes_only the app offers, and accepts, Surxondaryo and nothing else."""
    app = taxi(taxi_home_routes_only=True)
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)

    offered = TestClient(app).get(f"{API}/places").json()
    assert offered, "the pilot still has places to offer"
    # The reference data spells the region both ways, and both are configured as home.
    assert {p["region"] for p in offered} == {"Surxondaryo viloyati"}
    assert all(p["home"] for p in offered)

    # A trip with one end outside is refused by the server, not merely hidden by the picker.
    out = post(driver, "/trips", trip_body(origin_id=SARIOSIYO, destination_id=TASHKENT))
    assert out.status_code == 422
    assert out.json()["error"]["details"][0]["field"] == "destination_id"
    assert post(driver, "/trips", trip_body(origin_id=SARIOSIYO, destination_id=TERMIZ)).status_code == 201


def test_without_that_rule_one_end_in_the_region_is_enough(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    assert post(driver, "/trips", trip_body(origin_id=SARIOSIYO, destination_id=TASHKENT)).status_code == 201
    wide = TestClient(app).get(f"{API}/places").json()
    assert any(not p["home"] for p in wide)


# ---- the card a passenger means to pay with ------------------------------------------------
#
# What these guard is mostly an absence: there is no way to send a card number to this server and
# nowhere to put one. The rest is the small amount of behaviour a saved card has -- one default,
# no duplicates, no expired cards, and nobody else's.


def test_a_card_keeps_only_its_last_four_and_never_a_number(taxi):
    app = taxi()
    c = sign_in(app, 700, "+998901000700")
    r = post(c, "/cards", {"brand": "humo", "last4": "4821", "expires_month": 12, "expires_year": 2030})
    assert r.status_code == 201, r.text
    card = r.json()
    assert card == {
        "id": card["id"],
        "brand": "humo",
        "last4": "4821",
        "expires_month": 12,
        "expires_year": 2030,
        "holder": None,
        "is_default": True,  # the first card saved is the one meant by default
    }
    # Anything that looks like a card number is refused by the body itself.
    for bad in ["8600123456784821", "482", "48a1", ""]:
        body = {"brand": "humo", "last4": bad, "expires_month": 12, "expires_year": 2030}
        assert post(c, "/cards", body).status_code == 422
    # And there is no field it could arrive in under another name.
    sneaky = post(
        c,
        "/cards",
        {
            "brand": "humo", "last4": "4821", "expires_month": 12, "expires_year": 2030,
            "number": "8600123456784821",
        },
    )
    assert sneaky.status_code == 422
    for field in ({"holder": "8600 1234 5678 4821"}, {"cvv": "123"}):
        body = {"brand": "humo", "last4": "1234", "expires_month": 12, "expires_year": 2030}
        assert post(c, "/cards", {**body, **field}).status_code == 422
    assert "number" not in c.get(f"{API}/cards").json()[0]


def test_an_expired_card_is_refused(taxi):
    app = taxi()
    c = sign_in(app, 701, "+998901000701")
    r = post(c, "/cards", {"brand": "uzcard", "last4": "1111", "expires_month": 1, "expires_year": 2020})
    assert r.status_code == 422, r.text


def test_the_same_card_is_not_saved_twice(taxi):
    app = taxi()
    c = sign_in(app, 702, "+998901000702")
    body = {"brand": "visa", "last4": "4242", "expires_month": 6, "expires_year": 2031}
    assert post(c, "/cards", body).status_code == 201
    assert post(c, "/cards", body).status_code == 409


def test_exactly_one_card_is_the_default_and_removing_it_passes_it_on(taxi):
    app = taxi()
    c = sign_in(app, 703, "+998901000703")
    one = {"brand": "humo", "last4": "0001", "expires_month": 5, "expires_year": 2030}
    first = post(c, "/cards", one).json()
    two = {"brand": "uzcard", "last4": "0002", "expires_month": 5, "expires_year": 2030}
    second = post(c, "/cards", two).json()
    assert [first["is_default"], second["is_default"]] == [True, False]

    assert post(c, f"/cards/{second['id']}/default").status_code == 200
    held = c.get(f"{API}/cards").json()
    assert [x["is_default"] for x in held] == [True, False]
    assert held[0]["last4"] == "0002"

    assert c.delete(f"{API}/cards/{second['id']}", headers=csrf_headers(c)).status_code == 204
    left = c.get(f"{API}/cards").json()
    assert len(left) == 1 and left[0]["is_default"] is True  # someone is always the default


def test_a_card_belongs_to_the_person_who_saved_it(taxi):
    app = taxi()
    mine = sign_in(app, 704, "+998901000704")
    theirs = sign_in(app, 705, "+998901000705")
    body = {"brand": "humo", "last4": "7777", "expires_month": 9, "expires_year": 2030}
    card = post(mine, "/cards", body).json()
    assert theirs.get(f"{API}/cards").json() == []
    assert theirs.delete(f"{API}/cards/{card['id']}", headers=csrf_headers(theirs)).status_code == 404
    assert post(theirs, f"/cards/{card['id']}/default").status_code == 404
    assert len(mine.get(f"{API}/cards").json()) == 1


def test_a_driver_can_save_who_they_are_before_naming_a_car(taxi):
    """The sign-up is three screens, so the first one must be saveable on its own.

    Nothing is reviewable without a car; that rule lives in the submit step, which is where it
    belongs. What must not happen is the first screen refusing to save because the driver has
    not reached the third one yet.
    """
    app = taxi()
    d = sign_in(app, 601, "+998901112244")
    first = post(d, "/driver/profile", {"full_name": "Vali Aliyev"})
    assert first.status_code == 200, first.text
    assert first.json()["vehicle"] is None
    assert first.json()["status"] == "draft"

    # And submitting is still refused while there is no car.
    assert post(d, "/driver/submit", {}).status_code in (409, 422)

    body = {
        "full_name": "Vali Aliyev",
        "vehicle": {"make_model": "Chevrolet Cobalt", "color": "oq", "plate": "75 A 601 BC", "seats": 4},
    }
    second = post(d, "/driver/profile", body)
    assert second.status_code == 200, second.text
    assert second.json()["vehicle"]["plate"] == "75A601BC"


# --- the pilot document's seat and departure rules ---------------------------------------------------
def test_a_pair_of_seats_is_taken_whole_or_not_at_all(taxi):
    """"If either seat is taken, reject the entire pair and reload the seat map.\""""
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    first = sign_in(app, 40, "+998901000040")
    second = sign_in(app, 41, "+998901000041")
    post(first, f"/trips/{trip['id']}/bookings", {"seats": 1, "labels": ["B1"]})
    clash = post(second, f"/trips/{trip['id']}/bookings", {"seats": 2, "labels": ["B1", "B2"]})
    assert clash.status_code == 409
    # B2 was never quietly handed over on its own: the whole request was refused.
    seats = {s["label"]: s["taken"] for s in TestClient(app).get(f"{API}/trips/{trip['id']}/seats").json()}
    assert seats == {"A1": False, "B1": True, "B2": False}
    rest = post(second, f"/trips/{trip['id']}/bookings", {"seats": 2, "labels": ["A1", "B2"]})
    assert rest.status_code == 201


def test_the_seat_map_and_the_free_seat_count_never_disagree(taxi, clock):
    """Two records of the same fact, so a test has to hold them together."""
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()

    def agree() -> int:
        free_by_map = sum(
            0 if s["taken"] else 1
            for s in TestClient(app).get(f"{API}/trips/{trip['id']}/seats").json()
        )
        counted = TestClient(app).get(f"{API}/trips/{trip['id']}").json()["seats_free"]
        assert free_by_map == counted, f"map says {free_by_map} free, counter says {counted}"
        return counted

    assert agree() == 3
    passenger = sign_in(app, 42, "+998901000042")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 2}).json()
    assert agree() == 1
    post(passenger, f"/bookings/{b['id']}/confirm")
    assert agree() == 1
    post(passenger, f"/bookings/{b['id']}/cancel")
    assert agree() == 3
    held = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    assert agree() == 2
    clock.at = NOW + timedelta(minutes=6)  # the hold runs out
    assert passenger.get(f"{API}/bookings/{held['id']}").json()["status"] == "expired"
    assert agree() == 3


def test_a_car_that_waits_to_fill_must_say_when_it_leaves_anyway(taxi, clock):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    # "Show a latest departure time before booking."
    no_cutoff = post(driver, "/trips", trip_body(fills_when_full=True))
    assert no_cutoff.status_code == 422
    backwards = post(
        driver,
        "/trips",
        trip_body(fills_when_full=True, latest_at=(TOMORROW_9 - timedelta(hours=1)).isoformat()),
    )
    assert backwards.status_code == 422
    assert post(driver, "/trips", trip_body(latest_at=TOMORROW_9.isoformat())).status_code == 422

    cutoff = TOMORROW_9 + timedelta(hours=2)
    trip = post(driver, "/trips", trip_body(fills_when_full=True, latest_at=cutoff.isoformat())).json()
    assert trip["fills_when_full"] and trip["latest_at"]

    passenger = sign_in(app, 43, "+998901000043")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    post(passenger, f"/bookings/{b['id']}/confirm")

    # Past the cutoff the seats stop selling and the driver is asked to decide.
    clock.at = cutoff + timedelta(minutes=1)
    late = sign_in(app, 44, "+998901000044")
    assert post(late, f"/trips/{trip['id']}/bookings", {"seats": 1}).status_code == 409
    assert TestClient(app).get(f"{API}/trips/{trip['id']}").json()["status"] == "full"
    assert app.state.taxi_sender.heard(501, "Oxirgi joʻnash vaqti oʻtdi")

    # An hour of silence later, nobody is left waiting for a car that is not coming.
    clock.at = cutoff + timedelta(hours=1, minutes=1)
    assert TestClient(app).get(f"{API}/trips/{trip['id']}").json()["status"] == "cancelled"
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "cancelled_by_driver"


def test_a_finished_ride_whose_cash_never_arrived_is_raised_for_the_operator(taxi, clock):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    passenger = sign_in(app, 45, "+998901000045")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    code = post(passenger, f"/bookings/{b['id']}/confirm").json()["boarding_code"]
    clock.at = TOMORROW_9 - timedelta(minutes=10)
    post(driver, f"/bookings/{b['id']}/check-in", {"code": code})
    post(driver, f"/trips/{trip['id']}/start")
    post(driver, f"/trips/{trip['id']}/complete")

    # The ride happened and the booking says so; the money is a separate record and it is short.
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "completed"
    open_issues = admin.get(f"{API}/admin/complaints").json()
    unpaid = [c for c in open_issues if c["kind"] == "payment"]
    assert len(unpaid) == 1 and "50000" in unpaid[0]["text"].replace(" ", "")


def test_nobody_is_left_behind_without_the_driver_saying_so(taxi, clock):
    """"Block departure until all bookings are accounted for." A no-show counts as accounted."""
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    trip = post(driver, "/trips", trip_body()).json()
    here = sign_in(app, 46, "+998901000046")
    missing = sign_in(app, 47, "+998901000047")
    a = post(here, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    bb = post(missing, f"/trips/{trip['id']}/bookings", {"seats": 1}).json()
    a = post(here, f"/bookings/{a['id']}/confirm").json()
    post(missing, f"/bookings/{bb['id']}/confirm")

    clock.at = TOMORROW_9 - timedelta(minutes=15)
    post(driver, f"/trips/{trip['id']}/board")
    post(driver, f"/bookings/{a['id']}/check-in", {"code": a["boarding_code"]})
    assert post(driver, f"/trips/{trip['id']}/start").status_code == 409  # one still unaccounted for

    clock.at = TOMORROW_9 + timedelta(minutes=5)
    assert post(driver, f"/bookings/{bb['id']}/no-show").json()["status"] == "no_show"
    assert post(driver, f"/trips/{trip['id']}/start").json()["status"] == "in_progress"
