"""Request and response bodies for /api/v1/stays."""

from __future__ import annotations

import uuid
from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.db import stay_models as t

Amenity = Literal[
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
]
StayStatus = Literal["requested", "confirmed", "declined", "cancelled", "completed", "expired"]


class RoomOut(BaseModel):
    id: uuid.UUID
    name: str
    price: int  # one night, in whole soʻm, set by the house
    capacity: int
    #: How many of this room are free for the dates asked about, or None when no dates were given.
    #: None means "we did not look", not "plenty": the screens must not read it as availability.
    free: int | None = None

    @classmethod
    def of(cls, room: t.Room, free: int | None = None) -> RoomOut:
        return cls(id=room.id, name=room.name, price=room.price, capacity=room.capacity, free=free)


class PropertyOut(BaseModel):
    id: uuid.UUID
    name: str
    area: str | None
    location_id: str
    about: str | None
    phone: str
    amenities: list[str]
    check_in_from: str | None
    check_out_by: str | None
    free_cancel_days: int | None
    photo_ids: list[uuid.UUID]
    #: The cheapest room that fits the party and is free for the dates. None when the house has
    #: nothing suitable -- never a guessed or placeholder figure.
    from_price: int | None
    #: The demo label, when this row is demo data. The app shows it; it is how a demo house is
    #: told apart from a real one.
    note: str | None

    @classmethod
    def of(cls, prop: t.Property, from_price: int | None = None) -> PropertyOut:
        return cls(
            id=prop.id,
            name=prop.name,
            area=prop.area,
            location_id=prop.location_id,
            about=prop.about,
            phone=prop.phone,
            amenities=[str(a) for a in (prop.amenities or [])],
            check_in_from=prop.check_in_from,
            check_out_by=prop.check_out_by,
            free_cancel_days=prop.free_cancel_days,
            photo_ids=[photo.id for photo in prop.photos],
            from_price=from_price,
            note=prop.note,
        )


class PropertyDetailOut(PropertyOut):
    rooms: list[RoomOut]


class StayIn(BaseModel):
    room_id: uuid.UUID
    from_date: date
    to_date: date
    guests: int = Field(ge=1, le=20)
    pay_method: Literal["cash", "card"] = "cash"
    #: Which saved card the guest means to use. Nothing is charged to it -- see the card tables.
    card_id: uuid.UUID | None = None
    note: str | None = Field(default=None, max_length=280)

    @field_validator("note")
    @classmethod
    def _tidy(cls, v: str | None) -> str | None:
        return (v or "").strip() or None


class StayOut(BaseModel):
    id: uuid.UUID
    status: StayStatus
    property_id: uuid.UUID
    property_name: str
    area: str | None
    phone: str
    room_name: str
    from_date: date
    to_date: date
    nights: int
    guests: int
    price: int  # per night
    total: int
    pay_method: str
    card_last4: str | None
    free_cancel_until: date | None
    note: str | None

    @classmethod
    def of(cls, stay: t.Stay, free_cancel_until: date | None) -> StayOut:
        prop = stay.room.property
        return cls(
            id=stay.id,
            status=stay.status,  # type: ignore[arg-type]
            property_id=prop.id,
            property_name=prop.name,
            area=prop.area,
            phone=prop.phone,
            room_name=stay.room.name,
            from_date=stay.from_date,
            to_date=stay.to_date,
            nights=stay.nights,
            guests=stay.guests,
            price=stay.price,
            total=stay.total,
            pay_method=stay.pay_method,
            card_last4=stay.card.last4 if stay.card else None,
            free_cancel_until=free_cancel_until,
            note=stay.note,
        )
