"""Click (my.click.uz): the two callbacks Click makes, and the link the passenger follows.

Click's flow has three parts. We build a payment link and send the passenger to it. Click then
calls us twice, server to server:

    prepare   "a passenger is about to pay for merchant_trans_id" -- we say yes or no, and hand
              back a merchant_prepare_id of our own.
    complete  "the money moved" (or "they cancelled") -- we check it is the same transaction and
              the same amount, and only then is the booking paid.

Nothing the passenger's browser does can mark a payment paid. The return_url they land on
afterwards proves nothing -- it is their own browser and anybody can type that address. Only a
complete callback carrying a valid signature does, which is the whole reason the signature is
checked the way it is below.

The protocol here -- the sign string, the error codes, the order of the checks -- follows
shamsiyevshamsiddin19/payment-integrations (MIT), which documents Click's requirements more
plainly than Click does. The handlers are Yölçi's own: they speak to the Payment rows and the
booking state machine this codebase already has, rather than a parallel orders table.

NOTHING HERE HAS TALKED TO CLICK. The four credentials come from the Click merchant cabinet and
exist only after a merchant contract, which needs a registered legal entity (see
docs/payments-click.md). What is tested is the part that can be: the signature arithmetic, the
checks, and what each refusal returns. The first real payment is still the first real payment.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import uuid
from collections.abc import Mapping
from decimal import Decimal, InvalidOperation
from typing import TYPE_CHECKING, Any
from urllib.parse import parse_qsl

from fastapi import Request
from sqlalchemy import select

from app.core.config import Settings
from app.db import taxi_models as t

if TYPE_CHECKING:  # pragma: no cover
    from app.taxi.service import TaxiService

log = logging.getLogger("yolci.taxi.click")

ACTION_PREPARE = "0"
ACTION_COMPLETE = "1"

# Click's own codes. Click reads these and decides whether to carry on, so they are not ours to
# rename or extend.
SUCCESS = 0
SIGN_CHECK_FAILED = -1
INCORRECT_AMOUNT = -2
ACTION_NOT_FOUND = -3
ALREADY_PAID = -4
USER_NOT_FOUND = -5
TRANSACTION_NOT_FOUND = -6
BAD_REQUEST = -8
TRANSACTION_CANCELLED = -9

NOTES = {
    SUCCESS: "Success",
    SIGN_CHECK_FAILED: "SIGN CHECK FAILED!",
    INCORRECT_AMOUNT: "Incorrect parameter amount",
    ACTION_NOT_FOUND: "Action not found",
    ALREADY_PAID: "Already paid",
    USER_NOT_FOUND: "User does not exist",
    TRANSACTION_NOT_FOUND: "Transaction does not exist",
    BAD_REQUEST: "Error in request from click",
    TRANSACTION_CANCELLED: "Transaction cancelled",
}

PREPARE_FIELDS = ("click_trans_id", "service_id", "merchant_trans_id", "amount", "sign_time", "sign_string")
COMPLETE_FIELDS = (*PREPARE_FIELDS, "merchant_prepare_id")

# Click may send 5000, 5000.0 or 5000.00 for the same money.
AMOUNT_TOLERANCE = Decimal("0.01")


# --- the signature --------------------------------------------------------------------------


def sign_string(
    *,
    click_trans_id: str,
    service_id: str,
    secret_key: str,
    merchant_trans_id: str,
    amount: str,
    action: str,
    sign_time: str,
    merchant_prepare_id: str = "",
) -> str:
    """The raw string Click signs. Complete adds merchant_prepare_id; prepare has no such field."""
    parts = [str(click_trans_id), str(service_id), str(secret_key), str(merchant_trans_id)]
    if str(action) == ACTION_COMPLETE:
        parts.append(str(merchant_prepare_id))
    parts += [str(amount), str(action), str(sign_time)]
    return "".join(parts)


def make_sign(**kw: str) -> str:
    """md5, lowercase hex. md5 is Click's choice, not ours; the protocol gives no alternative."""
    return hashlib.md5(sign_string(**kw).encode("utf-8")).hexdigest()  # noqa: S324


