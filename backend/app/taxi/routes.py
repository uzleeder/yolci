"""/api/v1/taxi: the taxi pilot's passenger, driver and Telegram endpoints (admin: admin_routes)."""

from __future__ import annotations

import secrets
import uuid
from dataclasses import dataclass
from datetime import date, time
from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.api.account_routes import AuthResponse, _set_session_cookies, _user_out
from app.api.deps import Principal, get_db, require_csrf, require_principal
from app.core.errors import AppError, NotFound, ValidationFailed
from app.db import taxi_models as t
from app.services.images import InvalidImage, inspect_image
from app.taxi import click, sms
from app.taxi import schemas as s
from app.taxi import telegram as tg
from app.taxi.geography import PLACES, in_home
from app.taxi.service import REQUIRED_DOCUMENTS, TaxiService
from app.text.uz import uz_out

router = APIRouter(prefix="/api/v1/taxi", tags=["taxi"])
MAX_DOCUMENT_BYTES = 1_500_000


class TaxiDisabled(AppError):
    status_code = 404
    code = "not_found"


@dataclass
class Taxi:
    """The request's taxi service. Call ``done()`` before returning: it commits, then sends the
    Telegram messages in the background (never before the data they announce is saved)."""

    svc: TaxiService
    db: DbSession
    request: Request
    background: BackgroundTasks

    def done(self) -> None:
        self.db.commit()
        if self.svc.outbox.messages:
            state = self.request.app.state
            self.background.add_task(tg.deliver, state.taxi_sender, self.svc.outbox, state.session_factory)


def get_taxi(
    request: Request, background: BackgroundTasks, db: Annotated[DbSession, Depends(get_db)]
) -> Taxi:
    settings = request.app.state.settings
    if not settings.taxi_enabled:
        raise TaxiDisabled("Not Found")
    svc = TaxiService(db, settings, request.app.state.clock.now(), request.app.state.taxi_gateways)
    svc.expire()
    return Taxi(svc, db, request, background)


TaxiDep = Annotated[Taxi, Depends(get_taxi)]
User = Annotated[Principal, Depends(require_principal)]
Writer = Annotated[Principal, Depends(require_csrf)]


# --- configuration and places ------------------------------------------------------------------
@router.get("/config", response_model=s.TaxiConfigOut)
def config(tx: TaxiDep) -> s.TaxiConfigOut:
    st = tx.svc.s
    tx.done()
    return s.TaxiConfigOut(
        enabled=st.taxi_enabled,
        telegram_login=bool(st.telegram_bot_token and st.telegram_bot_username),
        telegram_bot=st.telegram_bot_username if st.telegram_bot_token else None,
        payment_methods=tx.svc.online_methods(),
        home_regions=st.taxi_home_regions,
        home_routes_only=st.taxi_home_routes_only,
        default_origin_id=st.taxi_default_origin_id or None,
        max_days_ahead=st.taxi_max_days_ahead,
        driver_reply_minutes=st.taxi_driver_reply_minutes,
        payment_minutes=st.taxi_payment_minutes,
        required_documents=list(REQUIRED_DOCUMENTS),
        vehicle_categories=["economy", "comfort", "minivan"],
        emergency_numbers=st.taxi_emergency_numbers,
        sms_login=tx.request.app.state.taxi_sms is not None,
        sms_development=st.sms_provider == "console",
        sms_dev_code=None if st.is_production else st.otp_dev_code,
        otp_digits=st.otp_code_digits,
        support_phone=st.taxi_support_phone,
        support_email=st.taxi_support_email,
        features=list(st.taxi_app_features),
        routes_restricted=st.taxi_routes_restricted,
    )


