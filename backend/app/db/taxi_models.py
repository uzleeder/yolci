"""Yölçi tables (docs/taxi-pilot-spec.md, section 10).

Money is whole soʻm (``BigInteger``); seat counts are small integers. Every status change of a
trip, booking, request, offer, payment or driver is also written to ``taxi_status_log``.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.models import Base, BigId, JSONType, TimestampMixin, User, UTCDateTime, utcnow

LOCATION_ID = 64  # same width as locations.id


class TelegramLogin(Base):
    """One sign-in attempt through the Telegram bot. Only the code's SHA-256 is stored."""

    __tablename__ = "taxi_telegram_logins"
    __table_args__ = (
        CheckConstraint(
            "status in ('pending','awaiting_contact','verified','consumed')", name="ck_tg_login_status"
        ),
        Index("ix_tg_login_telegram", "telegram_id"),
    )

    id: Mapped[int] = mapped_column(BigId, primary_key=True, autoincrement=True)
    code_hash: Mapped[str] = mapped_column(String(64), unique=True)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    telegram_id: Mapped[int | None] = mapped_column(BigInteger)
    phone: Mapped[str | None] = mapped_column(String(20))
    first_name: Mapped[str | None] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)


class DriverProfile(TimestampMixin, Base):
    __tablename__ = "taxi_driver_profiles"
    __table_args__ = (
        CheckConstraint(
            "status in ('draft','submitted','approved','rejected','suspended')", name="ck_driver_status"
        ),
        Index("ix_driver_status", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    full_name: Mapped[str] = mapped_column(String(120))
    service_region: Mapped[str | None] = mapped_column(String(80))  # Location.region the driver serves
    status: Mapped[str] = mapped_column(String(12), default="draft")
    status_reason: Mapped[str | None] = mapped_column(String(280))
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    user: Mapped[User] = relationship(foreign_keys=[user_id])
    vehicles: Mapped[list[Vehicle]] = relationship(back_populates="driver", cascade="all, delete-orphan")
    documents: Mapped[list[DriverDocument]] = relationship(
        back_populates="driver", cascade="all, delete-orphan"
    )


class Vehicle(TimestampMixin, Base):
    __tablename__ = "taxi_vehicles"
    __table_args__ = (
        CheckConstraint("seats between 1 and 8", name="ck_vehicle_seats"),
        CheckConstraint("category in ('economy','comfort','minivan')", name="ck_vehicle_category"),
        CheckConstraint("status in ('submitted','approved','rejected')", name="ck_vehicle_status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    driver_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_driver_profiles.id", ondelete="CASCADE"))
    make_model: Mapped[str] = mapped_column(String(60))
    color: Mapped[str] = mapped_column(String(30))
    plate: Mapped[str] = mapped_column(String(16), unique=True)  # upper-case, no spaces
    seats: Mapped[int] = mapped_column(Integer)
    category: Mapped[str] = mapped_column(String(10), default="economy", server_default="economy")
    year: Mapped[int | None] = mapped_column(Integer)
    # Approved by an admin; a changed car goes back to "submitted" (no trips until re-approved).
    status: Mapped[str] = mapped_column(String(10), default="submitted", server_default="submitted")
    status_reason: Mapped[str | None] = mapped_column(String(280))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())

    driver: Mapped[DriverProfile] = relationship(back_populates="vehicles")


class DriverDocument(Base):
    """A document photo. Never served publicly: only admins can open it, and each view is logged."""

    __tablename__ = "taxi_driver_documents"
    __table_args__ = (
        CheckConstraint(
            "kind in ('driving_licence','vehicle_registration','vehicle_photo',"
            "'driver_photo','taxi_licence','other')",
            name="ck_document_kind",
        ),
        CheckConstraint("status in ('submitted','accepted','rejected')", name="ck_document_status"),
        Index("ix_document_driver", "driver_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    driver_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_driver_profiles.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(24))
    content_type: Mapped[str] = mapped_column(String(16))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    expires_on: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(10), default="submitted")
    uploaded_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    driver: Mapped[DriverProfile] = relationship(back_populates="documents")


class PickupPoint(TimestampMixin, Base):
    __tablename__ = "taxi_pickup_points"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    location_id: Mapped[str] = mapped_column(String(LOCATION_ID), index=True)
    name: Mapped[str] = mapped_column(String(120))
    note: Mapped[str | None] = mapped_column(String(280))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())


class FareRule(TimestampMixin, Base):
    """Price bounds for a corridor. ``origin``/``destination`` are a location id or ``region:<name>``."""

    __tablename__ = "taxi_fare_rules"
    __table_args__ = (
        UniqueConstraint("origin", "destination", name="uq_fare_rule_corridor"),
        CheckConstraint("seat_min > 0 and seat_max >= seat_min", name="ck_fare_seat_bounds"),
        CheckConstraint("car_min > 0 and car_max >= car_min", name="ck_fare_car_bounds"),
        CheckConstraint("commission_percent between 0 and 50", name="ck_fare_commission"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    origin: Mapped[str] = mapped_column(String(LOCATION_ID + 8))
    destination: Mapped[str] = mapped_column(String(LOCATION_ID + 8))
    seat_min: Mapped[int] = mapped_column(BigInteger)
    seat_max: Mapped[int] = mapped_column(BigInteger)
    car_min: Mapped[int] = mapped_column(BigInteger)
    car_max: Mapped[int] = mapped_column(BigInteger)
    commission_percent: Mapped[int] = mapped_column(Integer, default=0)
    # Route switch: with YOLCI_TAXI_ROUTES_RESTRICTED, only enabled corridors take trips and requests.
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())


class Trip(TimestampMixin, Base):
    __tablename__ = "taxi_trips"
    __table_args__ = (
        CheckConstraint(
            "status in ('draft','published','full','boarding','in_progress','completed','cancelled')",
            name="ck_trip_status",
        ),
        CheckConstraint("seats_total between 1 and 8", name="ck_trip_seats"),
        CheckConstraint("seats_free between 0 and seats_total", name="ck_trip_seats_free"),
        CheckConstraint("women_seats between 0 and seats_total", name="ck_trip_women_seats"),
        CheckConstraint("women_free between 0 and women_seats", name="ck_trip_women_free"),
        CheckConstraint("seat_price > 0", name="ck_trip_price"),
        CheckConstraint(
            "(fills_when_full = 0 and latest_at is null) or (fills_when_full = 1 and latest_at is not null)",
            name="ck_trip_cutoff",
        ),
        CheckConstraint("latest_at is null or latest_at >= departs_at", name="ck_trip_cutoff_order"),
        Index("ix_trip_route_time", "origin_id", "destination_id", "departs_at"),
        Index("ix_trip_driver", "driver_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    driver_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_driver_profiles.id", ondelete="CASCADE"))
    vehicle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_vehicles.id", ondelete="RESTRICT"))
    origin_id: Mapped[str] = mapped_column(String(LOCATION_ID))
    destination_id: Mapped[str] = mapped_column(String(LOCATION_ID))
    pickup_point_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("taxi_pickup_points.id", ondelete="SET NULL")
    )
    pickup_note: Mapped[str | None] = mapped_column(String(280))
    departs_at: Mapped[datetime] = mapped_column(UTCDateTime)
    seats_total: Mapped[int] = mapped_column(Integer)
    seats_free: Mapped[int] = mapped_column(Integer)
    # Seats the driver keeps for women passengers, and how many of those are still open. They are
    # part of seats_total and seats_free, not extra: a car with four seats and one women's seat has
    # three that anybody may take. Nothing here verifies who a passenger is; the seat is a promise
    # the driver makes about who will be sitting there, which is how it already works at the rank.
    women_seats: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    women_free: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    seat_price: Mapped[int] = mapped_column(BigInteger)
    # A car that waits for the last seat. ``departs_at`` is then the earliest it will leave and
    # ``latest_at`` the hour it goes anyway -- the cutoff the pilot document says a passenger
    # must see before booking, so nobody buys a seat in a car that may never move. A fixed
    # departure leaves ``latest_at`` empty and goes at ``departs_at`` whether it filled or not.
    fills_when_full: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("0"))
    latest_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    whole_car: Mapped[bool] = mapped_column(Boolean, default=False)  # created from a whole-car request
    note: Mapped[str | None] = mapped_column(String(280))
    status: Mapped[str] = mapped_column(String(12), default="published")

    driver: Mapped[DriverProfile] = relationship()
    vehicle: Mapped[Vehicle] = relationship()
    pickup_point: Mapped[PickupPoint | None] = relationship()


