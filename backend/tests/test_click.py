"""Click (my.click.uz): the callbacks, and the attacks they have to refuse.

None of this has spoken to Click, and it cannot until there is a merchant contract. What it does
cover is everything that does not need one: the signature arithmetic, each refusal and its code,
and the fact that a booking is paid only by a complete callback that survives every check.

The forgeries matter more than the happy path. Anyone on the internet can post to these two
endpoints -- they have no session and cannot have one -- so the signature is the whole of the
authentication, and the tests below are mostly somebody trying to get around it.
"""

from __future__ import annotations

import hashlib

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import select

from app.core.config import Settings
from app.db import taxi_models as t
from tests.conftest import ADMIN_PHONE, API, NOW
from tests.test_taxi import DENOV, approved_driver, post, sign_in, trip_body

SERVICE_ID = "12345"
MERCHANT_ID = "54321"
MERCHANT_USER_ID = "67890"
SECRET_KEY = "click-secret-for-tests-only"

CLICK = {
    "taxi_payment_methods": ["click"],
    "click_service_id": SERVICE_ID,
    "click_merchant_id": MERCHANT_ID,
    "click_merchant_user_id": MERCHANT_USER_ID,
    "click_secret_key": SecretStr(SECRET_KEY),
}


def signed(action: str, *, amount: str, merchant_trans_id: str, prepare_id: str = "", **extra) -> dict:
    """A callback exactly as Click would send it, signed with the test key."""
    click_trans_id, sign_time = "900001", "2026-12-23 12:00:00"
    parts = [click_trans_id, SERVICE_ID, SECRET_KEY, merchant_trans_id]
    if action == "1":
        parts.append(prepare_id)
    parts += [amount, action, sign_time]
    body = {
        "click_trans_id": click_trans_id,
        "service_id": SERVICE_ID,
        "merchant_trans_id": merchant_trans_id,
        "amount": amount,
        "action": action,
        "sign_time": sign_time,
        "sign_string": hashlib.md5("".join(parts).encode()).hexdigest(),  # noqa: S324 -- Click's choice
    }
    if action == "1":
        body["merchant_prepare_id"] = prepare_id
    return body | extra


@pytest.fixture
def ready(taxi):
    """An app with Click configured, and a booking of 47 250 soʻm waiting to be paid."""
    app = taxi(**CLICK)
    admin = sign_in(app, 1, ADMIN_PHONE)
    driver = approved_driver(app, admin)
    assert post(
        admin,
        "/admin/fare-rules",
        {
            "origin": "region:Surxondaryo viloyati",
            "destination": DENOV,
            "seat_min": 30_000,
            "seat_max": 60_000,
            "car_min": 100_000,
            "car_max": 300_000,
            "commission_percent": 5,
        },
    ).status_code == 200
    trip = post(driver, "/trips", trip_body(destination_id=DENOV, seat_price=45_000)).json()
    passenger = sign_in(app, 77, "+998901000077")
    b = post(passenger, f"/trips/{trip['id']}/bookings", {"seats": 1, "payment_method": "click"}).json()
    assert (b["price"], b["commission"]) == (45_000, 2_250)
    assert post(passenger, f"/bookings/{b['id']}/confirm").json()["status"] == "awaiting_payment"
    start = post(passenger, f"/bookings/{b['id']}/payments").json()
    assert start["amount"] == 47_250
    return app, passenger, b, str(start["payment_id"])


def call(app, which: str, body: dict) -> dict:
    r = TestClient(app).post(f"{API}/payments/click/{which}", data=body)
    assert r.status_code == 200, r.text  # Click reads the body, never the status code
    return r.json()


def prepared(app, payment_id: str, amount: str = "47250") -> str:
    """Run a good prepare and hand back the merchant_prepare_id it gave us."""
    out = call(app, "prepare", signed("0", amount=amount, merchant_trans_id=payment_id))
    assert out["error"] == 0, out
    return str(out["merchant_prepare_id"])


# --- the link the passenger follows ---------------------------------------------------------


def test_the_checkout_link_carries_the_payment_and_no_personal_detail(ready):
    _, passenger, b, payment_id = ready
    url = post(passenger, f"/bookings/{b['id']}/payments").json()["checkout_url"]
    assert url.startswith("https://my.click.uz/services/pay?")
    assert f"service_id={SERVICE_ID}" in url and f"merchant_id={MERCHANT_ID}" in url
    assert "transaction_param=" in url
    # What identifies the payment is a UUID of ours. No phone number, no name, no booking code.
    for leak in ("+998", "901000077", "Sariosiyo"):
        assert leak not in url


# --- the happy path -------------------------------------------------------------------------


def test_a_signed_prepare_and_complete_pays_the_booking(ready):
    app, passenger, b, payment_id = ready
    first = call(app, "prepare", signed("0", amount="47250.00", merchant_trans_id=payment_id))
    assert first["error"] == 0 and first["merchant_trans_id"] == payment_id
    prepare_id = str(first["merchant_prepare_id"])

    # Still unpaid: a prepare is permission to charge, not a payment.
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "awaiting_payment"

    done = call(
        app,
        "complete",
        signed("1", amount="47250.00", merchant_trans_id=payment_id, prepare_id=prepare_id),
    )
    assert done["error"] == 0
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "confirmed"