def signs_equal(received: str, expected: str) -> bool:
    """Compared in constant time: plain == leaks the answer one character at a time."""
    received = str(received or "").strip().lower()
    expected = str(expected or "").strip().lower()
    return bool(received) and bool(expected) and hmac.compare_digest(received, expected)


def check_sign(data: Mapping[str, Any], action: str, s: Settings) -> bool:
    """Verify a callback's signature.

    ``action`` is the endpoint that was called, never a field read out of the request. If it came
    from the request, a signature obtained for prepare could be replayed as a complete, and the
    booking would be paid for by nobody.

    ``amount`` goes into the signature exactly as Click wrote it. Reading "5000.00" into a float
    and back gives "5000.0", the digest changes, and every real payment is refused.
    """
    service_id = str(data.get("service_id", ""))
    if not service_id or not signs_equal(service_id, s.click_service_id):
        return False
    expected = make_sign(
        click_trans_id=str(data.get("click_trans_id", "")),
        service_id=service_id,
        secret_key=s.click_secret_key.get_secret_value(),
        merchant_trans_id=str(data.get("merchant_trans_id", "")),
        amount=str(data.get("amount", "")),
        action=action,
        sign_time=str(data.get("sign_time", "")),
        merchant_prepare_id=str(data.get("merchant_prepare_id", "")),
    )
    return signs_equal(str(data.get("sign_string", "")), expected)


async def fields_of(request: Request) -> dict[str, Any]:
    """Read a callback's fields. Click posts a form; some setups send JSON. Accept either.

    The urlencoded body is parsed here rather than through ``request.form()``, which in this
    Starlette would pull in python-multipart for what is a handful of key=value pairs. This
    codebase already declines that dependency -- the driver's document upload takes a raw body
    and a query parameter for the same reason -- so there is no call to add it for Click.

    Nothing here is trusted. Whatever comes out is unverified input until check_sign has passed,
    and a body that cannot be read at all becomes an empty request, answered with -8.
    """
    kind = (request.headers.get("content-type") or "").split(";")[0].strip().lower()
    body = await request.body()
    if kind == "application/x-www-form-urlencoded":
        try:
            return dict(parse_qsl(body.decode("utf-8"), keep_blank_values=True))
        except UnicodeDecodeError:
            log.debug("Click callback body was not valid UTF-8")
            return {}
    try:
        parsed = json.loads(body)
    except (ValueError, TypeError):
        log.debug("Click callback body was neither a form nor JSON")
        return {}
    return {str(k): v for k, v in parsed.items()} if isinstance(parsed, dict) else {}


# --- the two callbacks ----------------------------------------------------------------------


def _reply(code: int, **extra: Any) -> dict[str, Any]:
    return {"error": code, "error_note": NOTES.get(code, "Unknown error"), **extra}


def _amount_matches(received: Any, expected: int) -> bool:
    try:
        got = Decimal(str(received).strip())
    except (InvalidOperation, AttributeError, TypeError):
        return False
    return abs(got - Decimal(expected)) < AMOUNT_TOLERANCE


def _record(svc: TaxiService, payment_id: uuid.UUID | None, data: Mapping[str, Any], ok: bool) -> int:
    """Keep every callback, valid or not, and return the row's id.

    Two jobs in one. It is the evidence for a dispute -- what Click sent and when -- and its
    autonumbered id is what goes back as merchant_prepare_id, so Click's complete can be tied to
    the prepare that allowed it without inventing a counter of our own.

    The secret key is never in this payload: Click does not send it, and the signature it does
    send is a digest, not the key.
    """
    event = t.PaymentEvent(
        payment_id=payment_id,
        method="click",
        verified=ok,
        payload=dict(data),
        received_at=svc.now,
    )
    svc.db.add(event)
    svc.db.flush()
    return int(event.id)


def _find(svc: TaxiService, data: Mapping[str, Any]) -> t.Payment | None:
    """The payment Click names. merchant_trans_id is our Payment id, sent as transaction_param."""
    raw = str(data.get("merchant_trans_id", "")).strip()
    try:
        payment_id = uuid.UUID(raw)
    except (ValueError, AttributeError):
        return None
    return svc.db.scalar(select(t.Payment).where(t.Payment.id == payment_id, t.Payment.method == "click"))