@router.get("/places", response_model=list[s.PlaceOut])
def places(request: Request) -> list[s.PlaceOut]:
    st = request.app.state.settings
    homes = st.taxi_home_regions
    # Offer only what can actually be booked: while the pilot serves Surxondaryo alone, the rest of
    # the country in the picker would be a list of trips no driver can take.
    seen = list(PLACES.values())
    if st.taxi_home_routes_only:
        seen = [p for p in seen if in_home(p, homes)]
    out = [
        s.PlaceOut(
            id=p.id,
            name=p.name,
            region=p.region,
            home=in_home(p, homes),
            aliases=list(p.aliases),
            latitude=p.latitude,
            longitude=p.longitude,
        )
        for p in seen
    ]
    return sorted(out, key=lambda p: (not p.home, p.region, p.name))


@router.get("/pickup-points", response_model=list[s.PickupPointOut])
def pickup_points(tx: TaxiDep, location_id: Annotated[str, Query(max_length=64)]) -> list[s.PickupPointOut]:
    rows = tx.db.scalars(
        select(t.PickupPoint)
        .where(t.PickupPoint.location_id == location_id, t.PickupPoint.is_active.is_(True))
        .order_by(t.PickupPoint.name)
    )
    out = [s.PickupPointOut.of(p) for p in rows]
    tx.done()
    return out


# --- Telegram sign-in -----------------------------------------------------------------------------
class TelegramStartOut(BaseModel):
    code: str = Field(description="Keep it in the page; send it back to /finish. Valid a few minutes.")
    bot_url: str
    expires_at: Any


class TelegramFinishIn(BaseModel):
    code: str = Field(min_length=16, max_length=64)
    mobile: bool = Field(
        default=False,
        description="The mobile app: return the session token for an Authorization: Bearer header "
        "instead of setting cookies.",
    )


class TelegramWidgetIn(BaseModel):
    """What Telegram's login button hands to the page.

    Telegram signs every field it sends, and new ones may be added, so unknown fields are kept:
    leaving one out would make the signature fail to match.
    """

    model_config = ConfigDict(extra="allow")

    id: int
    auth_date: int
    hash: str = Field(min_length=64, max_length=64)
    mobile: bool = Field(default=False, description="Return a Bearer token instead of cookies.")


class MobileAuthOut(AuthResponse):
    token: str = Field(description="Send as 'Authorization: Bearer <token>'. Keep it in secure storage.")


class TelegramWaitingOut(BaseModel):
    status: str = "waiting"


@router.post("/auth/telegram/start", response_model=TelegramStartOut)
def telegram_start(tx: TaxiDep) -> TelegramStartOut:
    code, url, expires = tg.start_login(tx.db, tx.svc.s, tx.svc.now)
    tx.done()
    return TelegramStartOut(code=code, bot_url=url, expires_at=expires)


@router.post(
    "/auth/telegram/finish",
    response_model=MobileAuthOut | AuthResponse | TelegramWaitingOut,
    responses={202: {"model": TelegramWaitingOut}},
)
def telegram_finish(body: TelegramFinishIn, tx: TaxiDep, response: Response):
    """Poll every 2–3 seconds: 202 while waiting for the bot, then the signed-in account (once)."""
    auth = tx.request.app.state.auth
    user = tg.finish_login(tx.db, tx.svc.s, body.code, tx.svc.now)
    if user is None:
        tx.done()
        response.status_code = 202
        return TelegramWaitingOut()
    old = tx.request.cookies.get(tx.svc.s.session_cookie_name)
    if old and (prev := auth.resolve(tx.db, old, tx.svc.now)):
        prev.revoked_at = tx.svc.now
    issued = auth.issue_session(tx.db, user, tx.svc.now)
    tx.done()
    if body.mobile:
        return MobileAuthOut(
            user=_user_out(tx.db, user), session_expires_at=issued.expires_at, token=issued.token
        )
    _set_session_cookies(tx.request, response, issued)
    return AuthResponse(user=_user_out(tx.db, user), session_expires_at=issued.expires_at)