def seat_labels(total: int) -> list[str]:
    """The seats of a car, named the way people name them when they point at one.

    A1 is beside the driver; the rows behind it are B, C and D, three across. A four-seat Nexia
    is A1, B1, B2, B3, which is why the pilot document can say "Aziza holds B1 and B2" and mean a
    pair on the back seat. Nothing here describes a real car's geometry -- an eight-seat Damas
    does not seat three abreast in row D -- but it names every seat once, in the order people
    fill them, which is what a seat map needs.
    """
    out = ["A1"]
    for row in "BCD":
        for n in (1, 2, 3):
            if len(out) >= total:
                return out[:total]
            out.append(f"{row}{n}")
    return out[:total]


class TripSeat(Base):
    """One seat of one trip, and who holds it.

    Seat identity lives here and nowhere else. ``Trip.seats_free`` still counts how many are
    open, because every search and every published listing reads that counter and it is already
    the thing two concurrent bookings race over; this table answers the different question of
    *which* seat, so the driver's list can say B1 and B2 rather than "two seats". The two are
    written in one transaction and a test asserts they agree.

    ``booking_id`` is the whole state: a seat with a booking is taken, a seat without one is for
    sale. A booking that is only held still owns its seats -- that is what a hold is -- and when
    the hold runs out the booking expires and the seats come back.
    """

    __tablename__ = "taxi_trip_seats"
    __table_args__ = (
        UniqueConstraint("trip_id", "label", name="uq_trip_seat_label"),
        Index("ix_trip_seat_booking", "booking_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    trip_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_trips.id", ondelete="CASCADE"))
    label: Mapped[str] = mapped_column(String(3))
    # Part of the driver's women-only block. Taken from the back of the car, because that is
    # where the seats are kept in practice; the driver sets a count, not a seating plan.
    for_women: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("0"))
    booking_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("taxi_bookings.id", ondelete="SET NULL")
    )