def test_a_repeated_complete_changes_nothing(ready):
    """Click retries until it is answered, so the same message arrives more than once."""
    app, passenger, b, payment_id = ready
    prepare_id = prepared(app, payment_id)
    body = signed("1", amount="47250", merchant_trans_id=payment_id, prepare_id=prepare_id)
    assert call(app, "complete", body)["error"] == 0
    again = call(app, "complete", body)
    assert again["error"] == -4  # already paid, so stop retrying
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "confirmed"


def test_click_may_write_the_amount_with_or_without_decimals(ready):
    app, _, _, payment_id = ready
    for written in ("47250", "47250.0", "47250.00"):
        assert call(app, "prepare", signed("0", amount=written, merchant_trans_id=payment_id))["error"] == 0


# --- the forgeries --------------------------------------------------------------------------


def test_an_unsigned_or_wrongly_signed_callback_is_refused(ready):
    app, passenger, b, payment_id = ready
    forged = signed("0", amount="47250", merchant_trans_id=payment_id) | {"sign_string": "0" * 32}
    assert call(app, "prepare", forged)["error"] == -1
    assert call(app, "prepare", {"merchant_trans_id": payment_id})["error"] == -8
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "awaiting_payment"


def test_a_prepare_signature_cannot_be_replayed_as_a_complete(ready):
    """The attack that decides how check_sign reads ``action``.

    The two signatures differ only in the action digit and the prepare id. If the action were
    taken from the request body rather than from the endpoint that was called, this request --
    a genuine prepare signature, posted to complete -- would pay for the booking.
    """
    app, passenger, b, payment_id = ready
    prepare_body = signed("0", amount="47250", merchant_trans_id=payment_id)
    prepare_id = str(call(app, "prepare", prepare_body)["merchant_prepare_id"])
    replay = prepare_body | {"action": "1", "merchant_prepare_id": prepare_id}
    assert call(app, "complete", replay)["error"] == -1
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "awaiting_payment"


def test_a_smaller_amount_is_refused(ready):
    """A correctly signed callback that pays 1 soʻm for a 47 250 soʻm seat."""
    app, passenger, b, payment_id = ready
    assert call(app, "prepare", signed("0", amount="1", merchant_trans_id=payment_id))["error"] == -2
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "awaiting_payment"


def test_a_payment_nobody_has_is_refused(ready):
    app, _, _, _ = ready
    for unknown in ("00000000-0000-0000-0000-000000000000", "not-a-uuid"):
        out = call(app, "prepare", signed("0", amount="47250", merchant_trans_id=unknown))
        assert out["error"] in (-5, -8)


def test_a_complete_must_name_this_payment_s_own_prepare(ready):
    """A prepare id belonging to somebody else's payment, or to nothing at all."""
    app, passenger, b, payment_id = ready
    call(app, "prepare", signed("0", amount="47250", merchant_trans_id=payment_id))
    for borrowed in ("999999", "0"):
        out = call(
            app,
            "complete",
            signed("1", amount="47250", merchant_trans_id=payment_id, prepare_id=borrowed),
        )
        assert out["error"] == -6
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "awaiting_payment"


def test_a_cancelled_payment_leaves_the_booking_unpaid(ready):
    app, passenger, b, payment_id = ready
    prepare_id = prepared(app, payment_id)
    out = call(
        app,
        "complete",
        signed("1", amount="47250", merchant_trans_id=payment_id, prepare_id=prepare_id, error="-5017"),
    )
    assert out["error"] == -9
    assert passenger.get(f"{API}/bookings/{b['id']}").json()["status"] == "awaiting_payment"


def test_a_forged_callback_is_kept_as_evidence(ready):
    """Refusing is not enough: somebody trying the secret key should leave a trail.

    These rows are what an operator or Click would be shown in a dispute, so a refusal is
    committed, not rolled back, and it is marked unverified to tell it from a genuine message.
    """
    app, _, _, payment_id = ready
    forged = signed("0", amount="47250", merchant_trans_id=payment_id) | {"sign_string": "0" * 32}
    call(app, "prepare", forged)
    with app.state.session_factory() as db:
        events = db.scalars(select(t.PaymentEvent).where(t.PaymentEvent.method == "click")).all()
    assert [e.verified for e in events] == [False]
    # The signature it sent is kept; the key it was trying to guess is not ours to leak.
    assert events[0].payload["sign_string"] == "0" * 32
    assert SECRET_KEY not in str(events[0].payload)


# --- switched off until there are credentials -----------------------------------------------


def test_without_credentials_click_is_not_offered_and_answers_nothing(taxi):
    """Listed but not configured: no checkout link to give, and the callbacks admit nothing."""
    app = taxi(taxi_payment_methods=["click"])
    assert app.state.taxi_gateways == {}
    assert call(app, "prepare", signed("0", amount="47250", merchant_trans_id="x"))["error"] == -3
    done = signed("1", amount="47250", merchant_trans_id="x", prepare_id="1")
    assert call(app, "complete", done)["error"] == -3


def test_production_refuses_to_start_offering_click_with_no_credentials():
    with pytest.raises(ValueError, match="YOLCI_CLICK_SERVICE_ID"):
        Settings(
            environment="production",
            secret_key="x" * 40,
            database_url="postgresql+psycopg://real:real@db/yolci",
            taxi_payment_methods=["click"],
            sms_provider="eskiz",
            eskiz_email="a@b.uz",
            eskiz_password="pw",
            now=NOW,
        )