@router.post("/auth/telegram/widget", response_model=MobileAuthOut | AuthResponse)
def telegram_widget(body: TelegramWidgetIn, tx: TaxiDep, response: Response):
    """Sign in with Telegram's own login button, for an account already tied to that Telegram.

    It never creates an account: the button proves who somebody is on Telegram but gives no phone
    number, and a Yölçi account without a verified phone cannot be used (404 ``telegram_not_linked``).
    """
    auth = tx.request.app.state.auth
    data = {k: v for k, v in body.model_dump().items() if k != "mobile"}
    user = tg.widget_login(tx.db, tx.svc.s, data, tx.svc.now)
    old = tx.request.cookies.get(tx.svc.s.session_cookie_name)
    if old and (prev := auth.resolve(tx.db, old, tx.svc.now)):
        prev.revoked_at = tx.svc.now
    issued = auth.issue_session(tx.db, user, tx.svc.now)
    tx.done()
    if body.mobile:
        return MobileAuthOut(
            user=_user_out(tx.db, user), session_expires_at=issued.expires_at, token=issued.token
        )
    _set_session_cookies(tx.request, response, issued)
    return AuthResponse(user=_user_out(tx.db, user), session_expires_at=issued.expires_at)


@router.post("/auth/sms/send", response_model=s.SmsSendOut, status_code=202)
async def sms_send(body: s.SmsSendIn, tx: TaxiDep) -> s.SmsSendOut:
    """Send a one-time sign-in code to the phone (Yölçi app)."""
    provider = tx.request.app.state.taxi_sms
    if provider is None:
        raise sms.SmsUnavailable("Sign-in by SMS is not set up yet.")
    phone = sms.check_phone(body.phone, tx.svc.s)
    code, expires = sms.issue_code(tx.db, tx.svc.s, phone, tx.svc.now)
    text = uz_out(f"Yölçi kirish kodi: {code}. Uni hech kimga aytmang.")
    if not await provider.send(phone, text, code):
        raise sms.SmsUnavailable("The SMS could not be sent. Try again in a minute.")
    await run_in_threadpool(tx.db.commit)
    return s.SmsSendOut(phone=phone, expires_at=expires, resend_after_seconds=tx.svc.s.otp_resend_seconds)


@router.post("/auth/sms/verify", response_model=MobileAuthOut | AuthResponse)
def sms_verify(body: s.SmsVerifyIn, tx: TaxiDep, response: Response):
    """Check the code; the account is created on the first sign-in."""
    if tx.request.app.state.taxi_sms is None:
        raise sms.SmsUnavailable("Sign-in by SMS is not set up yet.")
    phone = sms.check_phone(body.phone, tx.svc.s)
    user = sms.verify_code(tx.db, tx.svc.s, phone, body.code, tx.svc.now)
    auth = tx.request.app.state.auth
    issued = auth.issue_session(tx.db, user, tx.svc.now)
    tx.done()
    if body.mobile:
        return MobileAuthOut(
            user=_user_out(tx.db, user), session_expires_at=issued.expires_at, token=issued.token
        )
    _set_session_cookies(tx.request, response, issued)
    return AuthResponse(user=_user_out(tx.db, user), session_expires_at=issued.expires_at)


@router.post("/telegram/webhook", include_in_schema=False)
async def telegram_webhook(request: Request, background: BackgroundTasks) -> dict:
    settings = request.app.state.settings
    secret = settings.telegram_webhook_secret.get_secret_value() if settings.telegram_webhook_secret else ""
    supplied = request.headers.get("x-telegram-bot-api-secret-token", "")
    if not settings.telegram_bot_token or not secret or not secrets.compare_digest(supplied, secret):
        raise NotFound("Not Found")
    try:
        update = await request.json()
    except ValueError:
        return {"ok": True}
    if not isinstance(update, dict):
        return {"ok": True}

    def handle() -> tg.Outbox:
        outbox = tg.Outbox()
        with request.app.state.session_factory() as db:
            tg.handle_update(db, update, request.app.state.clock.now(), outbox)
            db.commit()
        return outbox

    outbox = await run_in_threadpool(handle)
    if outbox.messages:
        background.add_task(tg.deliver, request.app.state.taxi_sender, outbox)
    return {"ok": True}


