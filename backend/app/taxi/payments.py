"""Payment gateways for the taxi pilot.

Each online method is one gateway. Only the ``test`` sandbox exists so far: Click, Uzum Pay and
the card wallets (Google Pay, Apple Pay through an acquirer) need a merchant contract, whose API
keys and documentation come with it (docs/taxi-pilot-spec.md, sections 1 and 9). A method listed in
``YOLCI_TAXI_PAYMENT_METHODS`` without a gateway is switched off with an error in the log.
"""

from __future__ import annotations

import logging
import secrets
from dataclasses import dataclass
from typing import Protocol
from urllib.parse import urlencode

from app.core.config import Settings

log = logging.getLogger("yolci.taxi.payments")

METHOD_NAMES = {
    "test": "Test payment (sandbox)",
    "click": "Click",
    "uzum": "Uzum Pay",
    "wallet": "Google Pay / Apple Pay",
}


@dataclass(frozen=True, slots=True)
class Checkout:
    external_id: str
    url: str  # where the passenger completes the payment


class PaymentGateway(Protocol):
    method: str

    def create(self, payment_id: str, amount: int, description: str) -> Checkout: ...

    def refund(self, external_id: str, amount: int) -> None: ...


class TestGateway:
    """Sandbox: no money moves. The page /taxi/pay/test/<payment> confirms or fails the payment
    through ``POST /api/v1/taxi/payments/test/{id}/complete``, which exists outside production only."""

    method = "test"

    def create(self, payment_id: str, amount: int, description: str) -> Checkout:
        return Checkout(external_id=f"test-{secrets.token_hex(8)}", url=f"/taxi/pay/test/{payment_id}")

    def refund(self, external_id: str, amount: int) -> None:
        return None


class ClickGateway:
    """Click (my.click.uz).

    All this does is build the link. Click takes the passenger's card details on its own pages,
    so no card number ever reaches Yölçi, and the payment is settled by the callbacks in
    app/taxi/click.py -- never by the passenger coming back to us.

    ``transaction_param`` carries our Payment id, which is what Click returns as
    merchant_trans_id in both callbacks. It is a UUID, so it is unique, which Click requires,
    and it reveals nothing: it is not a booking reference, a phone number or a name.
    """

    method = "click"

    def __init__(self, settings: Settings) -> None:
        self._s = settings

    def create(self, payment_id: str, amount: int, description: str) -> Checkout:
        s = self._s
        params = {
            "service_id": s.click_service_id,
            "merchant_id": s.click_merchant_id,
            "merchant_user_id": s.click_merchant_user_id,
            "amount": str(amount),
            "transaction_param": payment_id,
        }
        if s.click_return_url:
            params["return_url"] = s.click_return_url
        # No external id yet: Click issues click_trans_id when the passenger pays, and it reaches
        # us in the callback. Our own payment id is the handle until then.
        return Checkout(external_id=f"click-{payment_id}", url=f"{s.click_pay_base_url}?{urlencode(params)}")

    def refund(self, external_id: str, amount: int) -> None:
        # Click refunds go through the merchant API with its own credentials and signing, which
        # is a separate piece of work. Raising is the honest answer: a silent no-op would leave
        # an operator believing a passenger had been paid back.
        raise NotImplementedError(
            "Click refunds are not wired up. Refund from the Click merchant cabinet and record it there."
        )


def gateways(settings: Settings) -> dict[str, PaymentGateway]:
    out: dict[str, PaymentGateway] = {}
    for method in settings.taxi_payment_methods:
        if method == "test":
            if settings.is_production:
                continue  # also refused by Settings; never in production
            out[method] = TestGateway()
            continue
        if method == "click":
            if not settings.click_ready:
                log.error("Click is listed but its credentials are missing; it stays switched off")
                continue
            out[method] = ClickGateway(settings)
            continue
        log.error("payment method %s is not available yet (needs a merchant contract)", method)
    return out