class RideRequest(TimestampMixin, Base):
    __tablename__ = "taxi_ride_requests"
    __table_args__ = (
        CheckConstraint("status in ('open','accepted','expired','cancelled')", name="ck_request_status"),
        CheckConstraint("seats between 1 and 8", name="ck_request_seats"),
        Index("ix_request_route", "origin_id", "destination_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    passenger_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    origin_id: Mapped[str] = mapped_column(String(LOCATION_ID))
    destination_id: Mapped[str] = mapped_column(String(LOCATION_ID))
    earliest_at: Mapped[datetime] = mapped_column(UTCDateTime)
    latest_at: Mapped[datetime] = mapped_column(UTCDateTime)
    seats: Mapped[int] = mapped_column(Integer)
    whole_car: Mapped[bool] = mapped_column(Boolean, default=False)
    wanted_price: Mapped[int | None] = mapped_column(BigInteger)  # for the whole request
    note: Mapped[str | None] = mapped_column(String(280))
    status: Mapped[str] = mapped_column(String(10), default="open")

    passenger: Mapped[User] = relationship()
    offers: Mapped[list[Offer]] = relationship(back_populates="request", cascade="all, delete-orphan")


class Offer(TimestampMixin, Base):
    __tablename__ = "taxi_offers"
    __table_args__ = (
        CheckConstraint(
            "status in ('sent','accepted','declined','expired','withdrawn')", name="ck_offer_status"
        ),
        CheckConstraint("price > 0", name="ck_offer_price"),
        UniqueConstraint("request_id", "driver_id", name="uq_offer_per_driver"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_ride_requests.id", ondelete="CASCADE"))
    driver_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_driver_profiles.id", ondelete="CASCADE"))
    vehicle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_vehicles.id", ondelete="RESTRICT"))
    price: Mapped[int] = mapped_column(BigInteger)  # for the whole request
    departs_at: Mapped[datetime] = mapped_column(UTCDateTime)
    note: Mapped[str | None] = mapped_column(String(280))
    status: Mapped[str] = mapped_column(String(10), default="sent")
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)

    request: Mapped[RideRequest] = relationship(back_populates="offers")
    driver: Mapped[DriverProfile] = relationship()
    vehicle: Mapped[Vehicle] = relationship()


BOOKING_STATUSES = (
    # The seats are the passenger's while they read the fare and the pickup point, and nobody
    # else's. A hold that is not confirmed in time expires and the seats go back on sale.
    "held",
    "pending",  # waiting for the driver
    "awaiting_payment",
    "confirmed",
    "completed",
    "rejected",
    "expired",
    "cancelled_by_passenger",
    "cancelled_by_driver",
    "no_show",
)


class Booking(TimestampMixin, Base):
    __tablename__ = "taxi_bookings"
    __table_args__ = (
        CheckConstraint(f"status in {BOOKING_STATUSES!r}", name="ck_booking_status"),
        CheckConstraint("seats between 1 and 8", name="ck_booking_seats"),
        CheckConstraint("source in ('trip','request')", name="ck_booking_source"),
        CheckConstraint("payment_method in ('cash','test','click','uzum','wallet')", name="ck_booking_pay"),
        Index("ix_booking_passenger", "passenger_id"),
        Index("ix_booking_trip", "trip_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    passenger_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    trip_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_trips.id", ondelete="CASCADE"))
    source: Mapped[str] = mapped_column(String(8))
    seats: Mapped[int] = mapped_column(Integer)
    # Taken from the trip's women-only seats. Set by the passenger when they book; it tells the
    # driver who to expect in that seat, and it is what keeps the block from being used up by
    # everybody else.
    for_women: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("0"))
    price: Mapped[int] = mapped_column(BigInteger)  # the driver's fare for these seats
    commission: Mapped[int] = mapped_column(BigInteger, default=0)  # Yölçi's fee, shown before booking
    payment_method: Mapped[str] = mapped_column(String(8), default="cash")
    status: Mapped[str] = mapped_column(String(24), default="pending")
    status_reason: Mapped[str | None] = mapped_column(String(280))
    # While held: when the seats go back on sale. While pending: when the driver's time runs out.
    respond_by: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # What the passenger shows at the pickup point and the driver reads off their list. Six
    # digits, one booking, however many seats: the spec checks the booking in, not each seat.
    # It is not a secret worth protecting -- it tells a driver that this is the right person,
    # and nothing it unlocks is worth more than the seat itself.
    boarding_code: Mapped[str | None] = mapped_column(String(6))
    boarded_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    passenger: Mapped[User] = relationship()
    trip: Mapped[Trip] = relationship()

    @property
    def total(self) -> int:
        return self.price + self.commission


class Payment(TimestampMixin, Base):
    __tablename__ = "taxi_payments"
    __table_args__ = (
        CheckConstraint(
            "status in ('created','pending','paid','failed','refunded','partially_refunded')",
            name="ck_payment_status",
        ),
        CheckConstraint("amount > 0", name="ck_payment_amount"),
        UniqueConstraint("method", "external_id", name="uq_payment_external"),
        Index("ix_payment_booking", "booking_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    booking_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_bookings.id", ondelete="RESTRICT"))
    method: Mapped[str] = mapped_column(String(8))
    amount: Mapped[int] = mapped_column(BigInteger)
    refunded_amount: Mapped[int] = mapped_column(BigInteger, default=0)
    status: Mapped[str] = mapped_column(String(20), default="created")
    external_id: Mapped[str | None] = mapped_column(String(64))
    paid_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    booking: Mapped[Booking] = relationship()


class PaymentCard(TimestampMixin, Base):
    """A card a passenger has told us they mean to pay with.

    **No card number is stored here, and none is ever sent to this server.** The app keeps the
    digits long enough to check them and to read off the brand and the last four, and sends only
    those. There is no column for a PAN and no column for a CVV, because there is nowhere in Yölçi
    that either could be used: the pilot takes cash in the car, and when a card really can be
    charged it will be charged by the payment provider, who holds the card and gives us a token
    (docs/taxi-pilot-spec.md, sections 1 and 9). Section 15 of the specification says never store
    raw card information, and the absence of the columns is how that is kept rather than a promise
    in a comment.

    So this row is a statement of intent -- "this is how I want to pay" -- and the screens say so.
    """

    __tablename__ = "taxi_payment_cards"
    __table_args__ = (
        CheckConstraint("length(last4) = 4", name="ck_card_last4"),
        CheckConstraint("expires_month between 1 and 12", name="ck_card_month"),
        CheckConstraint("expires_year between 2000 and 2100", name="ck_card_year"),
        CheckConstraint(
            "brand in ('humo','uzcard','visa','mastercard','mir','other')", name="ck_card_brand"
        ),
        Index("ix_card_user", "user_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    brand: Mapped[str] = mapped_column(String(10))
    last4: Mapped[str] = mapped_column(String(4))
    expires_month: Mapped[int] = mapped_column(Integer)
    expires_year: Mapped[int] = mapped_column(Integer)
    holder: Mapped[str | None] = mapped_column(String(60))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)


class PaymentEvent(Base):
    """Every message a payment system sent us, verified or not (for disputes and debugging)."""

    __tablename__ = "taxi_payment_events"

    id: Mapped[int] = mapped_column(BigId, primary_key=True, autoincrement=True)
    payment_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("taxi_payments.id", ondelete="SET NULL"))
    method: Mapped[str] = mapped_column(String(8))
    verified: Mapped[bool] = mapped_column(Boolean)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONType)
    received_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Rating(Base):
    __tablename__ = "taxi_ratings"
    __table_args__ = (
        UniqueConstraint("booking_id", "author_id", name="uq_rating_per_author"),
        CheckConstraint("stars between 1 and 5", name="ck_rating_stars"),
        Index("ix_rating_subject", "subject_id"),
    )

    id: Mapped[int] = mapped_column(BigId, primary_key=True, autoincrement=True)
    booking_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_bookings.id", ondelete="CASCADE"))
    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    subject_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    stars: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Complaint(TimestampMixin, Base):
    __tablename__ = "taxi_complaints"
    __table_args__ = (
        CheckConstraint("status in ('open','in_review','resolved','dismissed')", name="ck_complaint_status"),
        CheckConstraint(
            "kind in ('safety','no_show','price','behaviour','vehicle','payment','other')",
            name="ck_complaint_kind",
        ),
        Index("ix_complaint_status", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    booking_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("taxi_bookings.id", ondelete="CASCADE"))
    author_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(12))
    text: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="open")
    resolution: Mapped[str | None] = mapped_column(String(1000))
    assigned_to: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    handled_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