# --- trips -------------------------------------------------------------------------------------
@router.get("/trips", response_model=list[s.TripOut])
def search_trips(
    tx: TaxiDep,
    origin_id: Annotated[str, Query(max_length=64)],
    destination_id: Annotated[str, Query(max_length=64)],
    day: Annotated[date, Query(alias="date")],
    seats: Annotated[int, Query(ge=1, le=8)] = 1,
    category: Annotated[s.VehicleCategory | None, Query()] = None,
    after: Annotated[time | None, Query(description="Earliest departure, HH:MM Tashkent time.")] = None,
) -> list[s.TripOut]:
    trips = tx.svc.search_trips(origin_id, destination_id, day, seats, category, after)
    out = [s.TripOut.of(tx.svc, trip) for trip in trips]
    tx.done()
    return out


@router.post("/trips", response_model=s.TripOut, status_code=201)
def create_trip(body: s.TripIn, tx: TaxiDep, p: Writer) -> s.TripOut:
    trip = tx.svc.create_trip(
        p.user,
        origin_id=body.origin_id,
        destination_id=body.destination_id,
        departs_at=body.departs_at,
        seats=body.seats,
        women_seats=body.women_seats,
        seat_price=body.seat_price,
        fills_when_full=body.fills_when_full,
        latest_at=body.latest_at,
        pickup_point_id=body.pickup_point_id,
        pickup_note=body.pickup_note,
        note=body.note,
        publish=body.publish,
    )
    out = s.TripOut.of(tx.svc, trip, show_plate=True)
    tx.done()
    return out


@router.get("/trips/popular", response_model=list[s.PopularRouteOut])
def popular_routes(tx: TaxiDep) -> list[s.PopularRouteOut]:
    out = [
        s.PopularRouteOut(
            origin_id=o,
            origin_name=PLACES[o].name,
            destination_id=d,
            destination_name=PLACES[d].name,
            journeys=n,
        )
        for o, d, n in tx.svc.popular_routes()
        if o in PLACES and d in PLACES
    ]
    tx.done()
    return out


@router.post("/trips/{trip_id}/publish", response_model=s.TripOut)
def publish_trip(trip_id: uuid.UUID, tx: TaxiDep, p: Writer) -> s.TripOut:
    out = s.TripOut.of(tx.svc, tx.svc.publish_trip(p.user, trip_id), show_plate=True)
    tx.done()
    return out


@router.delete("/trips/{trip_id}", status_code=204)
def delete_draft(trip_id: uuid.UUID, tx: TaxiDep, p: Writer) -> Response:
    tx.svc.delete_draft(p.user, trip_id)
    tx.done()
    return Response(status_code=204)


@router.get("/notifications", response_model=s.NotificationsOut)
def notifications(tx: TaxiDep, p: User) -> s.NotificationsOut:
    out = s.NotificationsOut(
        unread=tx.svc.unread_count(p.user),
        items=[
            s.NotificationOut(
                id=n.id,
                kind=n.kind,
                text=n.text,
                created_at=n.created_at,
                read=n.read_at is not None,
                telegram_status=n.telegram_status,
            )
            for n in tx.svc.notifications(p.user)
        ],
    )
    tx.done()
    return out


@router.post("/notifications/read", status_code=204)
def notifications_read(tx: TaxiDep, p: Writer) -> Response:
    tx.svc.mark_read(p.user)
    tx.done()
    return Response(status_code=204)


@router.get("/trips/mine", response_model=list[s.TripOut])
def my_trips(tx: TaxiDep, p: User) -> list[s.TripOut]:
    out = [s.TripOut.of(tx.svc, trip, show_plate=True) for trip in tx.svc.driver_trips(p.user)]
    tx.done()
    return out


@router.get("/trips/{trip_id}", response_model=s.TripOut)
def get_trip(trip_id: uuid.UUID, tx: TaxiDep) -> s.TripOut:
    trip = tx.svc.trip(trip_id)
    if trip.whole_car:
        raise NotFound("Trip not found.")
    out = s.TripOut.of(tx.svc, trip)
    tx.done()
    return out


