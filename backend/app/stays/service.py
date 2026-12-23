"""Places to stay: what is free, who asked, and what the host said.

The one piece of real arithmetic here is availability, and it is deliberately the boring kind:
a room type has a count, and a night is free if fewer than that many bookings already cover it.
No allocation model, no overbooking allowance, no yield management. A guesthouse above the
Sangardak river has four rooms; four is the number.

Nothing in this file confirms a booking. A guest asks and the host answers, because Yölçi has no
agreement with these houses that would let it promise a bed, and an app that says "booked" when
nobody has told the house is worse than one that says "asked".
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from app.core.config import Settings
from app.core.errors import NotFound, ValidationFailed
from app.db import models as m
from app.db import stay_models as t
from app.db import taxi_models as tx
from app.services.auth import Conflict, Forbidden

#: Nights a guest may ask for in one go. Longer than a fortnight is a conversation with the host,
#: not a form.
MAX_NIGHTS = 14
#: How far ahead the calendar goes. A year out, nobody knows their prices.
MAX_AHEAD_DAYS = 365
#: While a request waits, these statuses still hold the room.
HOLDING = ("requested", "confirmed")


@dataclass(frozen=True, slots=True)
class HostSummary:
    """What a host's first screen shows. Plain numbers: the route turns them into a response."""

    properties: int
    rooms: int
    awaiting: int
    arrivals_today: int
    requests: int
    requests_before: int
    confirmed_value: int
    confirmed_value_before: int
    rooms_let_tonight: int
    rooms_tonight: int
    daily: list[tuple[date, int]]


