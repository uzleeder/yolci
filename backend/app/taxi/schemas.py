"""Request and response bodies for /api/v1/taxi."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.db import taxi_models as t
from app.taxi.geography import PLACES
from app.taxi.service import TaxiService

PaymentMethod = Literal["cash", "test", "click", "uzum", "wallet"]
DocumentKind = Literal[
    "driving_licence", "vehicle_registration", "vehicle_photo", "driver_photo", "taxi_licence", "other"
]
VehicleCategory = Literal["economy", "comfort", "minivan"]
ComplaintKind = Literal["safety", "no_show", "price", "behaviour", "vehicle", "payment", "other"]


def _clean(v: str | None) -> str | None:
    if v is None:
        return None
    v = " ".join(v.split())
    return v or None


class _Text(BaseModel):
    @field_validator("*", mode="before")
    @classmethod
    def _strip(cls, v):
        return _clean(v) if isinstance(v, str) else v


# --- configuration and places ------------------------------------------------------------------
class TaxiConfigOut(BaseModel):
    enabled: bool
    telegram_login: bool
    telegram_bot: str | None = Field(
        default=None, description="Bot username, for Telegram's login button. None = no bot."
    )
    payment_methods: list[str] = Field(description="Online methods offered; empty means cash to the driver.")
    home_regions: list[str]
    home_routes_only: bool = Field(
        description="True: both ends of a trip must be in home_regions. False: one end is enough."
    )
    default_origin_id: str | None
    max_days_ahead: int
    driver_reply_minutes: int
    payment_minutes: int
    required_documents: list[str]
    vehicle_categories: list[str]
    emergency_numbers: dict[str, str] = Field(description="Public emergency services (Yölçi is not one).")
    sms_login: bool = Field(description="Sign-in with an SMS code is available.")
    sms_development: bool = Field(
        default=False, description="Codes are written to the API log, not sent (development only)."
    )
    sms_dev_code: str | None = Field(
        default=None, description="The fixed development code, so the sign-in screen can show it."
    )
    otp_digits: int = Field(
        default=6,
        description="Digits in a sign-in code. The apps build their code box to this, rather "
        "than assuming a length, so changing it on the server changes it everywhere.",
    )
    support_phone: str | None = None
    support_email: str | None = None
    features: list[str] = Field(
        default_factory=list, description="Extra app sections switched on: explore, tai, stays."
    )
    routes_restricted: bool = False


class PlaceOut(BaseModel):
    id: str
    name: str
    region: str
    home: bool = Field(description="In the pilot's home region (Surxondaryo).")
    # The other names this place is known by, so a search box can match what a passenger
    # actually types. Termiz shahri is "Termez" and "Термез" to most of the people who go
    # there, and a picker that only matches the official spelling finds nothing for them.
    aliases: list[str] = Field(default_factory=list)
    # Where the district centre is, for the map. Null where the reference data has no coordinates:
    # the map leaves such a place off rather than putting a pin somewhere plausible.
    latitude: float | None = None
    longitude: float | None = None


class PickupPointOut(BaseModel):
    id: uuid.UUID
    location_id: str
    name: str
    note: str | None

    @classmethod
    def of(cls, p: t.PickupPoint) -> PickupPointOut:
        return cls(id=p.id, location_id=p.location_id, name=p.name, note=p.note)


# --- drivers -------------------------------------------------------------------------------------
class VehicleIn(_Text):
    make_model: str = Field(min_length=2, max_length=60, examples=["Chevrolet Cobalt"])
    color: str = Field(min_length=2, max_length=30, examples=["oq"])
    plate: str = Field(min_length=5, max_length=16, examples=["75 A 123 BC"])
    seats: int = Field(ge=1, le=8, description="Passenger seats, not counting the driver.")
    category: VehicleCategory = "economy"
    year: int | None = Field(default=None, ge=1980, le=2030)


class DriverProfileIn(_Text):
    full_name: str = Field(min_length=3, max_length=120)
    vehicle: VehicleIn | None = None
    service_region: str | None = Field(
        default=None, max_length=80, description="The region the driver serves."
    )


class VehicleOut(BaseModel):
    id: uuid.UUID | None = None
    make_model: str
    color: str
    seats: int
    category: str = "economy"
    year: int | None = None
    status: str | None = Field(
        default=None, description="submitted, approved or rejected (owner and admins only)."
    )
    status_reason: str | None = None
    plate: str | None = Field(
        default=None, description="Shown to the driver, admins and confirmed passengers."
    )


class DocumentOut(BaseModel):
    id: uuid.UUID
    kind: str
    status: str
    expires_on: date | None
    uploaded_at: datetime


class DriverProfileOut(BaseModel):
    id: uuid.UUID
    full_name: str
    status: str
    status_reason: str | None
    service_region: str | None = None
    vehicle: VehicleOut | None
    documents: list[DocumentOut]
    missing_documents: list[str]

    @classmethod
    def of(cls, d: t.DriverProfile, required: tuple[str, ...]) -> DriverProfileOut:
        car = next((v for v in d.vehicles if v.is_active), None)
        have = {doc.kind for doc in d.documents}
        return cls(
            id=d.id,
            full_name=d.full_name,
            status=d.status,
            status_reason=d.status_reason,
            service_region=d.service_region,
            vehicle=VehicleOut(
                id=car.id,
                make_model=car.make_model,
                color=car.color,
                seats=car.seats,
                category=car.category,
                year=car.year,
                status=car.status,
                status_reason=car.status_reason,
                plate=car.plate,
            )
            if car
            else None,
            documents=[
                DocumentOut(
                    id=x.id, kind=x.kind, status=x.status, expires_on=x.expires_on, uploaded_at=x.uploaded_at
                )
                for x in sorted(d.documents, key=lambda x: x.kind)
            ],
            missing_documents=[k for k in required if k not in have],
        )


class DriverPublicOut(BaseModel):
    name: str
    rating: float | None
    ratings_count: int
    vehicle: VehicleOut


def public_driver(
    svc: TaxiService, trip_or_offer: t.Trip | t.Offer, show_plate: bool = False
) -> DriverPublicOut:
    d, car = trip_or_offer.driver, trip_or_offer.vehicle
    rating, count = svc.rating_of(d.user_id)
    name = d.user.display_name or d.full_name.split()[0]
    return DriverPublicOut(
        name=name,
        rating=rating,
        ratings_count=count,
        vehicle=VehicleOut(
            make_model=car.make_model,
            color=car.color,
            seats=car.seats,
            category=car.category,
            plate=car.plate if show_plate else None,
        ),
    )


# --- trips ---------------------------------------------------------------------------------------
class TripIn(_Text):
    origin_id: str = Field(max_length=64)
    destination_id: str = Field(max_length=64)
    departs_at: AwareDatetime
    seats: int = Field(ge=1, le=8)
    # Of those seats, how many are kept for women.
    women_seats: int = Field(default=0, ge=0, le=8)
    seat_price: int = Field(gt=0, le=10_000_000, description="Soʻm for one seat.")
    fills_when_full: bool = Field(
        default=False, description="True: wait for the last seat. departs_at is then the earliest."
    )
    latest_at: AwareDatetime | None = Field(
        default=None, description="Required when waiting: the hour you leave even if seats are free."
    )
    pickup_point_id: uuid.UUID | None = None
    pickup_note: str | None = Field(default=None, max_length=280)
    note: str | None = Field(default=None, max_length=280)
    publish: bool = Field(default=True, description="False saves a draft that nobody else sees.")


class TripOut(BaseModel):
    id: uuid.UUID
    origin_id: str
    origin_name: str
    destination_id: str
    destination_name: str
    departs_at: datetime
    fills_when_full: bool = Field(
        default=False, description="True: departs_at is the earliest it leaves, not a promise."
    )
    latest_at: datetime | None = Field(
        default=None, description="A waiting car's cutoff: it leaves or is cancelled by this hour."
    )
    seats_total: int
    seats_free: int
    women_seats: int = Field(default=0, description="Seats kept for women; part of seats_total.")
    women_free: int = Field(default=0, description="How many of those are still open.")
    seat_price: int
    seat_commission: int = Field(description="Yölçi's fee per seat, added to the seat price.")
    pickup_point: PickupPointOut | None
    pickup_note: str | None
    note: str | None
    status: str
    driver: DriverPublicOut

    @classmethod
    def of(cls, svc: TaxiService, trip: t.Trip, show_plate: bool = False) -> TripOut:
        b = svc.bounds(trip.origin_id, trip.destination_id)
        percent = b.commission_percent if b else svc.s.taxi_commission_percent
        return cls(
            id=trip.id,
            origin_id=trip.origin_id,
            origin_name=PLACES[trip.origin_id].name if trip.origin_id in PLACES else trip.origin_id,
            destination_id=trip.destination_id,
            destination_name=PLACES[trip.destination_id].name
            if trip.destination_id in PLACES
            else trip.destination_id,
            departs_at=trip.departs_at,
            fills_when_full=trip.fills_when_full,
            latest_at=trip.latest_at,
            seats_total=trip.seats_total,
            seats_free=trip.seats_free,
            women_seats=trip.women_seats,
            women_free=trip.women_free,
            seat_price=trip.seat_price,
            seat_commission=svc._commission(trip.seat_price, percent),
            pickup_point=PickupPointOut.of(trip.pickup_point) if trip.pickup_point else None,
            pickup_note=trip.pickup_note,
            note=trip.note,
            status=trip.status,
            driver=public_driver(svc, trip, show_plate),
        )


# --- bookings ------------------------------------------------------------------------------------
class SeatOut(BaseModel):
    label: str = Field(description="A1 beside the driver, then rows B, C and D behind it.")
    for_women: bool
    taken: bool

    @classmethod
    def of(cls, seat: t.TripSeat) -> SeatOut:
        return cls(label=seat.label, for_women=seat.for_women, taken=seat.booking_id is not None)


class BookingIn(BaseModel):
    seats: int = Field(ge=1, le=8)
    for_women: bool = Field(default=False, description="Take the seats from the trip's women-only block.")
    payment_method: PaymentMethod | None = None
    labels: list[str] | None = Field(
        default=None,
        max_length=8,
        description="The seats chosen on the map, e.g. ['B1','B2']. Omitted: the first free ones.",
    )


class CheckInIn(BaseModel):
    code: str | None = Field(
        default=None,
        max_length=6,
        description="The passenger's boarding code. Omitted: the driver vouches for them in person.",
    )


class ReasonIn(_Text):
    reason: str | None = Field(default=None, max_length=280)


class PersonOut(BaseModel):
    name: str | None
    phone: str | None = Field(description="Only from confirmation until a few hours after departure.")
    rating: float | None
    ratings_count: int


class BookingOut(BaseModel):
    id: uuid.UUID
    role: Literal["passenger", "driver"]
    source: str
    trip: TripOut
    seats: int
    for_women: bool = False
    price: int
    commission: int
    total: int
    payment_method: str
    payment_status: str = Field(
        description="unpaid | pending | paid | refunded | failed; cash stays unpaid (paid to the driver)."
    )
    status: str
    status_reason: str | None
    respond_by: datetime | None = Field(
        description="While held: when the seats go back on sale. While awaiting payment: the deadline."
    )
    seat_labels: list[str] = Field(description="The seats this booking holds, e.g. ['B1','B2'].")
    boarding_code: str | None = Field(
        description="Shown at the pickup point. Only once the booking exists, and only to its two sides."
    )
    boarded_at: datetime | None = Field(description="When the driver marked this passenger present.")
    created_at: datetime
    other: PersonOut = Field(description="The driver for a passenger, the passenger for a driver.")
    can_rate: bool
    can_cancel: bool

    @classmethod
    def of(cls, svc: TaxiService, b: t.Booking, role: Literal["passenger", "driver"]) -> BookingOut:
        visible = svc.phone_visible(b)
        other_user = b.trip.driver.user if role == "passenger" else b.passenger
        rating, count = svc.rating_of(other_user.id)
        rated = any(
            r.author_id == (b.passenger_id if role == "passenger" else b.trip.driver.user_id)
            for r in _ratings(svc, b)
        )
        return cls(
            id=b.id,
            role=role,
            source=b.source,
            trip=TripOut.of(svc, b.trip, show_plate=visible or role == "driver"),
            seats=b.seats,
            for_women=b.for_women,
            price=b.price,
            commission=b.commission,
            total=b.total,
            payment_method=b.payment_method,
            payment_status=svc.payment_status(b),
            status=b.status,
            status_reason=b.status_reason,
            respond_by=b.respond_by,
            seat_labels=svc.seats_of(b),
            boarding_code=b.boarding_code,
            boarded_at=b.boarded_at,
            created_at=b.created_at,
            other=PersonOut(
                name=(b.trip.driver.full_name if role == "passenger" else other_user.display_name),
                phone=other_user.phone if visible else None,
                rating=rating,
                ratings_count=count,
            ),
            can_rate=not rated and (b.status == "completed" or (role == "driver" and b.status == "no_show")),
            can_cancel=b.status in ("pending", "awaiting_payment", "confirmed")
            and b.trip.status in ("published", "full"),
        )


def _ratings(svc: TaxiService, b: t.Booking) -> list[t.Rating]:
    from sqlalchemy import select

    return list(svc.db.scalars(select(t.Rating).where(t.Rating.booking_id == b.id)))


class PaymentStartOut(BaseModel):
    payment_id: uuid.UUID
    amount: int
    method: str
    checkout_url: str


CardBrand = Literal["humo", "uzcard", "visa", "mastercard", "mir", "other"]


class CardIn(BaseModel):
    """What the app may send about a card: its brand, its last four digits and when it expires.

    There is deliberately no field for the number or the security code. The app reads the brand
    and the last four from what someone types and sends only those, so the number never reaches
    this server and cannot be stored by accident. ``last4`` is checked here as well as there --
    the app's check is a courtesy to the person typing, this one is the rule.
    """

    model_config = ConfigDict(extra="forbid")

    brand: CardBrand
    last4: str = Field(pattern=r"^[0-9]{4}$")
    expires_month: int = Field(ge=1, le=12)
    expires_year: int = Field(ge=2000, le=2100)
    holder: str | None = Field(default=None, max_length=60)
    make_default: bool = False

    @field_validator("holder")
    @classmethod
    def _tidy(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        if any(ch.isnumeric() for ch in v):
            raise ValueError("Enter a name without numbers.")
        return v or None


class CardOut(BaseModel):
    id: uuid.UUID
    brand: CardBrand
    last4: str
    expires_month: int
    expires_year: int
    holder: str | None
    is_default: bool

    @classmethod
    def of(cls, card: t.PaymentCard) -> CardOut:
        return cls(
            id=card.id,
            brand=card.brand,  # type: ignore[arg-type]
            last4=card.last4,
            expires_month=card.expires_month,
            expires_year=card.expires_year,
            holder=card.holder,
            is_default=card.is_default,
        )


class RatingIn(_Text):
    stars: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=500)


class ComplaintIn(_Text):
    kind: ComplaintKind
    text: str = Field(min_length=10, max_length=2000)


# --- requests and offers -------------------------------------------------------------------------
class RequestIn(_Text):
    origin_id: str = Field(max_length=64)
    destination_id: str = Field(max_length=64)
    earliest_at: AwareDatetime
    latest_at: AwareDatetime
    seats: int = Field(ge=1, le=8)
    whole_car: bool = False
    wanted_price: int | None = Field(default=None, gt=0, le=10_000_000)
    note: str | None = Field(default=None, max_length=280)


class OfferIn(_Text):
    price: int = Field(gt=0, le=10_000_000, description="Soʻm for the whole request.")
    departs_at: AwareDatetime
    note: str | None = Field(default=None, max_length=280)


class AcceptIn(BaseModel):
    payment_method: PaymentMethod | None = None


class OfferOut(BaseModel):
    id: uuid.UUID
    price: int
    departs_at: datetime
    note: str | None
    status: str
    expires_at: datetime
    driver: DriverPublicOut

    @classmethod
    def of(cls, svc: TaxiService, o: t.Offer) -> OfferOut:
        return cls(
            id=o.id,
            price=o.price,
            departs_at=o.departs_at,
            note=o.note,
            status=o.status,
            expires_at=o.expires_at,
            driver=public_driver(svc, o),
        )


class RequestOut(BaseModel):
    id: uuid.UUID
    origin_id: str
    origin_name: str
    destination_id: str
    destination_name: str
    earliest_at: datetime
    latest_at: datetime
    seats: int
    whole_car: bool
    wanted_price: int | None
    note: str | None
    status: str
    created_at: datetime
    offers: list[OfferOut] = Field(
        default_factory=list, description="For the passenger who made the request."
    )
    offers_count: int = 0
    my_offer: OfferOut | None = Field(default=None, description="For a driver: their own offer.")

    @classmethod
    def of(
        cls, svc: TaxiService, r: t.RideRequest, *, owner: bool, driver_id: uuid.UUID | None = None
    ) -> RequestOut:
        live = [o for o in r.offers if o.status in ("sent", "accepted")]
        mine = next((o for o in r.offers if driver_id and o.driver_id == driver_id), None)
        return cls(
            id=r.id,
            origin_id=r.origin_id,
            origin_name=PLACES[r.origin_id].name,
            destination_id=r.destination_id,
            destination_name=PLACES[r.destination_id].name,
            earliest_at=r.earliest_at,
            latest_at=r.latest_at,
            seats=r.seats,
            whole_car=r.whole_car,
            wanted_price=r.wanted_price,
            note=r.note,
            status=r.status,
            created_at=r.created_at,
            offers=[OfferOut.of(svc, o) for o in sorted(live, key=lambda o: (o.price, o.departs_at))]
            if owner
            else [],
            offers_count=len(live),
            my_offer=OfferOut.of(svc, mine) if mine else None,
        )


# --- admin ---------------------------------------------------------------------------------------
class ReviewIn(_Text):
    decision: Literal["approve", "reject", "suspend"]
    reason: str | None = Field(default=None, max_length=280)


class AdminDriverOut(DriverProfileOut):
    phone: str | None
    telegram_name: str | None
    created_at: datetime
    rating: float | None
    ratings_count: int


class FareRuleIn(BaseModel):
    origin: str = Field(max_length=72, description="A place id, or region:<region name>.")
    destination: str = Field(max_length=72)
    seat_min: int = Field(gt=0, le=10_000_000)
    seat_max: int = Field(gt=0, le=10_000_000)
    car_min: int = Field(gt=0, le=10_000_000)
    car_max: int = Field(gt=0, le=10_000_000)
    commission_percent: int = Field(default=0, ge=0, le=50)
    enabled: bool = True


class FareRuleOut(FareRuleIn):
    id: uuid.UUID


class PickupPointIn(_Text):
    location_id: str = Field(max_length=64)
    name: str = Field(min_length=3, max_length=120)
    note: str | None = Field(default=None, max_length=280)


class ComplaintOut(BaseModel):
    id: uuid.UUID
    booking_id: uuid.UUID
    author_phone: str | None
    kind: str
    text: str
    status: str
    resolution: str | None
    assigned_phone: str | None = None
    created_at: datetime


class ComplaintUpdateIn(_Text):
    status: Literal["in_review", "resolved", "dismissed"]
    resolution: str | None = Field(default=None, max_length=1000)


class AdminBookingOut(BaseModel):
    id: uuid.UUID
    status: str
    status_reason: str | None
    source: str
    route: str
    departs_at: datetime
    seats: int
    total: int
    payment_method: str
    passenger_phone: str | None
    driver_name: str
    created_at: datetime


class PaymentOut(BaseModel):
    id: uuid.UUID
    booking_id: uuid.UUID
    method: str
    amount: int
    refunded_amount: int
    status: str
    paid_at: datetime | None
    created_at: datetime


class RefundIn(_Text):
    amount: int = Field(gt=0)
    reason: str = Field(min_length=3, max_length=280)


class TestPaymentIn(BaseModel):
    paid: bool = True


class PopularRouteOut(BaseModel):
    origin_id: str
    origin_name: str
    destination_id: str
    destination_name: str
    journeys: int = Field(description="Upcoming published journeys on this route.")


class NotificationOut(BaseModel):
    id: int
    kind: str
    text: str
    created_at: datetime
    read: bool
    telegram_status: str


class NotificationsOut(BaseModel):
    unread: int
    items: list[NotificationOut]


class SmsSendIn(BaseModel):
    phone: str = Field(min_length=9, max_length=20, examples=["+998901234567"])


class SmsSendOut(BaseModel):
    phone: str
    expires_at: datetime
    resend_after_seconds: int


class SmsVerifyIn(BaseModel):
    phone: str = Field(min_length=9, max_length=20)
    # Four to eight digits, the range YOLCI_OTP_CODE_DIGITS allows. The exact length is not
    # pinned here on purpose: a deployment that issues four-digit codes would otherwise have
    # the API refuse its own codes before verify_code ever sees them, and the caller would get
    # a schema error rather than "wrong code". Whether the digits are right is verify_code's
    # business, with the attempt counter behind it.
    code: str = Field(min_length=4, max_length=8, pattern=r"^\d{4,8}$")
    mobile: bool = Field(default=False, description="The app: return a Bearer token instead of cookies.")


class AdminTripOut(BaseModel):
    id: uuid.UUID
    route: str
    departs_at: datetime
    status: str
    seats_total: int
    seats_free: int
    seat_price: int
    driver_name: str
    driver_phone: str | None
    bookings: int


class AdminUserOut(BaseModel):
    id: uuid.UUID
    phone: str | None
    display_name: str | None
    is_active: bool
    is_admin: bool
    driver_status: str | None
    bookings: int
    created_at: datetime


class HistoryOut(BaseModel):
    subject_type: str
    subject_id: str
    old_status: str | None
    new_status: str
    actor_phone: str | None
    reason: str | None
    at: datetime


class EarningsOut(BaseModel):
    completed_bookings: int
    gross: int = Field(description="What passengers paid for completed bookings (fare + Yölçi fee).")
    platform_fees: int
    net: int = Field(description="The drivers' fares.")
    paid_bookings: int = Field(description="Completed bookings with a recorded payment.")
    unpaid_bookings: int


# --- staff roles and the audit trail (app/taxi/access.py) ---------------------------------
StaffRoleName = Literal[
    "super_admin",
    "platform_admin",
    "regional_admin",
    "district_operator",
    "verification_officer",
    "support_agent",
]


class StaffGrantIn(_Text):
    phone: str = Field(
        max_length=20, description="E.164, e.g. +998901234567. The person must have signed in once."
    )
    role: StaffRoleName
    scope: list[str] = Field(
        default_factory=list,
        max_length=50,
        description="'region:<name>' or 'place:<location id>'. Empty only for the platform-wide roles.",
    )
    note: str | None = Field(default=None, max_length=280)


class StaffMemberOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    phone: str | None
    display_name: str | None
    role: StaffRoleName
    scope: list[str]
    permissions: list[str]
    granted_by_phone: str | None
    granted_at: datetime
    note: str | None


class MyAccessOut(BaseModel):
    """What the signed-in staff member may do. The admin website uses it to build its menu; the
    server checks every request regardless."""

    role: StaffRoleName | None
    scope: list[str]
    everywhere: bool
    permissions: list[str]
    regions: list[str]


class AuditEntryOut(BaseModel):
    id: int
    actor_phone: str | None
    actor_role: str | None
    action: str
    entity_type: str
    entity_id: str | None
    old_value: dict | None
    new_value: dict | None
    reason: str | None
    at: datetime
