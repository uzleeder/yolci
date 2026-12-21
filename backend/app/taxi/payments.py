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


_IMPLEMENTED = {"test": TestGateway}


def gateways(settings: Settings) -> dict[str, PaymentGateway]:
    out: dict[str, PaymentGateway] = {}
    for method in settings.taxi_payment_methods:
        if method == "test" and settings.is_production:
            continue  # also refused by Settings; never in production
        make = _IMPLEMENTED.get(method)
        if make is None:
            log.error("payment method %s is not available yet (needs a merchant contract)", method)
            continue
        out[method] = make()
    return out