class StayService:
    def __init__(self, db: DbSession, settings: Settings, now: datetime) -> None:
        self.db = db
        self.s = settings
        self.now = now

    # ---- housekeeping --------------------------------------------------------------------

    def expire(self) -> None:
        """Give back the rooms held by requests the host never answered.

        Without this a guest who asked and was ignored keeps a room out of circulation for ever,
        which would make the availability figures a slow lie.
        """
        stale = self.db.scalars(
            select(t.Stay).where(t.Stay.status == "requested", t.Stay.expires_at < self.now)
        ).all()
        for stay in stale:
            self._set(stay, "expired", by=None)

    # ---- what a guest can see ------------------------------------------------------------

    def properties(
        self, *, frm: date | None = None, to: date | None = None, guests: int = 1
    ) -> list[tuple[t.Property, int | None]]:
        """Active houses in the regions the pilot serves, each with its cheapest free room.

        Region comes from configuration, never from the caller: a guest cannot ask for houses in
        a district Yölçi does not serve by passing its name (specification, section 18).

        Given dates, a house with nothing free for those nights is left out, and the price shown
        is the cheapest room that is actually free -- not the cheapest room the house owns, which
        would advertise a bed that cannot be had. Without dates the price is the cheapest room
        that takes the party, as a "from" figure.
        """
        houses = self.db.scalars(
            select(t.Property)
            .where(t.Property.is_active.is_(True), t.Property.region.in_(self.s.taxi_home_regions))
            .order_by(t.Property.name)
        ).all()
        out: list[tuple[t.Property, int | None]] = []
        for prop in houses:
            price = self.cheapest(prop, frm, to, guests)
            if frm is not None and price is None:
                continue  # nothing free for those nights
            out.append((prop, price))
        return out

    def cheapest(
        self, prop: t.Property, frm: date | None, to: date | None, guests: int = 1
    ) -> int | None:
        """The lowest nightly price among rooms that fit the party and, if dates were given, are free."""
        prices = [
            room.price
            for room in self.rooms(prop)
            if room.capacity >= guests and (frm is None or to is None or self.free(room, frm, to) > 0)
        ]
        return min(prices) if prices else None

    def property(self, property_id: uuid.UUID) -> t.Property:
        prop = self.db.get(t.Property, property_id)
        if prop is None or not prop.is_active or prop.region not in self.s.taxi_home_regions:
            raise NotFound("Property not found.")
        return prop

    def rooms(self, prop: t.Property) -> list[t.Room]:
        return [r for r in prop.rooms if r.is_active]

    def taken(self, room: t.Room, frm: date, to: date) -> int:
        """How many of this room type are already spoken for on any night between the dates."""
        overlapping = self.db.scalars(
            select(t.Stay).where(
                t.Stay.room_id == room.id,
                t.Stay.status.in_(HOLDING),
                t.Stay.from_date < to,
                t.Stay.to_date > frm,
            )
        ).all()
        if not overlapping:
            return 0
        # A room is only short if too many bookings cover the SAME night, so the busiest single
        # night is the answer -- not the number of bookings, which would refuse a guest arriving
        # the morning another leaves.
        nights = (frm + timedelta(days=n) for n in range((to - frm).days))
        return max(sum(1 for s in overlapping if s.from_date <= night < s.to_date) for night in nights)

    def free(self, room: t.Room, frm: date, to: date) -> int:
        return max(0, room.count - self.taken(room, frm, to))

    # ---- asking --------------------------------------------------------------------------

    def check_dates(self, frm: date, to: date) -> None:
        today = self.now.date()
        if to <= frm:
            raise ValidationFailed("The departure date must be after the arrival date.")
        if frm < today:
            raise ValidationFailed("That arrival date has passed.")
        if (to - frm).days > MAX_NIGHTS:
            raise ValidationFailed(f"Ask the house directly for more than {MAX_NIGHTS} nights.")
        if (frm - today).days > MAX_AHEAD_DAYS:
            raise ValidationFailed("That date is too far ahead.")

    def request(
        self,
        user: m.User,
        *,
        room_id: uuid.UUID,
        frm: date,
        to: date,
        guests: int,
        pay_method: str,
        card_id: uuid.UUID | None,
        note: str | None,
    ) -> t.Stay:
        room = self.db.get(t.Room, room_id)
        if room is None or not room.is_active:
            raise NotFound("Room not found.")
        self.property(room.property_id)  # the region check, and a 404 for a house switched off
        self.check_dates(frm, to)
        if guests > room.capacity:
            raise ValidationFailed(f"That room takes {room.capacity} guests.")
        if self.free(room, frm, to) < 1:
            raise Conflict("That room is taken for those nights.")
        if card_id is not None:
            card = self.db.get(tx.PaymentCard, card_id)
            if card is None or card.user_id != user.id:
                raise NotFound("Card not found.")
        stay = t.Stay(
            room_id=room.id,
            guest_id=user.id,
            from_date=frm,
            to_date=to,
            guests=guests,
            status="requested",
            price=room.price,  # kept, so a later price change cannot alter what the guest was told
            pay_method=pay_method,
            card_id=card_id,
            note=note,
            # Both stamps come from the injected clock, not from the database's own idea of
            # now. expires_at already did; created_at followed real time, so anything that
            # measured a window over it -- the host's figures, for one -- disagreed with the
            # rest of the service wherever the clock was not the wall clock.
            created_at=self.now,
            updated_at=self.now,
            expires_at=self.now + timedelta(hours=t.HOLD_HOURS),
        )
        self.db.add(stay)
        self.db.flush()
        self.db.add(t.StayEvent(stay_id=stay.id, status="requested", by_id=user.id))
        return stay

    def mine(self, user: m.User) -> list[t.Stay]:
        return list(
            self.db.scalars(
                select(t.Stay).where(t.Stay.guest_id == user.id).order_by(t.Stay.from_date.desc())
            )
        )

    def one(self, user: m.User, stay_id: uuid.UUID) -> t.Stay:
        stay = self.db.get(t.Stay, stay_id)
        if stay is None or stay.guest_id != user.id:
            raise NotFound("Booking not found.")
        return stay

    def cancel(self, user: m.User, stay_id: uuid.UUID) -> t.Stay:
        stay = self.one(user, stay_id)
        if stay.status not in ("requested", "confirmed"):
            raise Conflict("That booking is already finished.")
        self._set(stay, "cancelled", by=user.id)
        return stay

    def free_cancel_until(self, stay: t.Stay) -> date | None:
        """The last day a guest may call this off free, or None if the host has not said.

        An unanswered question is not a promise: when the host has set no policy the screens show
        nothing rather than a comforting default.
        """
        days = stay.room.property.free_cancel_days
        return None if days is None else stay.from_date - timedelta(days=days)

    # ---- answering, by the house ----------------------------------------------------------

    def host_of(self, user: m.User, prop: t.Property) -> None:
        if prop.host_id != user.id:
            raise Forbidden("That is not your property.")

    def for_host(self, user: m.User) -> list[t.Stay]:
        return list(
            self.db.scalars(
                select(t.Stay)
                .join(t.Room, t.Stay.room_id == t.Room.id)
                .join(t.Property, t.Room.property_id == t.Property.id)
                .where(t.Property.host_id == user.id)
                .order_by(t.Stay.from_date)
            )
        )

    def answer(self, user: m.User, stay_id: uuid.UUID, confirm: bool) -> t.Stay:
        stay = self.db.get(t.Stay, stay_id)
        if stay is None:
            raise NotFound("Booking not found.")
        self.host_of(user, stay.room.property)
        if stay.status != "requested":
            raise Conflict("That request has already been answered.")
        if confirm and self.free(stay.room, stay.from_date, stay.to_date) < 1:
            # The hold this request itself holds is counted, so this only fires if the room went
            # at the same moment -- better a clear refusal than two guests sent to one bed.
            raise Conflict("That room is taken for those nights.")
        self._set(stay, "confirmed" if confirm else "declined", by=user.id)
        stay.answered_at = self.now
        stay.expires_at = None
        return stay

    def _set(self, stay: t.Stay, status: str, by: uuid.UUID | None) -> None:
        stay.status = status
        self.db.add(t.StayEvent(stay_id=stay.id, status=status, by_id=by))
        self.db.flush()

    # ---- the house's own desk --------------------------------------------------------------

    def properties_of(self, user: m.User) -> list[t.Property]:
        """Every house this account runs, the switched-off ones included.

        A host who has taken a house off the app still needs to see it, or there would be no
        way back: the list is theirs, not the guest-facing catalogue.
        """
        return list(
            self.db.scalars(
                select(t.Property).where(t.Property.host_id == user.id).order_by(t.Property.name)
            )
        )

    def rooms_of(self, prop: t.Property) -> list[t.Room]:
        return list(
            self.db.scalars(
                select(t.Room).where(t.Room.property_id == prop.id).order_by(t.Room.price)
            )
        )

    def occupancy(self, props: list[t.Property], night: date) -> tuple[int, int]:
        """Rooms let and rooms owned, for one night.

        Owned counts every room of every house, switched off or not, because the host is
        looking at their own building and not at what the app happens to be offering.
        """
        owned = taken = 0
        for prop in props:
            for room in self.rooms_of(prop):
                owned += room.count
                taken += min(room.count, self.taken(room, night, night + timedelta(days=1)))
        return taken, owned

    def host_days(self, user: m.User, days: int) -> list[tuple[date, int]]:
        """Requests received per day, oldest first, including the days with none.

        The empty days are the point: a chart drawn only from the days that had a request
        would squeeze a quiet fortnight into a busy-looking line.
        """
        first = self.now.date() - timedelta(days=days - 1)
        rows = self.db.execute(
            select(func.date(t.Stay.created_at), func.count())
            .join(t.Room, t.Stay.room_id == t.Room.id)
            .join(t.Property, t.Room.property_id == t.Property.id)
            .where(t.Property.host_id == user.id, func.date(t.Stay.created_at) >= first.isoformat())
            .group_by(func.date(t.Stay.created_at))
        ).all()
        counted = {str(day): int(n) for day, n in rows}
        return [
            (first + timedelta(days=i), counted.get((first + timedelta(days=i)).isoformat(), 0))
            for i in range(days)
        ]

    def guests_of(self, stays: list[t.Stay]) -> dict[uuid.UUID, m.User]:
        """The guests behind a list of requests, in one query rather than one each."""
        ids = {stay.guest_id for stay in stays}
        if not ids:
            return {}
        return {u.id: u for u in self.db.scalars(select(m.User).where(m.User.id.in_(ids)))}

    def host_summary(self, user: m.User, days: int) -> HostSummary:
        """Counted, never estimated: what the host's first screen shows.

        The window is compared against the one immediately before it, so "up on last week"
        is arithmetic on two real numbers rather than a trend somebody invented.
        """
        props = self.properties_of(user)
        today = self.now.date()
        window = timedelta(days=days)
        stays = self.for_host(user)

        def asked_between(frm: date, to: date) -> list[t.Stay]:
            return [s for s in stays if frm <= s.created_at.date() < to]

        now_window = asked_between(today - window + timedelta(days=1), today + timedelta(days=1))
        prior = asked_between(today - window * 2 + timedelta(days=1), today - window + timedelta(days=1))

        def value(rows: list[t.Stay]) -> int:
            # Confirmed only. A request nobody has answered is not money, and a declined one
            # never was; counting either would make the figure a hope rather than a sum.
            return sum(s.total for s in rows if s.status in ("confirmed", "completed"))

        let, owned = self.occupancy(props, today)
        return HostSummary(
            properties=len(props),
            rooms=owned,
            awaiting=sum(1 for s in stays if s.status == "requested"),
            arrivals_today=sum(1 for s in stays if s.status == "confirmed" and s.from_date == today),
            requests=len(now_window),
            requests_before=len(prior),
            confirmed_value=value(now_window),
            confirmed_value_before=value(prior),
            rooms_let_tonight=let,
            rooms_tonight=owned,
            daily=self.host_days(user, days),
        )

    def counts(self) -> int:
        """How many houses the pilot has. Zero means the section is simply not offered."""
        return int(
            self.db.scalar(
                select(func.count())
                .select_from(t.Property)
                .where(t.Property.is_active.is_(True), t.Property.region.in_(self.s.taxi_home_regions))
            )
            or 0
        )