@router.get("/trips/{trip_id}/bookings", response_model=list[s.BookingOut])
def trip_bookings(trip_id: uuid.UUID, tx: TaxiDep, p: User) -> list[s.BookingOut]:
    trip = tx.svc.own_trip(p.user, trip_id)
    out = [s.BookingOut.of(tx.svc, b, "driver") for b in tx.svc.trip_bookings(trip)]
    tx.done()
    return out


@router.post("/trips/{trip_id}/board", response_model=s.TripOut)
def board_trip(trip_id: uuid.UUID, tx: TaxiDep, p: Writer) -> s.TripOut:
    out = s.TripOut.of(tx.svc, tx.svc.board_trip(p.user, trip_id), show_plate=True)
    tx.done()
    return out


@router.post("/trips/{trip_id}/start", response_model=s.TripOut)
def start_trip(trip_id: uuid.UUID, tx: TaxiDep, p: Writer) -> s.TripOut:
    out = s.TripOut.of(tx.svc, tx.svc.start_trip(p.user, trip_id), show_plate=True)
    tx.done()
    return out


@router.post("/trips/{trip_id}/complete", response_model=s.TripOut)
def complete_trip(trip_id: uuid.UUID, tx: TaxiDep, p: Writer) -> s.TripOut:
    out = s.TripOut.of(tx.svc, tx.svc.complete_trip(p.user, trip_id), show_plate=True)
    tx.done()
    return out


@router.post("/trips/{trip_id}/cancel", response_model=s.TripOut)
def cancel_trip(trip_id: uuid.UUID, tx: TaxiDep, p: Writer, body: s.ReasonIn | None = None) -> s.TripOut:
    trip = tx.svc.own_trip(p.user, trip_id)
    reason = (body.reason if body else None) or "cancelled by the driver"
    out = s.TripOut.of(tx.svc, tx.svc.cancel_trip(p.user, trip, reason), show_plate=True)
    tx.done()
    return out


# --- bookings -------------------------------------------------------------------------------------
@router.get("/trips/{trip_id}/seats", response_model=list[s.SeatOut])
def trip_seats(trip_id: uuid.UUID, tx: TaxiDep) -> list[s.SeatOut]:
    """The car's seat map: which seats exist, which are for women, which are still free."""
    trip = tx.svc.trip(trip_id)
    out = [s.SeatOut.of(seat) for seat in tx.svc.seat_map(trip)]
    tx.done()
    return out


@router.post("/trips/{trip_id}/bookings", response_model=s.BookingOut, status_code=201)
def book(trip_id: uuid.UUID, body: s.BookingIn, tx: TaxiDep, p: Writer) -> s.BookingOut:
    """Hold the chosen seats. Nothing is booked until the passenger confirms."""
    b = tx.svc.book(
        p.user, trip_id, body.seats, body.payment_method, for_women=body.for_women, labels=body.labels
    )
    out = s.BookingOut.of(tx.svc, b, "passenger")
    tx.done()
    return out


@router.post("/bookings/{booking_id}/confirm", response_model=s.BookingOut)
def confirm_hold(booking_id: uuid.UUID, tx: TaxiDep, p: Writer) -> s.BookingOut:
    """The passenger confirms their held seats. Confirming twice returns the same booking."""
    b = tx.svc.confirm_hold(p.user, booking_id)
    out = s.BookingOut.of(tx.svc, b, "passenger")
    tx.done()
    return out


@router.post("/bookings/{booking_id}/check-in", response_model=s.BookingOut)
def check_in(booking_id: uuid.UUID, tx: TaxiDep, p: Writer, body: s.CheckInIn | None = None) -> s.BookingOut:
    """The driver marks a passenger present, having read their boarding code."""
    b = tx.svc.check_in(p.user, booking_id, body.code if body else None)
    out = s.BookingOut.of(tx.svc, b, "driver")
    tx.done()
    return out


@router.get("/bookings/mine", response_model=list[s.BookingOut])
def my_bookings(tx: TaxiDep, p: User) -> list[s.BookingOut]:
    out = [s.BookingOut.of(tx.svc, b, "passenger") for b in tx.svc.passenger_bookings(p.user)]
    tx.done()
    return out