class StatusLog(Base):
    """Who changed what, when and why (trips, bookings, requests, offers, payments, drivers, documents)."""

    __tablename__ = "taxi_status_log"
    __table_args__ = (Index("ix_status_log_subject", "subject_type", "subject_id"),)

    id: Mapped[int] = mapped_column(BigId, primary_key=True, autoincrement=True)
    subject_type: Mapped[str] = mapped_column(String(16))
    subject_id: Mapped[str] = mapped_column(String(40))
    old_status: Mapped[str | None] = mapped_column(String(24))
    new_status: Mapped[str] = mapped_column(String(24))
    actor_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)  # None: the system (expiry) or a webhook
    reason: Mapped[str | None] = mapped_column(String(280))
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Notification(Base):
    """In-app inbox. Telegram delivery is recorded as the Bot API reports it: "sent" only after
    Telegram accepted the message; never "delivered" without a provider confirmation."""

    __tablename__ = "taxi_notifications"
    __table_args__ = (
        CheckConstraint(
            "telegram_status in ('queued','sent','failed','not_configured','no_telegram')",
            name="ck_notification_telegram",
        ),
        Index("ix_notification_user_created", "user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigId, primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(32))
    text: Mapped[str] = mapped_column(String(1000))
    telegram_status: Mapped[str] = mapped_column(String(16))
    sent_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    read_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class OtpCode(Base):
    """A one-time SMS sign-in code. Only a salted SHA-256 of the code is stored."""

    __tablename__ = "taxi_otp_codes"
    __table_args__ = (Index("ix_otp_phone_created", "phone", "created_at"),)

    id: Mapped[int] = mapped_column(BigId, primary_key=True, autoincrement=True)
    phone: Mapped[str] = mapped_column(String(20))
    salt: Mapped[str] = mapped_column(String(32))
    code_hash: Mapped[str] = mapped_column(String(64))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)
    used_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class StaffRole(TimestampMixin, Base):
    """One person's staff role and the regions it covers (app/taxi/access.py).

    A person has at most one live grant: ``revoked_at`` is set instead of deleting the row, so the
    history of who could do what, and who said so, stays readable. The phone numbers in
    ``YOLCI_TAXI_ADMIN_PHONES`` need no row; they are super admins by configuration.
    """

    __tablename__ = "taxi_staff_roles"
    __table_args__ = (
        CheckConstraint(
            "role in ('super_admin','platform_admin','regional_admin','district_operator',"
            "'verification_officer','support_agent')",
            name="ck_staff_role",
        ),
        Index("ix_staff_role_user", "user_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    role: Mapped[str] = mapped_column(String(24))
    # Scope entries: "region:<name>" or "place:<location id>". Empty = the whole platform, which
    # access.check_scope_entries allows only for super_admin and platform_admin.
    scope: Mapped[list[str]] = mapped_column(JSONType, default=list)
    granted_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    granted_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    revoked_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    note: Mapped[str | None] = mapped_column(String(280))

    user: Mapped[User] = relationship(foreign_keys=[user_id])


class AuditLog(Base):
    """What a staff member did, beyond the status changes in ``taxi_status_log``.

    ``taxi_status_log`` answers "how did this booking reach this status". This table answers
    "who changed this record, from what, to what, and why" for administrative actions such as
    editing a fare rule, refunding a payment or granting a role (specification section 17).
    Values are stored as JSON of the fields that actually changed; never document images,
    sign-in codes or session tokens.
    """

    __tablename__ = "taxi_audit_log"
    __table_args__ = (
        Index("ix_audit_entity", "entity_type", "entity_id"),
        Index("ix_audit_actor_at", "actor_id", "at"),
    )

    id: Mapped[int] = mapped_column(BigId, primary_key=True, autoincrement=True)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    actor_role: Mapped[str | None] = mapped_column(String(24))  # the role used, as it was then
    action: Mapped[str] = mapped_column(String(40))  # e.g. "payment.refund", "staff.grant"
    entity_type: Mapped[str] = mapped_column(String(24))
    entity_id: Mapped[str | None] = mapped_column(String(40))
    old_value: Mapped[dict[str, Any] | None] = mapped_column(JSONType)
    new_value: Mapped[dict[str, Any] | None] = mapped_column(JSONType)
    reason: Mapped[str | None] = mapped_column(String(280))
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
