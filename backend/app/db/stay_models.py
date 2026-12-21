"""Places to stay, starting with the guesthouses along the Sangardak gorge.

A separate product from the rides, and deliberately a separate module: the taxi app must keep
working whether or not anybody ever enters a property (specification, rule 14), and a district
with no properties simply has no stays section.

What is not here is as deliberate as what is. There is no rating column, because a rating must
come from people who actually stayed and nobody has yet; there is no "instant booking", because
Yölçi has no contract with these houses and cannot promise a bed on their behalf; and there is no
price that Yölçi invents, because the host sets it. A guest asks, the host answers. That is what
these tables record.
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
    Uuid,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.models import Base, BigId, JSONType, TimestampMixin, UTCDateTime, utcnow

LOCATION_ID = 64

#: What a house can offer. A fixed list, because a free-text amenity cannot be searched on and
#: cannot be translated; anything else goes in ``about``.
AMENITIES = (
    "wifi",
    "breakfast",
    "parking",
    "hot_water",
    "heating",
    "kitchen",
    "riverside",
    "family_rooms",
    "halal_food",
    "tent_places",
)

#: A guest asks; the host answers; either may call it off. Nothing moves to ``confirmed`` without
#: the host, and nothing in Yölçi confirms on their behalf.
STAY_STATUSES = ("requested", "confirmed", "declined", "cancelled", "completed", "expired")

#: A request holds a room while the host decides. Without a hold two guests can be told yes for
#: the same bed; with one that never happens, so long as the hold is given back when it lapses.
HOLD_HOURS = 24


class Property(TimestampMixin, Base):
    """A guesthouse, hotel or yurt camp someone really runs.

    Every row is entered by an operator or by the host; none is seeded from a listing site or
    guessed from a map. ``note`` carries the demo label when the row is demo data, exactly as the
    rides do, so a demo house can never be mistaken for a real booking.
    """

    __tablename__ = "stay_properties"
    __table_args__ = (
        Index("ix_property_region", "region", "is_active"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    region: Mapped[str] = mapped_column(String(80))  # Location.region: the pilot serves one
    location_id: Mapped[str] = mapped_column(String(LOCATION_ID), index=True)  # the district
    area: Mapped[str | None] = mapped_column(String(80))  # "Sangardak", as people say where it is
    name: Mapped[str] = mapped_column(String(120))
    about: Mapped[str | None] = mapped_column(Text)
    phone: Mapped[str] = mapped_column(String(20))  # how a guest reaches the house
    amenities: Mapped[list[Any]] = mapped_column(JSONType, default=list)
    check_in_from: Mapped[str | None] = mapped_column(String(5))
    check_out_by: Mapped[str | None] = mapped_column(String(5))
    #: Days before arrival that the host lets a guest call off free of charge. None means the host
    #: has not told us, so the screens say nothing rather than promising a free cancellation.
    free_cancel_days: Mapped[int | None] = mapped_column(Integer)
    host_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    note: Mapped[str | None] = mapped_column(String(280))

    rooms: Mapped[list[Room]] = relationship(back_populates="property", cascade="all, delete-orphan")
    photos: Mapped[list[PropertyPhoto]] = relationship(
        back_populates="property", cascade="all, delete-orphan", order_by="PropertyPhoto.position"
    )


class PropertyPhoto(Base):
    """A photograph of the house, uploaded by whoever runs it.

    Stored the same way a driver's documents are. Yölçi ships no stock photography of places it has
    not seen: a house with no photograph shows no photograph.
    """

    __tablename__ = "stay_property_photos"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    property_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stay_properties.id", ondelete="CASCADE"))
    content_type: Mapped[str] = mapped_column(String(16))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    position: Mapped[int] = mapped_column(Integer, default=0)
    uploaded_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    property: Mapped[Property] = relationship(back_populates="photos")


class Room(TimestampMixin, Base):
    """One kind of room, and how many of it the house has.

    ``count`` is what makes availability real: two guests cannot both be told yes for the last
    room, because the count is what is checked against the nights they asked for.
    """

    __tablename__ = "stay_rooms"
    __table_args__ = (
        CheckConstraint("price > 0", name="ck_room_price"),
        CheckConstraint("capacity between 1 and 20", name="ck_room_capacity"),
        CheckConstraint("count > 0", name="ck_room_count"),
        Index("ix_room_property", "property_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    property_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stay_properties.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(80))
    price: Mapped[int] = mapped_column(BigInteger)  # whole soʻm for one night, set by the host
    capacity: Mapped[int] = mapped_column(Integer, default=2)
    count: Mapped[int] = mapped_column(Integer, default=1)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())

    property: Mapped[Property] = relationship(back_populates="rooms")


class Stay(TimestampMixin, Base):
    """A guest's request for a room, and what the host said back.

    ``price`` is copied from the room when the request is made, so a later change by the host
    cannot quietly alter what a guest was told. ``card_id`` is only a note of how the guest means
    to pay: nothing is charged here, by this product or any other.
    """

    __tablename__ = "stay_bookings"
    __table_args__ = (
        CheckConstraint(
            "status in ('requested','confirmed','declined','cancelled','completed','expired')",
            name="ck_stay_status",
        ),
        CheckConstraint("to_date > from_date", name="ck_stay_nights"),
        CheckConstraint("guests between 1 and 20", name="ck_stay_guests"),
        CheckConstraint("pay_method in ('cash','card')", name="ck_stay_pay"),
        Index("ix_stay_room_dates", "room_id", "from_date", "to_date"),
        Index("ix_stay_guest", "guest_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    room_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stay_rooms.id", ondelete="RESTRICT"))
    guest_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    from_date: Mapped[date] = mapped_column(Date)  # the night the guest arrives
    to_date: Mapped[date] = mapped_column(Date)  # the morning the guest leaves
    guests: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(12), default="requested")
    price: Mapped[int] = mapped_column(BigInteger)  # per night, as it stood when asked
    pay_method: Mapped[str] = mapped_column(String(8), default="cash")
    card_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("taxi_payment_cards.id", ondelete="SET NULL")
    )
    note: Mapped[str | None] = mapped_column(String(280))
    answered_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime)  # while the host has not answered

    room: Mapped[Room] = relationship()
    #: Named by the guest, charged by nobody. Resolved by class name so the stays tables
    #: keep no import of the taxi ones.
    card: Mapped[PaymentCard | None] = relationship("PaymentCard")  # noqa: F821

    @property
    def nights(self) -> int:
        return (self.to_date - self.from_date).days

    @property
    def total(self) -> int:
        return self.price * self.nights


class StayEvent(Base):
    """Every change of status, so a dispute has something to read."""

    __tablename__ = "stay_events"

    id: Mapped[int] = mapped_column(BigId, primary_key=True, autoincrement=True)
    stay_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stay_bookings.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(12))
    by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