@router.get("/bookings/{booking_id}", response_model=s.BookingOut)
def get_booking(booking_id: uuid.UUID, tx: TaxiDep, p: User) -> s.BookingOut:
    b, role = tx.svc.booking_for(p.user, booking_id)
    out = s.BookingOut.of(tx.svc, b, role)
    tx.done()
    return out


def _booking_action(name: str):
    def action(booking_id: uuid.UUID, tx: TaxiDep, p: Writer, body: s.ReasonIn | None = None) -> s.BookingOut:
        svc = tx.svc
        body = body or s.ReasonIn()
        if name == "cancel":
            b = svc.cancel(p.user, booking_id, body.reason)
        else:
            b = svc.mark_no_show(p.user, booking_id)
        _, role = svc.booking_for(p.user, booking_id)
        out = s.BookingOut.of(svc, b, role)
        tx.done()
        return out

    action.__name__ = f"booking_{name.replace('-', '_')}"
    return action


for _name in ("cancel", "no-show"):
    router.add_api_route(
        f"/bookings/{{booking_id}}/{_name}",
        _booking_action(_name),
        methods=["POST"],
        response_model=s.BookingOut,
    )


@router.post("/bookings/{booking_id}/cash-paid", response_model=s.BookingOut)
def record_cash(booking_id: uuid.UUID, tx: TaxiDep, p: Writer) -> s.BookingOut:
    """The driver records that the passenger paid in cash."""
    tx.svc.record_cash(p.user, booking_id)
    b, role = tx.svc.booking_for(p.user, booking_id)
    out = s.BookingOut.of(tx.svc, b, role)
    tx.done()
    return out


@router.get("/driver/earnings", response_model=s.EarningsOut)
def driver_earnings(tx: TaxiDep, p: User) -> s.EarningsOut:
    out = s.EarningsOut(**tx.svc.earnings(p.user))
    tx.done()
    return out


@router.get("/cards", response_model=list[s.CardOut])
def my_cards(tx: TaxiDep, p: User) -> list[s.CardOut]:
    out = [s.CardOut.of(c) for c in tx.svc.cards(p.user)]
    tx.done()
    return out


@router.post("/cards", response_model=s.CardOut, status_code=201)
def add_card(body: s.CardIn, tx: TaxiDep, p: Writer) -> s.CardOut:
    """Save how a passenger means to pay: a brand, four digits and an expiry.

    The body has nowhere to put a card number, so none can arrive here even if an app tried to
    send one. Nothing saved here can be charged (docs/taxi-pilot-spec.md, section 15).
    """
    card = tx.svc.add_card(
        p.user,
        brand=body.brand,
        last4=body.last4,
        expires_month=body.expires_month,
        expires_year=body.expires_year,
        holder=body.holder,
        make_default=body.make_default,
    )
    out = s.CardOut.of(card)
    tx.done()
    return out


@router.post("/cards/{card_id}/default", response_model=s.CardOut)
def make_card_default(card_id: uuid.UUID, tx: TaxiDep, p: Writer) -> s.CardOut:
    out = s.CardOut.of(tx.svc.default_card(p.user, card_id))
    tx.done()
    return out


@router.delete("/cards/{card_id}", status_code=204)
def remove_card(card_id: uuid.UUID, tx: TaxiDep, p: Writer) -> None:
    tx.svc.remove_card(p.user, card_id)
    tx.done()


@router.post("/bookings/{booking_id}/payments", response_model=s.PaymentStartOut, status_code=201)
def start_payment(booking_id: uuid.UUID, tx: TaxiDep, p: Writer) -> s.PaymentStartOut:
    payment, url = tx.svc.start_payment(p.user, booking_id)
    out = s.PaymentStartOut(
        payment_id=payment.id, amount=payment.amount, method=payment.method, checkout_url=url
    )
    tx.done()
    return out


