# Click (my.click.uz)

Written against Click's protocol. **It has never spoken to Click.** It cannot until somebody signs
a merchant contract, because the four credentials it needs do not exist before then.

This page is the §34.20 record for that integration: what is built, what is still needed, and what
nobody should claim about it yet.

## What is built

| Piece | Where |
|---|---|
| Signature, error codes, the two callbacks | `backend/app/taxi/click.py` |
| The checkout link | `ClickGateway` in `backend/app/taxi/payments.py` |
| `POST /api/v1/taxi/payments/click/prepare` and `.../complete` | `backend/app/taxi/routes.py` |
| Credentials | `click_*` in `backend/app/core/config.py` |
| Tests | `backend/tests/test_click.py` |

The flow: a passenger confirms a booking, which becomes `awaiting_payment`; `POST
/bookings/{id}/payments` creates a `Payment` and returns a Click checkout URL; Click takes the card
details **on its own pages** and then calls us twice, prepare and complete. Only a complete callback
that passes every check marks the payment paid, and that is what moves the booking to `confirmed`.

A passenger landing on `YOLCI_CLICK_RETURN_URL` proves nothing — it is their own browser and anybody
can type that address. The page there reads the booking from the API.

## What is still needed

All four come from the Click merchant cabinet (<https://merchant.click.uz>), which needs a
registered legal entity and a signed contract:

- `YOLCI_CLICK_SERVICE_ID` — cabinet → My services
- `YOLCI_CLICK_MERCHANT_ID` — cabinet → Profile
- `YOLCI_CLICK_MERCHANT_USER_ID` — cabinet → Profile
- `YOLCI_CLICK_SECRET_KEY` — cabinet → the service's settings

They go in `backend/.env`, which is git-ignored. Not in the repository, not in a log line, not in a
screenshot. Anybody holding the secret key can forge a "paid" callback; if it is ever seen by
somebody who should not see it, replace it in the cabinet the same day.

Two more things must be done in the cabinet, and only work over **HTTPS on a real domain** (§29):

- Prepare URL → `https://<domain>/api/v1/taxi/payments/click/prepare`
- Complete URL → `https://<domain>/api/v1/taxi/payments/click/complete`

Then add `"click"` to `YOLCI_TAXI_PAYMENT_METHODS`. Until every credential is present Click stays
switched off with a line in the log, and a production start with `"click"` listed and credentials
missing is refused outright rather than quietly serving a method that cannot work.

## What is not built

- **Refunds.** `ClickGateway.refund()` raises. Click refunds go through the merchant API with its
  own credentials and signing, which is separate work. Refund from the cabinet and record it there.
- **Payme and Uzum.** Same position: each needs its own contract. `METHOD_NAMES` lists them so the
  app can name them; neither has a gateway.

## What must not be said

Until a real payment has gone through, Click is written, not working. No screen, document or
presentation may show a Click payment succeeding, and the sandbox (`test`) must never be described
as Click: §34.8 and §15 both forbid simulating a successful payment, and the pilot's passengers pay
the driver in cash at the car.

## On the tests

`backend/tests/test_click.py` covers what can be covered without Click: the signature arithmetic,
each refusal and its code, and that a booking is paid only by a complete callback that survives
every check. Most of it is forgery — the endpoints are public by necessity, so the signature is the
whole of the authentication:

- a wrong or absent signature changes nothing (−1, −8)
- a genuine **prepare** signature replayed as a **complete** is refused, because `check_sign` takes
  the action from the endpoint that was called and never from the request body
- a correctly signed callback paying 1 soʻm for a 47 250 soʻm seat is refused (−2)
- a complete must name a prepare we wrote, for that same payment (−6)
- a repeated complete says "already paid" and does not confirm twice (−4)

What they cannot cover is Click itself: whether the cabinet is configured right, whether Click's
sign string in production matches the documentation, and whether the money arrives. The first real
payment is still the first real payment, and should be a small one that somebody watches.

## Credit

The protocol here follows
[shamsiyevshamsiddin19/payment-integrations](https://github.com/shamsiyevshamsiddin19/payment-integrations)
(MIT, © 2026 shamsiyev shamsiddin), which documents Click's requirements more plainly than Click
does — in particular that the action must be taken from the endpoint rather than the request, and
that the amount must be signed exactly as Click wrote it. The handlers are Yölçi's own: they speak
to the `Payment` rows and the booking state machine this codebase already has, rather than the
sample orders table that repo ships for projects starting from nothing.