def prepare(svc: TaxiService, data: Mapping[str, Any]) -> dict[str, Any]:
    """Click asks whether this payment may go ahead."""
    s = svc.s
    if not s.click_ready:
        log.warning("Click callback arrived with no credentials configured")
        return _reply(ACTION_NOT_FOUND)
    if any(not str(data.get(f, "")).strip() for f in PREPARE_FIELDS):
        return _reply(BAD_REQUEST)
    if not check_sign(data, ACTION_PREPARE, s):
        _record(svc, None, data, ok=False)
        log.warning("Click prepare failed its signature check")
        return _reply(SIGN_CHECK_FAILED)

    payment = _find(svc, data)
    if payment is None:
        _record(svc, None, data, ok=False)
        return _reply(USER_NOT_FOUND)
    if payment.status == "paid":
        _record(svc, payment.id, data, ok=True)
        return _reply(ALREADY_PAID)
    if payment.status not in ("created", "pending"):
        _record(svc, payment.id, data, ok=True)
        return _reply(TRANSACTION_CANCELLED)
    if not _amount_matches(data.get("amount"), payment.amount):
        _record(svc, payment.id, data, ok=False)
        log.warning("Click prepare named the wrong amount for payment %s", payment.id)
        return _reply(INCORRECT_AMOUNT)

    prepare_id = _record(svc, payment.id, data, ok=True)
    return _reply(
        SUCCESS,
        click_trans_id=data.get("click_trans_id"),
        merchant_trans_id=str(payment.id),
        merchant_prepare_id=prepare_id,
    )


def complete(svc: TaxiService, data: Mapping[str, Any]) -> dict[str, Any]:
    """Click says the money moved, or that the passenger walked away."""
    s = svc.s
    if not s.click_ready:
        log.warning("Click callback arrived with no credentials configured")
        return _reply(ACTION_NOT_FOUND)
    if any(not str(data.get(f, "")).strip() for f in COMPLETE_FIELDS):
        return _reply(BAD_REQUEST)
    if not check_sign(data, ACTION_COMPLETE, s):
        _record(svc, None, data, ok=False)
        log.warning("Click complete failed its signature check")
        return _reply(SIGN_CHECK_FAILED)

    payment = _find(svc, data)
    if payment is None:
        _record(svc, None, data, ok=False)
        return _reply(USER_NOT_FOUND)

    # The prepare this complete claims to follow must be one we wrote, for this same payment.
    # Without it a valid signature for payment A could be paired with a prepare id from payment B.
    try:
        prepare_id = int(str(data.get("merchant_prepare_id")).strip())
    except (TypeError, ValueError):
        return _reply(TRANSACTION_NOT_FOUND)
    prepared = svc.db.get(t.PaymentEvent, prepare_id)
    if prepared is None or prepared.payment_id != payment.id or not prepared.verified:
        _record(svc, payment.id, data, ok=False)
        log.warning("Click complete gave a prepare id that is not this payment's")
        return _reply(TRANSACTION_NOT_FOUND)

    if not _amount_matches(data.get("amount"), payment.amount):
        _record(svc, payment.id, data, ok=False)
        log.warning("Click complete named the wrong amount for payment %s", payment.id)
        return _reply(INCORRECT_AMOUNT)

    # Click repeats a callback until it gets an answer, so the same message can arrive more than
    # once. payment_result ignores a repeat; saying "already paid" to Click stops the retries.
    if payment.status == "paid":
        _record(svc, payment.id, data, ok=True)
        return _reply(ALREADY_PAID)

    # A negative "error" is Click telling us the payment did not happen.
    try:
        reported = int(str(data.get("error", "0")).strip() or 0)
    except ValueError:
        reported = 0
    paid = reported >= 0

    svc.payment_result(payment, paid, dict(data))
    if not paid:
        log.info("Click reported payment %s as not completed (%s)", payment.id, reported)
        return _reply(TRANSACTION_CANCELLED)
    return _reply(
        SUCCESS,
        click_trans_id=data.get("click_trans_id"),
        merchant_trans_id=str(payment.id),
        merchant_confirm_id=prepare_id,
    )