# --- Click's callbacks (app/taxi/click.py) --------------------------------------------------
#
# Public on purpose: Click is a server somewhere else and has no Yölçi session. What stands in
# for authentication is the signature on every request, checked against the secret key, which is
# why these two handlers do nothing at all before check_sign has passed.
#
# They answer 200 with an "error" field whatever happens, because that is the protocol: Click
# reads the body, not the status code, and an HTTP error would simply be retried forever.
#
# In the Click merchant cabinet these are the Prepare URL and the Complete URL.


@router.post("/payments/click/prepare", include_in_schema=False)
async def click_prepare(request: Request, tx: TaxiDep) -> dict[str, Any]:
    data = await click.fields_of(request)
    out = await run_in_threadpool(click.prepare, tx.svc, data)
    tx.done()
    return out


@router.post("/payments/click/complete", include_in_schema=False)
async def click_complete(request: Request, tx: TaxiDep) -> dict[str, Any]:
    data = await click.fields_of(request)
    out = await run_in_threadpool(click.complete, tx.svc, data)
    tx.done()
    return out


@router.post("/payments/test/{payment_id}/complete", response_model=s.BookingOut)
def complete_test_payment(
    payment_id: uuid.UUID, body: s.TestPaymentIn, tx: TaxiDep, p: Writer
) -> s.BookingOut:
    """Sandbox only (never in production): finish a test payment as paid or failed."""
    if tx.svc.s.is_production or "test" not in tx.svc.gateways:
        raise NotFound("Not Found")
    payment = tx.db.get(t.Payment, payment_id)
    if payment is None or payment.method != "test" or payment.booking.passenger_id != p.user.id:
        raise NotFound("Payment not found.")
    tx.svc.payment_result(payment, body.paid, {"sandbox": True, "paid": body.paid})
    out = s.BookingOut.of(tx.svc, payment.booking, "passenger")
    tx.done()
    return out


@router.post("/bookings/{booking_id}/rating", status_code=201)
def rate(booking_id: uuid.UUID, body: s.RatingIn, tx: TaxiDep, p: Writer) -> dict:
    tx.svc.rate(p.user, booking_id, body.stars, body.comment)
    tx.done()
    return {"ok": True}


@router.post("/bookings/{booking_id}/complaints", status_code=201)
def complain(booking_id: uuid.UUID, body: s.ComplaintIn, tx: TaxiDep, p: Writer) -> dict:
    c = tx.svc.complain(p.user, booking_id, body.kind, body.text)
    tx.done()
    return {"id": str(c.id), "status": c.status}


# --- requests and offers ---------------------------------------------------------------------------
@router.post("/requests", response_model=s.RequestOut, status_code=201)
def create_request(body: s.RequestIn, tx: TaxiDep, p: Writer) -> s.RequestOut:
    req = tx.svc.create_request(
        p.user,
        origin_id=body.origin_id,
        destination_id=body.destination_id,
        earliest_at=body.earliest_at,
        latest_at=body.latest_at,
        seats=body.seats,
        whole_car=body.whole_car,
        wanted_price=body.wanted_price,
        note=body.note,
    )
    out = s.RequestOut.of(tx.svc, req, owner=True)
    tx.done()
    return out


@router.get("/requests/mine", response_model=list[s.RequestOut])
def my_requests(tx: TaxiDep, p: User) -> list[s.RequestOut]:
    out = [s.RequestOut.of(tx.svc, r, owner=True) for r in tx.svc.passenger_requests(p.user)]
    tx.done()
    return out


@router.get("/requests/open", response_model=list[s.RequestOut])
def open_requests(tx: TaxiDep, p: User) -> list[s.RequestOut]:
    driver = tx.svc.approved_driver(p.user)
    out = [s.RequestOut.of(tx.svc, r, owner=False, driver_id=driver.id) for r in tx.svc.open_requests(p.user)]
    tx.done()
    return out


@router.get("/requests/{request_id}", response_model=s.RequestOut)
def get_request(request_id: uuid.UUID, tx: TaxiDep, p: User) -> s.RequestOut:
    out = s.RequestOut.of(tx.svc, tx.svc.own_request(p.user, request_id), owner=True)
    tx.done()
    return out


@router.post("/requests/{request_id}/cancel", response_model=s.RequestOut)
def cancel_request(request_id: uuid.UUID, tx: TaxiDep, p: Writer) -> s.RequestOut:
    out = s.RequestOut.of(tx.svc, tx.svc.cancel_request(p.user, request_id), owner=True)
    tx.done()
    return out


@router.post("/requests/{request_id}/offers", response_model=s.OfferOut, status_code=201)
def make_offer(request_id: uuid.UUID, body: s.OfferIn, tx: TaxiDep, p: Writer) -> s.OfferOut:
    offer = tx.svc.make_offer(p.user, request_id, body.price, body.departs_at, body.note)
    out = s.OfferOut.of(tx.svc, offer)
    tx.done()
    return out


@router.post("/offers/{offer_id}/withdraw", response_model=s.OfferOut)
def withdraw_offer(offer_id: uuid.UUID, tx: TaxiDep, p: Writer) -> s.OfferOut:
    out = s.OfferOut.of(tx.svc, tx.svc.withdraw_offer(p.user, offer_id))
    tx.done()
    return out


@router.post("/offers/{offer_id}/accept", response_model=s.BookingOut, status_code=201)
def accept_offer(offer_id: uuid.UUID, body: s.AcceptIn, tx: TaxiDep, p: Writer) -> s.BookingOut:
    b = tx.svc.accept_offer(p.user, offer_id, body.payment_method)
    out = s.BookingOut.of(tx.svc, b, "passenger")
    tx.done()
    return out


# --- driver profile -------------------------------------------------------------------------------
@router.get("/driver/profile", response_model=s.DriverProfileOut | None)
def driver_profile(tx: TaxiDep, p: User) -> s.DriverProfileOut | None:
    d = tx.svc.driver_of(p.user)
    out = s.DriverProfileOut.of(d, REQUIRED_DOCUMENTS) if d else None
    tx.done()
    return out


@router.post("/driver/profile", response_model=s.DriverProfileOut)
def save_driver_profile(body: s.DriverProfileIn, tx: TaxiDep, p: Writer) -> s.DriverProfileOut:
    car = body.vehicle.model_dump() if body.vehicle else None
    d = tx.svc.save_profile(p.user, body.full_name, car, body.service_region)
    out = s.DriverProfileOut.of(d, REQUIRED_DOCUMENTS)
    tx.done()
    return out


class DocumentTooLarge(AppError):
    status_code = 413
    code = "payload_too_large"


@router.post("/driver/documents", response_model=s.DriverProfileOut, status_code=201)
async def upload_document(
    request: Request,
    kind: Annotated[s.DocumentKind, Query()],
    tx: TaxiDep,
    p: Writer,
    expires_on: Annotated[date | None, Query()] = None,
) -> s.DriverProfileOut:
    """The photo is the raw request body (PNG, JPEG or WebP, at most 1.5 MB and 2048 px a side)."""
    too_large = DocumentTooLarge("The photo is too large. Make it smaller than 1.5 MB.")
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_DOCUMENT_BYTES:
        raise too_large
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > MAX_DOCUMENT_BYTES:
            raise too_large
    try:
        info = inspect_image(bytes(data))
    except InvalidImage as e:
        raise ValidationFailed(str(e)) from None

    def write() -> s.DriverProfileOut:
        tx.svc.add_document(p.user, kind, info.content_type, bytes(data), expires_on)
        d = tx.svc.driver_of(p.user)
        tx.db.refresh(d)
        out = s.DriverProfileOut.of(d, REQUIRED_DOCUMENTS)
        tx.done()
        return out

    return await run_in_threadpool(write)


@router.post("/driver/submit", response_model=s.DriverProfileOut)
def submit_driver_profile(tx: TaxiDep, p: Writer) -> s.DriverProfileOut:
    d = tx.svc.submit_profile(p.user)
    out = s.DriverProfileOut.of(d, REQUIRED_DOCUMENTS)
    tx.done()
    return out
