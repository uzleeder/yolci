"""Taxi pilot business rules (docs/taxi-pilot-spec.md, sections 4–9).

One ``TaxiService`` per request, bound to that request's database transaction. Deadlines (a driver
who does not answer, an unpaid booking, an old offer or request) are applied lazily by ``expire``
at the start of every taxi request, so no background scheduler is needed on Vercel.
"""

from __future__ import annotations

import secrets
import uuid
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, or_, select, true, update
from sqlalchemy.orm import Session as DbSession

from app.core.config import Settings
from app.core.errors import NotFound, ValidationFailed
from app.db import models as m
from app.db import taxi_models as t
from app.services.auth import Conflict, Forbidden
from app.taxi.access import Role, Staff, check_scope_entries
from app.taxi.geography import PLACES, check_route, region_key
from app.taxi.payments import PaymentGateway
from app.taxi.telegram import Outbox
from app.text.uz import uz_out

REQUIRED_DOCUMENTS = ("driving_licence", "vehicle_registration", "driver_photo")
PRICE_FLOOR, PRICE_CEILING = 1_000, 10_000_000  # soʻm; sanity bounds when no fare rule applies
# Every state in which a booking is holding seats. "held" is in it: a hold is exactly that, and
# a trip being cancelled under somebody mid-choice has to let go of their seats too.
ACTIVE_BOOKINGS = ("held", "pending", "awaiting_payment", "confirmed")


def som(amount: int) -> str:
    return f"{amount:,}".replace(",", " ")


@dataclass(frozen=True, slots=True)
class Bounds:
    seat_min: int
    seat_max: int
    car_min: int
    car_max: int
    commission_percent: int


class TaxiService:
    def __init__(
        self,
        db: DbSession,
        settings: Settings,
        now: datetime,
        gateways: dict[str, PaymentGateway] | None = None,
    ) -> None:
        self.db = db
        self.s = settings
        self.now = now
        self.tz = ZoneInfo(settings.market_timezone)
        self.gateways = gateways or {}
        self.outbox = Outbox()

    # --- helpers ---------------------------------------------------------------------------
    def _log(
        self, kind: str, subject_id: object, old: str | None, new: str, actor: m.User | None, reason=None
    ):
        self.db.add(
            t.StatusLog(
                subject_type=kind,
                subject_id=str(subject_id),
                old_status=old,
                new_status=new,
                actor_id=actor.id if actor else None,
                reason=(reason or None) and reason[:280],
                at=self.now,
            )
        )

    def _set(self, obj, kind: str, new: str, actor: m.User | None, reason: str | None = None) -> None:
        old = obj.status
        obj.status = new
        self._log(kind, obj.id, old, new, actor, reason)

    def _all(self, stmt) -> list:
        return list(self.db.scalars(stmt))  # materialised: the loop body may write

    def _notify(self, user: m.User | None, text: str, kind: str = "update") -> None:
        """In-app inbox row, plus a Telegram message when the person has linked Telegram."""
        if user is None:
            return
        row = t.Notification(
            user_id=user.id,
            kind=kind,
            text=uz_out(text)[:1000],
            telegram_status="queued" if user.telegram_id else "no_telegram",
            created_at=self.now,
        )
        self.db.add(row)
        self.db.flush()
        self.outbox.add(user.telegram_id, text, notification_id=row.id)

    def _when(self, trip: t.Trip, time: bool = True) -> str:
        route = self._route(trip.origin_id, trip.destination_id)
        return f"{route}, {self._local(trip.departs_at)}" if time else route

    def _local(self, at: datetime) -> str:
        return at.astimezone(self.tz).strftime("%d.%m %H:%M")

    @staticmethod
    def _route(origin_id: str, destination_id: str) -> str:
        o, d = PLACES.get(origin_id), PLACES.get(destination_id)
        return f"{o.name if o else origin_id} → {d.name if d else destination_id}"

    def online_methods(self) -> list[str]:
        return sorted(self.gateways)

    def _payment_method(self, wanted: str | None) -> str:
        """Cash is always a choice. An online method is one only when it is switched on.

        Cash is what the pilot runs on and what the app offers first, so turning a gateway on
        must not take it away: before this, enabling the sandbox made every cash booking fail
        with "Choose a payment method", and the first button on the screen did nothing.
        """
        if wanted in (None, "cash"):
            return "cash"
        methods = self.online_methods()
        if not methods:
            raise ValidationFailed("Online payment is not available yet; pay the driver in cash.")
        if wanted not in methods:
            raise ValidationFailed(
                "Choose a payment method.",
                details=[{"field": "payment_method", "message": "One of: " + ", ".join(methods)}],
            )
        return wanted

    def _check_departure(self, at: datetime, field: str = "departs_at") -> None:
        if at.tzinfo is None:
            raise ValidationFailed(
                "Give the time with its time zone.", details=[{"field": field, "message": "No zone."}]
            )
        if at < self.now + timedelta(minutes=15):
            raise ValidationFailed(
                "Departure must be at least 15 minutes from now.",
                details=[{"field": field, "message": "Too soon."}],
            )
        if at > self.now + timedelta(days=self.s.taxi_max_days_ahead):
            raise ValidationFailed(
                f"Departure can be at most {self.s.taxi_max_days_ahead} days ahead.",
                details=[{"field": field, "message": "Too far ahead."}],
            )

    # --- fare rules ------------------------------------------------------------------------
    def bounds(self, origin_id: str, destination_id: str) -> Bounds | None:
        """The most specific fare rule: place→place, place→region, region→place, region→region."""
        o, d = PLACES[origin_id], PLACES[destination_id]
        keys = [(o.id, d.id), (o.id, region_key(d)), (region_key(o), d.id), (region_key(o), region_key(d))]
        rules = {
            (r.origin, r.destination): r
            for r in self._all(
                select(t.FareRule).where(
                    t.FareRule.origin.in_({k[0] for k in keys}),
                    t.FareRule.destination.in_({k[1] for k in keys}),
                    t.FareRule.enabled.is_(True),
                )
            )
        }
        for key in keys:
            if r := rules.get(key):
                return Bounds(r.seat_min, r.seat_max, r.car_min, r.car_max, r.commission_percent)
        return None

    def _check_price(
        self, origin_id: str, destination_id: str, price: int, seats: int, whole_car: bool
    ) -> int:
        """Validate the driver's price and return the commission percent for the corridor."""
        b = self.bounds(origin_id, destination_id)
        if b is None:
            low, high, percent = PRICE_FLOOR, PRICE_CEILING, self.s.taxi_commission_percent
        elif whole_car:
            low, high, percent = b.car_min, b.car_max, b.commission_percent
        else:
            low, high, percent = b.seat_min * seats, b.seat_max * seats, b.commission_percent
        if not low <= price <= high:
            raise ValidationFailed(
                f"The price must be between {som(low)} and {som(high)} soʻm for this route.",
                details=[{"field": "price", "message": "Outside the allowed range."}],
            )
        return percent

    def _check_route_open(self, origin_id: str, destination_id: str) -> None:
        """With YOLCI_TAXI_ROUTES_RESTRICTED, only corridors an admin has enabled are open."""
        if self.s.taxi_routes_restricted and self.bounds(origin_id, destination_id) is None:
            raise ValidationFailed(
                "This route is not open in the pilot yet.",
                details=[{"field": "destination_id", "message": "Route not open."}],
            )

    @staticmethod
    def _commission(price: int, percent: int) -> int:
        return (price * percent + 50) // 100  # whole soʻm, rounded half up

    # --- deadlines -------------------------------------------------------------------------
    def expire(self) -> None:
        now = self.now
        for b in self._all(
            select(t.Booking).where(
                t.Booking.status.in_(("held", "pending", "awaiting_payment")),
                t.Booking.respond_by < now,
            )
        ):
            held = b.status == "held"
            waiting_driver = b.status == "pending"
            self._set(
                b,
                "booking",
                "expired",
                None,
                "hold ran out"
                if held
                else ("driver did not answer" if waiting_driver else "not paid in time"),
            )
            self._release(b)
            for p in self._all(
                select(t.Payment).where(
                    t.Payment.booking_id == b.id, t.Payment.status.in_(("created", "pending"))
                )
            ):
                self._set(p, "payment", "failed", None, "booking expired")
            if held:
                pass  # nothing was promised and nobody was told: there is nothing to undo
            elif waiting_driver:
                self._notify(
                    b.passenger,
                    f"Haydovchi javob bermadi: {self._when(b.trip, time=False)} band qilish bekor boʻldi.",
                    kind="booking_expired",
                )
            else:
                self._notify(
                    b.passenger, "Toʻlov vaqtida qilinmadi, band qilish bekor boʻldi.", kind="payment_expired"
                )
        for trip in self._all(
            select(t.Trip).where(
                t.Trip.status.in_(("published", "full")),
                t.Trip.fills_when_full == true(),
                t.Trip.latest_at.is_not(None),
                t.Trip.latest_at < now,
            )
        ):
            # Past the cutoff the car is the driver's decision, not the system's: they leave
            # with whoever booked, or they cancel. All the sweep does is stop selling seats and
            # say so. An hour later, with the driver still silent, it cancels rather than leave
            # passengers waiting at a pickup point for a car nobody has spoken for.
            if now < trip.latest_at + timedelta(hours=1):
                if trip.status == "published":
                    self._set(trip, "trip", "full", None, "past its latest departure")
                    self._notify(
                        trip.driver.user,
                        f"Oxirgi joʻnash vaqti oʻtdi: {self._when(trip)}. Bor yoʻlovchilar bilan "
                        "joʻnang yoki safarni bekor qiling.",
                        kind="trip_cutoff",
                    )
                continue
            self.cancel_trip(None, trip, "the driver did not leave by the latest departure")
        for o in self._all(select(t.Offer).where(t.Offer.status == "sent", t.Offer.expires_at < now)):
            self._set(o, "offer", "expired", None)
        for r in self._all(
            select(t.RideRequest).where(t.RideRequest.status == "open", t.RideRequest.latest_at < now)
        ):
            self._set(r, "request", "expired", None)
            for o in r.offers:
                if o.status == "sent":
                    self._set(o, "offer", "expired", None, "request expired")
        self.db.flush()

    def _make_seats(self, trip: t.Trip) -> None:
        """Draw the car's seat map the moment the trip exists, so seats have names from the start.

        The women's block is taken from the back of the car. The driver sets a count, not a
        seating plan, and the back is where those seats are kept in practice.
        """
        labels = t.seat_labels(trip.seats_total)
        women_from = len(labels) - trip.women_seats
        self.db.add_all(
            t.TripSeat(trip_id=trip.id, label=label, for_women=i >= women_from)
            for i, label in enumerate(labels)
        )
        self.db.flush()

    def seat_map(self, trip: t.Trip) -> list[t.TripSeat]:
        return self._all(
            select(t.TripSeat).where(t.TripSeat.trip_id == trip.id).order_by(t.TripSeat.label)
        )

    def _take_seats(self, trip: t.Trip, labels: list[str], booking: t.Booking) -> None:
        """Assign named seats to a booking: all of them, or none.

        One UPDATE, so two passengers reaching for the same seat cannot both get it -- the second
        one's row count comes back short and the whole request is rolled back. "If either seat is
        taken, reject the entire pair", as the pilot document puts it, falls out of that: the
        passenger is told to look again rather than quietly given one seat of the two.
        """
        if len(set(labels)) != len(labels):
            raise ValidationFailed("The same seat twice.")
        taken = self.db.execute(
            update(t.TripSeat)
            .where(
                t.TripSeat.trip_id == trip.id,
                t.TripSeat.label.in_(labels),
                t.TripSeat.booking_id.is_(None),
                t.TripSeat.for_women == booking.for_women,
            )
            .values(booking_id=booking.id)
            .execution_options(synchronize_session=False)
        ).rowcount
        if taken != len(labels):
            raise Conflict("Someone took one of those seats. Choose again from the seat map.")

    def _free_seats(self, b: t.Booking) -> None:
        self.db.execute(
            update(t.TripSeat)
            .where(t.TripSeat.booking_id == b.id)
            .values(booking_id=None)
            .execution_options(synchronize_session=False)
        )

    def seats_of(self, b: t.Booking) -> list[str]:
        return sorted(
            self.db.scalars(select(t.TripSeat.label).where(t.TripSeat.booking_id == b.id)).all()
        )

    def _hold(self, trip: t.Trip, seats: int, *, for_women: bool = False) -> None:
        """Take seats atomically: two passengers can never get the same seat.

        A women's seat comes out of that block as well as out of the general count. Everybody else
        has to leave the block alone, so the condition for an ordinary booking is the free seats
        that are *not* reserved. Both run as one UPDATE, so the rule holds under a race too.
        """
        if for_women:
            enough = t.Trip.women_free >= seats
            values = {"seats_free": t.Trip.seats_free - seats, "women_free": t.Trip.women_free - seats}
        else:
            enough = t.Trip.seats_free - t.Trip.women_free >= seats
            values = {"seats_free": t.Trip.seats_free - seats}
        taken = self.db.execute(
            update(t.Trip)
            .where(
                t.Trip.id == trip.id,
                t.Trip.status == "published",
                t.Trip.seats_free >= seats,
                enough,
                t.Trip.departs_at > self.now,
            )
            .values(**values)
            .execution_options(synchronize_session=False)
        ).rowcount
        if taken != 1:
            if for_women:
                raise Conflict("No free seats for women on this trip.")
            raise Conflict("Not enough free seats on this trip.")
        self.db.refresh(trip)
        if trip.seats_free == 0:
            self._set(trip, "trip", "full", None)

    def _release(self, b: t.Booking) -> None:
        trip = b.trip
        self._free_seats(b)
        if trip.whole_car:  # a private trip made from a request: nobody else can take the seats
            if trip.status in ("published", "full"):
                self._set(trip, "trip", "cancelled", None, "its only booking ended")
            return
        back: dict[str, object] = {"seats_free": t.Trip.seats_free + b.seats}
        if b.for_women:
            back["women_free"] = t.Trip.women_free + b.seats
        self.db.execute(
            update(t.Trip)
            .where(t.Trip.id == trip.id)
            .values(**back)
            .execution_options(synchronize_session=False)
        )
        self.db.refresh(trip)
        if trip.status == "full" and trip.seats_free > 0:
            self._set(trip, "trip", "published", None)

    # --- drivers ---------------------------------------------------------------------------
    def driver_of(self, user: m.User) -> t.DriverProfile | None:
        return self.db.scalar(select(t.DriverProfile).where(t.DriverProfile.user_id == user.id))

    def approved_driver(self, user: m.User) -> t.DriverProfile:
        d = self.driver_of(user)
        if d is None or d.status != "approved":
            raise Forbidden("Only drivers approved by Yölçi can do this.")
        return d

    def save_profile(
        self, user: m.User, full_name: str, vehicle: dict | None, service_region: str | None = None
    ) -> t.DriverProfile:
        """Save who the driver is, and their car if they have given it yet.

        The sign-up is three screens -- who you are, your documents, your car -- so the first of
        them has to be saveable on its own. ``submit_for_review`` still refuses a profile with no
        car, which is where that requirement belongs: a driver may fill the form in any order,
        but nobody is reviewed without a vehicle.
        """
        d = self.driver_of(user)
        if d is None:
            d = t.DriverProfile(user_id=user.id, full_name=full_name, status="draft")
            self.db.add(d)
            self.db.flush()
            self._log("driver", d.id, None, "draft", user)
        elif d.status == "suspended":
            raise Forbidden("This driver profile is suspended. Contact Yölçi.")
        d.full_name = full_name
        if service_region and not any(p.region == service_region for p in PLACES.values()):
            raise ValidationFailed(
                "Unknown region.",
                details=[{"field": "service_region", "message": "Choose a region from the list."}],
            )
        d.service_region = service_region
        if vehicle is None:
            self.db.flush()
            return d
        plate = "".join(vehicle["plate"].split()).upper()
        clash = self.db.scalar(select(t.Vehicle).where(t.Vehicle.plate == plate))
        if clash is not None and clash.driver_id != d.id:
            raise Conflict(
                "This car is registered to another driver.",
                details=[{"field": "plate", "message": "Already registered."}],
            )
        car = next((v for v in d.vehicles if v.is_active), None)
        if car is None:
            car = t.Vehicle(driver=d, plate=plate, make_model="", color="", seats=1)
            self.db.add(car)
        category = vehicle.get("category") or "economy"
        year = vehicle.get("year")
        changed = (car.plate, car.make_model, car.color, car.seats, car.category, car.year) != (
            plate,
            vehicle["make_model"],
            vehicle["color"],
            vehicle["seats"],
            category,
            year,
        )
        car.category, car.year = category, year
        if changed and car.status != "submitted":
            old = car.status
            car.status, car.status_reason = "submitted", None
            self._log("vehicle", car.id or "new", old, "submitted", user, "details changed")
        car.plate, car.make_model, car.color, car.seats = (
            plate,
            vehicle["make_model"],
            vehicle["color"],
            vehicle["seats"],
        )
        if d.status == "approved" and changed:
            self._set(d, "driver", "submitted", user, "vehicle changed: needs a new review")
        self.db.flush()
        return d

    def add_document(
        self, user: m.User, kind: str, content_type: str, data: bytes, expires_on: date | None
    ) -> t.DriverDocument:
        d = self.driver_of(user)
        if d is None:
            raise ValidationFailed("Fill in your driver profile first.")
        if d.status == "suspended":
            raise Forbidden("This driver profile is suspended. Contact Yölçi.")
        if expires_on is not None and expires_on <= self.now.astimezone(self.tz).date():
            raise ValidationFailed(
                "This document has expired.", details=[{"field": "expires_on", "message": "Expired."}]
            )
        for old in [doc for doc in d.documents if doc.kind == kind]:
            self.db.delete(old)  # one current photo per kind
        doc = t.DriverDocument(
            driver=d,
            kind=kind,
            content_type=content_type,
            data=data,
            expires_on=expires_on,
            uploaded_at=self.now,
        )
        self.db.add(doc)
        if d.status == "approved":
            self._set(d, "driver", "submitted", user, f"new {kind}: needs a new review")
        self.db.flush()
        return doc

    def submit_profile(self, user: m.User) -> t.DriverProfile:
        d = self.driver_of(user)
        if d is None:
            raise ValidationFailed("Fill in your driver profile first.")
        if d.status not in ("draft", "rejected"):
            raise Conflict("This profile is already submitted.")
        have = {doc.kind for doc in d.documents}
        missing = [k for k in REQUIRED_DOCUMENTS if k not in have]
        if missing or not any(v.is_active for v in d.vehicles):
            raise ValidationFailed(
                "Some required items are missing.",
                details=[{"field": k, "message": "Required."} for k in missing]
                + (
                    []
                    if any(v.is_active for v in d.vehicles)
                    else [{"field": "vehicle", "message": "Required."}]
                ),
            )
        self._set(d, "driver", "submitted", user)
        for admin in self._all(select(m.User).where(m.User.is_admin.is_(True))):
            self._notify(
                admin, f"Yangi haydovchi tekshiruvga yubordi: {d.full_name}.", kind="driver_application"
            )
        return d

    # --- trips (mode A) -----------------------------------------------------------------------
    def create_trip(
        self,
        user: m.User,
        *,
        origin_id: str,
        destination_id: str,
        departs_at: datetime,
        seats: int,
        seat_price: int,
        women_seats: int = 0,
        fills_when_full: bool = False,
        latest_at: datetime | None = None,
        pickup_point_id: uuid.UUID | None,
        pickup_note: str | None,
        note: str | None,
        publish: bool = True,
    ) -> t.Trip:
        d = self.approved_driver(user)
        check_route(origin_id, destination_id, self.s.taxi_home_regions, self.s.taxi_home_routes_only)
        self._check_departure(departs_at)
        car = next((v for v in d.vehicles if v.is_active), None)
        if car is None:
            raise ValidationFailed("Add your car first.")
        if car.status != "approved":
            raise Forbidden("Your car is waiting for Yölçi's check.")
        self._check_route_open(origin_id, destination_id)
        if seats > car.seats:
            raise ValidationFailed(
                f"Your car has {car.seats} passenger seats.",
                details=[{"field": "seats", "message": "Too many."}],
            )
        if not 0 <= women_seats <= seats:
            raise ValidationFailed(
                "Seats for women cannot be more than the seats on offer.",
                details=[{"field": "women_seats", "message": "Too many."}],
            )
        self._check_price(origin_id, destination_id, seat_price, 1, whole_car=False)
        # A car that waits for its last seat has to say by when it goes anyway. Without that
        # hour a passenger is buying a seat in a car that might never move, which is the one
        # thing the pilot document says to show them before they book.
        if fills_when_full:
            if latest_at is None:
                raise ValidationFailed(
                    "Say by when you will leave even if the car is not full.",
                    details=[{"field": "latest_at", "message": "Required."}],
                )
            if latest_at < departs_at:
                raise ValidationFailed(
                    "The latest departure cannot be before the earliest one.",
                    details=[{"field": "latest_at", "message": "Too early."}],
                )
            self._check_departure(latest_at, "latest_at")
        elif latest_at is not None:
            raise ValidationFailed(
                "A fixed departure has no cutoff.",
                details=[{"field": "latest_at", "message": "Not for a fixed time."}],
            )
        if pickup_point_id is not None:
            point = self.db.get(t.PickupPoint, pickup_point_id)
            if point is None or not point.is_active or point.location_id != origin_id:
                raise ValidationFailed(
                    "Choose a pickup point in the starting place.",
                    details=[{"field": "pickup_point_id", "message": "Unknown."}],
                )
        trip = t.Trip(
            driver_id=d.id,
            vehicle_id=car.id,
            origin_id=origin_id,
            destination_id=destination_id,
            pickup_point_id=pickup_point_id,
            pickup_note=pickup_note,
            departs_at=departs_at,
            seats_total=seats,
            seats_free=seats,
            women_seats=women_seats,
            women_free=women_seats,
            seat_price=seat_price,
            fills_when_full=fills_when_full,
            latest_at=latest_at,
            whole_car=False,
            note=note,
            status="published" if publish else "draft",
        )
        self.db.add(trip)
        self.db.flush()
        self._make_seats(trip)
        self._log("trip", trip.id, None, trip.status, user)
        return trip

    def publish_trip(self, user: m.User, trip_id: uuid.UUID) -> t.Trip:
        """A saved draft goes live, after the same checks as a new journey."""
        trip = self.own_trip(user, trip_id)
        if trip.status != "draft":
            raise Conflict("Only a draft can be published.")
        self.approved_driver(user)
        self._check_departure(trip.departs_at)
        self._check_price(trip.origin_id, trip.destination_id, trip.seat_price, 1, whole_car=False)
        self._set(trip, "trip", "published", user)
        return trip

    def delete_draft(self, user: m.User, trip_id: uuid.UUID) -> None:
        trip = self.own_trip(user, trip_id)
        if trip.status != "draft":
            raise Conflict("Only a draft can be deleted.")
        self._log("trip", trip.id, "draft", "deleted", user)
        self.db.delete(trip)

    def search_trips(
        self,
        origin_id: str,
        destination_id: str,
        day: date,
        seats: int,
        category: str | None = None,
        after: time | None = None,
    ) -> list[t.Trip]:
        """Exact place match (deterministic: no guessing that nearby places are the same route)."""
        check_route(origin_id, destination_id, self.s.taxi_home_regions, self.s.taxi_home_routes_only)
        start = datetime.combine(day, time.min, self.tz)
        earliest = max(datetime.combine(day, after, self.tz) if after else start, self.now)
        in_category = (
            t.Trip.vehicle_id.in_(select(t.Vehicle.id).where(t.Vehicle.category == category))
            if category
            else true()
        )
        return list(
            self.db.scalars(
                select(t.Trip)
                .where(
                    t.Trip.origin_id == origin_id,
                    t.Trip.destination_id == destination_id,
                    t.Trip.status == "published",
                    t.Trip.seats_free >= seats,
                    t.Trip.departs_at >= earliest,
                    t.Trip.departs_at < start + timedelta(days=1),
                    in_category,
                )
                .order_by(t.Trip.departs_at, t.Trip.seat_price)
                .limit(100)
            )
        )

    def popular_routes(self, limit: int = 6) -> list[tuple[str, str, int]]:
        """Routes with the most upcoming published journeys (real listings only)."""
        rows = self.db.execute(
            select(t.Trip.origin_id, t.Trip.destination_id, func.count())
            .where(t.Trip.status == "published", t.Trip.departs_at > self.now)
            .group_by(t.Trip.origin_id, t.Trip.destination_id)
            .order_by(func.count().desc())
            .limit(limit)
        ).all()
        return [(o, d, int(n)) for o, d, n in rows]

    def trip(self, trip_id: uuid.UUID) -> t.Trip:
        trip = self.db.get(t.Trip, trip_id)
        if trip is None:
            raise NotFound("Trip not found.")
        return trip

    def own_trip(self, user: m.User, trip_id: uuid.UUID) -> t.Trip:
        trip = self.trip(trip_id)
        if trip.driver.user_id != user.id:
            raise NotFound("Trip not found.")
        return trip

    def driver_trips(self, user: m.User) -> list[t.Trip]:
        d = self.driver_of(user)
        if d is None:
            return []
        return list(
            self.db.scalars(
                select(t.Trip).where(t.Trip.driver_id == d.id).order_by(t.Trip.departs_at.desc()).limit(100)
            )
        )

    def trip_bookings(self, trip: t.Trip) -> list[t.Booking]:
        return list(
            self.db.scalars(
                select(t.Booking).where(t.Booking.trip_id == trip.id).order_by(t.Booking.created_at)
            )
        )

    def board_trip(self, user: m.User, trip_id: uuid.UUID) -> t.Trip:
        """The driver is at the pickup point and taking passengers on board."""
        trip = self.own_trip(user, trip_id)
        if trip.status not in ("published", "full"):
            raise Conflict("Boarding can start only on a scheduled trip.")
        if self.now < trip.departs_at - timedelta(hours=1):
            raise Conflict("Boarding can start at most one hour before departure.")
        self._set(trip, "trip", "boarding", user)
        where = (
            trip.pickup_point.name
            if trip.pickup_point
            else (trip.pickup_note or self._route(trip.origin_id, trip.destination_id))
        )
        for b in self.trip_bookings(trip):
            if b.status == "confirmed":
                self._notify(
                    b.passenger, f"Haydovchi yoʻlovchilarni olmoqda: {where}.", kind="driver_arrival"
                )
        return trip

    def check_in(self, user: m.User, booking_id: uuid.UUID, code: str | None = None) -> t.Booking:
        """Step 04: the driver reads the boarding code and marks the passenger present.

        The code is checked when one is given. A driver standing in front of somebody whose
        phone is flat can still check them in without it -- refusing would leave the passenger
        on the pavement over a dead battery, and the driver can see who is in front of them.
        Either way the booking records that it was the driver who said so, and when.
        """
        b, side = self.booking_for(user, booking_id)
        if side != "driver":
            raise Forbidden("Only the driver checks passengers in.")
        if b.status != "confirmed":
            raise Conflict("Only a confirmed booking can be checked in.")
        if b.trip.status not in ("published", "full", "boarding"):
            raise Conflict("The trip has already left.")
        if code is not None and b.boarding_code is not None and code.strip() != b.boarding_code:
            raise ValidationFailed(
                "That is not this passenger's code.",
                details=[{"field": "code", "message": "Does not match."}],
            )
        if b.boarded_at is None:
            b.boarded_at = self.now
            self._log("booking", b.id, "confirmed", "boarded", user)
        return b

    def boarding_state(self, trip: t.Trip) -> tuple[int, int]:
        """How many people are accounted for, out of how many are expected."""
        live = [b for b in self.trip_bookings(trip) if b.status == "confirmed"]
        return sum(1 for b in live if b.boarded_at is not None), len(live)

    def start_trip(self, user: m.User, trip_id: uuid.UUID) -> t.Trip:
        trip = self.own_trip(user, trip_id)
        if trip.status not in ("published", "full", "boarding"):
            raise Conflict("This trip cannot be started.")
        if self.now < trip.departs_at - timedelta(hours=1):
            raise Conflict("A trip can be started at most one hour before departure.")
        # "Block departure until all bookings are accounted for." Accounted for means boarded or
        # marked a no-show: the driver is not stopped from leaving, only from leaving without
        # saying what happened to somebody who paid for a seat.
        present, expected = self.boarding_state(trip)
        if present < expected:
            raise Conflict(
                f"{expected - present} passenger(s) are neither on board nor marked as not "
                "showing up. Check them in or mark the no-show first."
            )
        self._set(trip, "trip", "in_progress", user)
        for b in self.trip_bookings(trip):
            if b.status == "confirmed":
                self._notify(
                    b.passenger,
                    f"Safar boshlandi: {self._route(trip.origin_id, trip.destination_id)}.",
                    kind="journey_started",
                )
        return trip

    def complete_trip(self, user: m.User, trip_id: uuid.UUID) -> t.Trip:
        trip = self.own_trip(user, trip_id)
        if trip.status != "in_progress":
            raise Conflict("Start the trip first.")
        self._set(trip, "trip", "completed", user)
        for b in self.trip_bookings(trip):
            if b.status == "confirmed":
                # The trip's outcome and the money are two different records, which is why the
                # booking completes whether or not the fare arrived. An unpaid cash fare is
                # raised for the operator instead of being written off here.
                self._set(b, "booking", "completed", user)
                self._flag_if_unpaid(b, user)
                self._notify(
                    b.passenger,
                    "Safar yakunlandi. Haydovchini baholang: Yölçi → Mening safarlarim.",
                    kind="journey_completed",
                )
            elif b.status in ("pending", "awaiting_payment"):
                self._set(b, "booking", "expired", None, "trip completed")
        return trip

    def _flag_if_unpaid(self, b: t.Booking, actor: m.User) -> None:
        """A finished ride whose cash never got recorded goes to the operator, once."""
        if b.payment_method != "cash" or b.price <= 0:
            return
        if self.db.scalar(
            select(t.Payment).where(t.Payment.booking_id == b.id, t.Payment.status == "paid")
        ):
            return
        raised = select(t.Complaint).where(
            t.Complaint.booking_id == b.id, t.Complaint.kind == "payment"
        )
        if self.db.scalar(raised):
            return
        self.db.add(
            t.Complaint(
                booking_id=b.id,
                author_id=actor.id,
                kind="payment",
                text=f"Naqd toʻlov qayd etilmadi: {b.price} soʻm.",
                status="open",
            )
        )
        self.db.flush()

    def cancel_trip(self, user: m.User | None, trip: t.Trip, reason: str) -> t.Trip:
        if trip.status not in ("published", "full", "boarding"):
            raise Conflict("This trip cannot be cancelled.")
        self._set(trip, "trip", "cancelled", user, reason)
        for b in self.trip_bookings(trip):
            if b.status in ACTIVE_BOOKINGS:
                self._set(b, "booking", "cancelled_by_driver", user, reason)
                self._notify(
                    b.passenger,
                    f"Haydovchi safarni bekor qildi: {self._when(trip)}.",
                    kind="booking_cancelled",
                )
        return trip

    # --- bookings ------------------------------------------------------------------------------
    def book(
        self,
        user: m.User,
        trip_id: uuid.UUID,
        seats: int,
        payment_method: str | None,
        *,
        for_women: bool = False,
        labels: list[str] | None = None,
    ) -> t.Booking:
        """Hold seats while the passenger reads the fare and the pickup point.

        This is step 02 of the pilot document, and it does not book anything: the seats are the
        passenger's for a few minutes and go back on sale if they walk away. ``confirm_hold`` is
        what issues the booking. Naming the seats is optional only so that an older build of the
        app keeps working -- without labels the first free seats of the right kind are taken,
        which is what the count-only flow always did, except that now they have names.
        """
        trip = self.trip(trip_id)
        if trip.whole_car:
            raise NotFound("Trip not found.")
        if trip.driver.user_id == user.id:
            raise Conflict("You cannot book your own trip.")
        if trip.latest_at is not None and trip.latest_at < self.now:
            raise Conflict("This car is past its latest departure time.")
        method = self._payment_method(payment_method)
        pending = self.db.scalar(
            select(func.count())
            .select_from(t.Booking)
            .where(t.Booking.passenger_id == user.id, t.Booking.status.in_(("pending", "awaiting_payment")))
        )
        if pending >= self.s.taxi_max_pending_bookings:
            raise Conflict("You have too many unanswered bookings. Wait for the drivers' answers first.")
        already = self.db.scalar(
            select(t.Booking).where(
                t.Booking.trip_id == trip.id,
                t.Booking.passenger_id == user.id,
                t.Booking.status.in_(ACTIVE_BOOKINGS),
            )
        )
        if already is not None:
            raise Conflict("You already have a booking on this trip.")
        self._hold(trip, seats, for_women=for_women)
        price = trip.seat_price * seats
        percent = (
            b.commission_percent
            if (b := self.bounds(trip.origin_id, trip.destination_id))
            else self.s.taxi_commission_percent
        )
        booking = t.Booking(
            passenger_id=user.id,
            trip_id=trip.id,
            source="trip",
            seats=seats,
            for_women=for_women,
            price=price,
            commission=self._commission(price, percent),
            payment_method=method,
            status="held",
            respond_by=self.now + timedelta(minutes=self.s.taxi_seat_hold_minutes),
            created_at=self.now,
        )
        self.db.add(booking)
        self.db.flush()
        if labels is None:
            free = [s.label for s in self.seat_map(trip) if s.booking_id is None and s.for_women == for_women]
            labels = free[:seats]
        if len(labels) != seats:
            raise ValidationFailed(
                f"Choose {seats} seat(s).", details=[{"field": "seats", "message": "Wrong number."}]
            )
        self._take_seats(trip, labels, booking)
        self._log("booking", booking.id, None, "held", user)
        return booking

    def confirm_hold(self, user: m.User, booking_id: uuid.UUID) -> t.Booking:
        """Step 03: the passenger confirms once, and the booking exists.

        Confirming twice returns the same booking rather than making a second one or an error --
        the pilot document asks for that by name, because a tap that does not seem to land is
        the one people repeat, and on a bad connection the first tap may well have arrived.
        """
        b, side = self.booking_for(user, booking_id)
        if side != "passenger":
            raise Forbidden("Only the passenger confirms their own seats.")
        if b.status in ("confirmed", "awaiting_payment"):
            return b  # already done: the same booking, not a second one
        if b.status != "held":
            raise Conflict("These seats are no longer held for you.")
        if b.respond_by is not None and b.respond_by < self.now:
            raise Conflict("The hold ran out. Choose your seats again.")
        b.boarding_code = f"{secrets.randbelow(1000000):06d}"
        self._issue(b, user)
        seats = ", ".join(self.seats_of(b))
        self._notify(
            b.trip.driver.user,
            f"Yangi yoʻlovchi: {seats} ({b.seats} joy), {self._when(b.trip)}.",
            kind="booking_made",
        )
        return b

    def booking(self, booking_id: uuid.UUID) -> t.Booking:
        b = self.db.get(t.Booking, booking_id)
        if b is None:
            raise NotFound("Booking not found.")
        return b

    def booking_for(self, user: m.User, booking_id: uuid.UUID) -> tuple[t.Booking, str]:
        """The booking and the user's side of it ('passenger' or 'driver')."""
        b = self.booking(booking_id)
        if b.passenger_id == user.id:
            return b, "passenger"
        if b.trip.driver.user_id == user.id:
            return b, "driver"
        raise NotFound("Booking not found.")

    def _issue(self, b: t.Booking, actor: m.User | None) -> None:
        """The booking becomes real: cash is settled in the car, anything else is due now."""
        if b.payment_method == "cash":
            self._set(b, "booking", "confirmed", actor)
            b.respond_by = None
            self._notify(
                b.passenger,
                f"✅ Band qilish tasdiqlandi: {self._when(b.trip)}. Toʻlov haydovchiga naqd.",
                kind="booking_confirmed",
            )
        else:
            self._set(b, "booking", "awaiting_payment", actor)
            b.respond_by = self.now + timedelta(minutes=self.s.taxi_payment_minutes)
            self._notify(
                b.passenger,
                f"Haydovchi rozi. {self.s.taxi_payment_minutes} daqiqa ichida toʻlang, "
                "aks holda band qilish bekor boʻladi.",
                kind="payment_due",
            )

    def cancel(self, user: m.User, booking_id: uuid.UUID, reason: str | None) -> t.Booking:
        b, side = self.booking_for(user, booking_id)
        if b.status not in ACTIVE_BOOKINGS:
            raise Conflict("This booking cannot be cancelled.")
        if b.trip.status not in ("published", "full"):
            raise Conflict("The trip has already started.")
        paid = self.db.scalar(
            select(t.Payment).where(t.Payment.booking_id == b.id, t.Payment.status == "paid")
        )
        self._set(
            b,
            "booking",
            "cancelled_by_passenger" if side == "passenger" else "cancelled_by_driver",
            user,
            reason,
        )
        self._release(b)
        for p in self._all(
            select(t.Payment).where(
                t.Payment.booking_id == b.id, t.Payment.status.in_(("created", "pending"))
            )
        ):
            self._set(p, "payment", "failed", user, "booking cancelled")
        other = b.trip.driver.user if side == "passenger" else b.passenger
        note = " Toʻlov qaytarilishi Yölçi tomonidan koʻrib chiqiladi." if paid else ""
        self._notify(
            other,
            f"Band qilish bekor qilindi: {self._when(b.trip)}.{note}",
            kind="booking_cancelled",
        )
        return b

    def mark_no_show(self, user: m.User, booking_id: uuid.UUID) -> t.Booking:
        b, side = self.booking_for(user, booking_id)
        if side != "driver" or b.status != "confirmed":
            raise Conflict("Only a confirmed passenger can be marked as not showing up.")
        if self.now < b.trip.departs_at:
            raise Conflict("Wait until the departure time.")
        self._set(b, "booking", "no_show", user)
        return b

    def passenger_bookings(self, user: m.User) -> list[t.Booking]:
        return list(
            self.db.scalars(
                select(t.Booking)
                .where(t.Booking.passenger_id == user.id)
                .order_by(t.Booking.created_at.desc())
                .limit(100)
            )
        )

    def phone_visible(self, b: t.Booking) -> bool:
        return b.status in ("confirmed", "completed") and self.now <= b.trip.departs_at + timedelta(
            hours=self.s.taxi_phone_visible_hours_after
        )

    # --- requests and offers (mode B) ---------------------------------------------------------
    def create_request(
        self,
        user: m.User,
        *,
        origin_id: str,
        destination_id: str,
        earliest_at: datetime,
        latest_at: datetime,
        seats: int,
        whole_car: bool,
        wanted_price: int | None,
        note: str | None,
    ) -> t.RideRequest:
        check_route(origin_id, destination_id, self.s.taxi_home_regions, self.s.taxi_home_routes_only)
        self._check_route_open(origin_id, destination_id)
        self._check_departure(latest_at, "latest_at")
        if earliest_at.tzinfo is None or latest_at <= earliest_at:
            raise ValidationFailed(
                "The latest time must be after the earliest.",
                details=[{"field": "latest_at", "message": "Too early."}],
            )
        if latest_at - earliest_at > timedelta(hours=24):
            raise ValidationFailed(
                "Keep the time window within 24 hours.",
                details=[{"field": "latest_at", "message": "Too wide."}],
            )
        open_count = self.db.scalar(
            select(func.count())
            .select_from(t.RideRequest)
            .where(t.RideRequest.passenger_id == user.id, t.RideRequest.status == "open")
        )
        if open_count >= self.s.taxi_max_open_requests:
            raise Conflict("You have too many open requests. Close one first.")
        req = t.RideRequest(
            passenger_id=user.id,
            origin_id=origin_id,
            destination_id=destination_id,
            earliest_at=max(earliest_at, self.now),
            latest_at=latest_at,
            seats=seats,
            whole_car=whole_car,
            wanted_price=wanted_price,
            note=note,
            status="open",
        )
        self.db.add(req)
        self.db.flush()
        self._log("request", req.id, None, "open", user)
        what = "butun mashina" if whole_car else f"{seats} joy"
        for d in self._all(
            select(t.DriverProfile).where(
                t.DriverProfile.status == "approved", t.DriverProfile.user_id != user.id
            )
        ):
            self._notify(
                d.user,
                f"Yangi soʻrov: {self._route(origin_id, destination_id)}, "
                f"{self._local(req.earliest_at)}–{self._local(latest_at)}, {what}. Narx taklif qiling.",
                kind="new_request",
            )
        return req

    def own_request(self, user: m.User, request_id: uuid.UUID) -> t.RideRequest:
        req = self.db.get(t.RideRequest, request_id)
        if req is None or req.passenger_id != user.id:
            raise NotFound("Request not found.")
        return req

    def passenger_requests(self, user: m.User) -> list[t.RideRequest]:
        return list(
            self.db.scalars(
                select(t.RideRequest)
                .where(t.RideRequest.passenger_id == user.id)
                .order_by(t.RideRequest.created_at.desc())
                .limit(50)
            )
        )

    def open_requests(self, user: m.User) -> list[t.RideRequest]:
        self.approved_driver(user)
        return list(
            self.db.scalars(
                select(t.RideRequest)
                .where(
                    t.RideRequest.status == "open",
                    t.RideRequest.passenger_id != user.id,
                    t.RideRequest.latest_at > self.now,
                )
                .order_by(t.RideRequest.earliest_at)
                .limit(100)
            )
        )

    def cancel_request(self, user: m.User, request_id: uuid.UUID) -> t.RideRequest:
        req = self.own_request(user, request_id)
        if req.status != "open":
            raise Conflict("This request is already closed.")
        self._set(req, "request", "cancelled", user)
        for o in req.offers:
            if o.status == "sent":
                self._set(o, "offer", "expired", user, "request cancelled")
        return req

    def make_offer(
        self, user: m.User, request_id: uuid.UUID, price: int, departs_at: datetime, note: str | None
    ) -> t.Offer:
        d = self.approved_driver(user)
        req = self.db.get(t.RideRequest, request_id)
        if req is None or req.status != "open" or req.passenger_id == user.id:
            raise NotFound("Request not found.")
        if not req.earliest_at <= departs_at <= req.latest_at:
            raise ValidationFailed(
                "Offer a time inside the passenger's window.",
                details=[{"field": "departs_at", "message": "Outside the window."}],
            )
        self._check_departure(departs_at)
        car = next((v for v in d.vehicles if v.is_active), None)
        if car is not None and car.status != "approved":
            raise Forbidden("Your car is waiting for Yölçi's check.")
        if car is None or car.seats < req.seats:
            raise ValidationFailed("Your car does not have enough seats for this request.")
        self._check_price(req.origin_id, req.destination_id, price, req.seats, req.whole_car)
        offer = self.db.scalar(select(t.Offer).where(t.Offer.request_id == req.id, t.Offer.driver_id == d.id))
        expires = min(self.now + timedelta(minutes=self.s.taxi_offer_ttl_minutes), req.latest_at)
        if offer is None:
            offer = t.Offer(
                request_id=req.id,
                driver_id=d.id,
                vehicle_id=car.id,
                price=price,
                departs_at=departs_at,
                note=note,
                status="sent",
                expires_at=expires,
            )
            self.db.add(offer)
            self.db.flush()
            self._log("offer", offer.id, None, "sent", user)
        elif offer.status in ("sent", "withdrawn", "expired"):
            offer.price, offer.departs_at, offer.note, offer.vehicle_id, offer.expires_at = (
                price,
                departs_at,
                note,
                car.id,
                expires,
            )
            if offer.status != "sent":
                self._set(offer, "offer", "sent", user)
        else:
            raise Conflict("Your offer for this request is already closed.")
        self._notify(
            req.passenger,
            f"Yangi taklif: {som(price)} soʻm, {self._local(departs_at)}. Yölçiʼda koʻring va tanlang.",
            kind="new_offer",
        )
        return offer

    def withdraw_offer(self, user: m.User, offer_id: uuid.UUID) -> t.Offer:
        offer = self.db.get(t.Offer, offer_id)
        if offer is None or offer.driver.user_id != user.id:
            raise NotFound("Offer not found.")
        if offer.status != "sent":
            raise Conflict("This offer is no longer open.")
        self._set(offer, "offer", "withdrawn", user)
        return offer

    def accept_offer(self, user: m.User, offer_id: uuid.UUID, payment_method: str | None) -> t.Booking:
        offer = self.db.get(t.Offer, offer_id)
        if offer is None or offer.request.passenger_id != user.id:
            raise NotFound("Offer not found.")
        req = offer.request
        if req.status != "open" or offer.status != "sent" or offer.expires_at < self.now:
            raise Conflict("This offer is no longer available.")
        if offer.driver.status != "approved":
            raise Conflict("This driver can no longer take trips.")
        method = self._payment_method(payment_method)
        seats_total = offer.vehicle.seats if req.whole_car else req.seats
        trip = t.Trip(
            driver_id=offer.driver_id,
            vehicle_id=offer.vehicle_id,
            origin_id=req.origin_id,
            destination_id=req.destination_id,
            departs_at=offer.departs_at,
            seats_total=seats_total,
            seats_free=0,
            seat_price=max(1, offer.price // req.seats),
            whole_car=True,  # private: made for this request only, never listed in search
            note=offer.note,
            status="full",
        )
        self.db.add(trip)
        self.db.flush()
        self._log("trip", trip.id, None, "full", user, "from an accepted offer")
        percent = (
            b.commission_percent
            if (b := self.bounds(req.origin_id, req.destination_id))
            else self.s.taxi_commission_percent
        )
        booking = t.Booking(
            passenger_id=user.id,
            trip_id=trip.id,
            source="request",
            seats=req.seats,
            price=offer.price,
            commission=self._commission(offer.price, percent),
            payment_method=method,
            status="pending",
            created_at=self.now,
        )
        self.db.add(booking)
        self.db.flush()
        self._log("booking", booking.id, None, "pending", user)
        self._set(req, "request", "accepted", user)
        self._set(offer, "offer", "accepted", user)
        for other in req.offers:
            if other.id != offer.id and other.status == "sent":
                self._set(other, "offer", "declined", user)
                self._notify(
                    other.driver.user,
                    f"Yoʻlovchi boshqa taklifni tanladi: {self._route(req.origin_id, req.destination_id)}.",
                    kind="offer_declined",
                )
        self.db.refresh(booking)
        self._notify(
            offer.driver.user,
            f"Taklifingiz qabul qilindi: {self._route(req.origin_id, req.destination_id)}, "
            f"{self._local(offer.departs_at)}.",
            kind="offer_accepted",
        )
        # The driver agreed by making the offer, so there is nothing left to ask them.
        booking.boarding_code = f"{secrets.randbelow(1000000):06d}"
        self._make_seats(trip)
        self._take_seats(trip, [s.label for s in self.seat_map(trip)][: booking.seats], booking)
        self._issue(booking, None)
        return booking

    # --- payments ------------------------------------------------------------------------------
    def start_payment(self, user: m.User, booking_id: uuid.UUID) -> tuple[t.Payment, str]:
        b, side = self.booking_for(user, booking_id)
        if side != "passenger":
            raise Forbidden("Only the passenger pays.")
        if b.status != "awaiting_payment":
            raise Conflict("This booking is not waiting for payment.")
        gateway = self.gateways.get(b.payment_method)
        if gateway is None:
            raise Conflict("This payment method is not available right now.")
        for old in self._all(
            select(t.Payment).where(
                t.Payment.booking_id == b.id, t.Payment.status.in_(("created", "pending"))
            )
        ):
            self._set(old, "payment", "failed", user, "replaced by a new attempt")
        payment = t.Payment(booking_id=b.id, method=b.payment_method, amount=b.total, status="created")
        self.db.add(payment)
        self.db.flush()
        self._log("payment", payment.id, None, "created", user)
        checkout = gateway.create(
            str(payment.id),
            payment.amount,
            f"Yölçi {self._when(b.trip, time=False)}",
        )
        payment.external_id = checkout.external_id
        self._set(payment, "payment", "pending", user)
        return payment, checkout.url

    def payment_result(self, payment: t.Payment, paid: bool, payload: dict) -> t.Payment:
        """A verified message from the payment system. Repeats of the same message change nothing."""
        self.db.add(
            t.PaymentEvent(
                payment_id=payment.id,
                method=payment.method,
                verified=True,
                payload=payload,
                received_at=self.now,
            )
        )
        if payment.status not in ("created", "pending"):
            return payment
        b = payment.booking
        if not paid:
            self._set(payment, "payment", "failed", None)
            return payment
        self._set(payment, "payment", "paid", None)
        payment.paid_at = self.now
        if b.status == "awaiting_payment":
            self._set(b, "booking", "confirmed", None, "paid")
            b.respond_by = None
            self._notify(
                b.passenger,
                f"✅ Toʻlov qabul qilindi. Safar: {self._when(b.trip)}.",
                kind="payment_update",
            )
            self._notify(
                b.trip.driver.user,
                f"Yoʻlovchi toʻladi: {b.seats} joy, {self._local(b.trip.departs_at)}.",
                kind="payment_update",
            )
        else:
            # Paid after the booking ended (expired or cancelled): an admin refunds it.
            b.status_reason = "paid after the booking ended: refund needed"
            self._log("booking", b.id, b.status, b.status, None, "paid after it ended: refund needed")
        return payment

    def refund(self, admin: m.User, payment_id: uuid.UUID, amount: int, reason: str) -> t.Payment:
        payment = self.db.get(t.Payment, payment_id)
        if payment is None:
            raise NotFound("Payment not found.")
        if payment.status not in ("paid", "partially_refunded"):
            raise Conflict("Only paid payments can be refunded.")
        if not 0 < amount <= payment.amount - payment.refunded_amount:
            raise ValidationFailed(
                "Refund at most what is left of the payment.",
                details=[{"field": "amount", "message": "Too much."}],
            )
        gateway = self.gateways.get(payment.method)
        if gateway is None:
            raise Conflict(
                "This payment method is switched off; refund it in the payment system's own cabinet."
            )
        gateway.refund(payment.external_id or "", amount)
        payment.refunded_amount += amount
        self._set(
            payment,
            "payment",
            "refunded" if payment.refunded_amount == payment.amount else "partially_refunded",
            admin,
            reason,
        )
        self._notify(
            payment.booking.passenger, f"Sizga {som(amount)} soʻm qaytarildi.", kind="payment_update"
        )
        return payment

    # --- ratings and complaints --------------------------------------------------------------
    def rate(self, user: m.User, booking_id: uuid.UUID, stars: int, comment: str | None) -> t.Rating:
        b, side = self.booking_for(user, booking_id)
        if b.status not in ("completed", "no_show") or (side == "passenger" and b.status == "no_show"):
            raise Conflict("You can rate after the trip.")
        if self.now > b.trip.departs_at + timedelta(days=14):
            raise Conflict("Ratings are open for 14 days after the trip.")
        subject = b.trip.driver.user_id if side == "passenger" else b.passenger_id
        if self.db.scalar(select(t.Rating).where(t.Rating.booking_id == b.id, t.Rating.author_id == user.id)):
            raise Conflict("You have already rated this trip.")
        rating = t.Rating(
            booking_id=b.id,
            author_id=user.id,
            subject_id=subject,
            stars=stars,
            comment=comment,
            created_at=self.now,
        )
        self.db.add(rating)
        return rating

    def rating_of(self, user_id: uuid.UUID) -> tuple[float | None, int]:
        avg, count = self.db.execute(
            select(func.avg(t.Rating.stars), func.count(t.Rating.id)).where(t.Rating.subject_id == user_id)
        ).one()
        return (round(float(avg), 1) if avg is not None else None), count

    def complain(self, user: m.User, booking_id: uuid.UUID, kind: str, text: str) -> t.Complaint:
        b, _ = self.booking_for(user, booking_id)
        c = t.Complaint(booking_id=b.id, author_id=user.id, kind=kind, text=text, status="open")
        self.db.add(c)
        self.db.flush()
        self._log("complaint", c.id, None, "open", user)
        for admin in self._all(select(m.User).where(m.User.is_admin.is_(True))):
            self._notify(admin, f"Yangi shikoyat ({kind}). Admin paneli → Shikoyatlar.", kind="complaint")
        return c

    # --- admin -------------------------------------------------------------------------------------
    def review_driver(
        self, admin: m.User, driver_id: uuid.UUID, decision: str, reason: str | None
    ) -> t.DriverProfile:
        d = self.db.get(t.DriverProfile, driver_id)
        if d is None:
            raise NotFound("Driver not found.")
        allowed = {
            "approve": ("submitted", "suspended"),
            "reject": ("submitted",),
            "suspend": ("approved", "submitted"),
        }
        if d.status not in allowed[decision]:
            raise Conflict(f"A {d.status} profile cannot be {decision}d.")
        if decision != "approve" and not reason:
            raise ValidationFailed("Give a reason.", details=[{"field": "reason", "message": "Required."}])
        new = {"approve": "approved", "reject": "rejected", "suspend": "suspended"}[decision]
        self._set(d, "driver", new, admin, reason)
        d.status_reason, d.reviewed_by, d.reviewed_at = reason, admin.id, self.now
        if decision == "approve":
            for car in d.vehicles:
                if car.is_active and car.status == "submitted":
                    car.status = "approved"
                    self._log("vehicle", car.id, "submitted", "approved", admin, "approved with the driver")
            for doc in d.documents:
                doc.status = "accepted"
            self._notify(
                d.user,
                "✅ Haydovchi profilingiz tasdiqlandi. Endi safar eʼlon qilishingiz mumkin.",
                kind="driver_approved",
            )
        elif decision == "reject":
            self._notify(
                d.user,
                f"Haydovchi profilingiz rad etildi: {reason}. Tuzatib, qayta yuboring.",
                kind="driver_rejected",
            )
        else:
            for trip in self._all(
                select(t.Trip).where(t.Trip.driver_id == d.id, t.Trip.status.in_(("published", "full")))
            ):
                self.cancel_trip(admin, trip, "driver suspended")
            for offer in self._all(
                select(t.Offer).where(t.Offer.driver_id == d.id, t.Offer.status == "sent")
            ):
                self._set(offer, "offer", "withdrawn", admin, "driver suspended")
            self._notify(d.user, f"Haydovchi profilingiz toʻxtatildi: {reason}.", kind="driver_suspended")
        return d

    def log_document_view(self, admin: m.User, doc: t.DriverDocument) -> None:
        self._log("document", doc.id, doc.status, doc.status, admin, "viewed")

    def scope_trip_ids(self, staff: Staff):
        """Ids of the trips inside the scope, as a subquery, or None when unrestricted."""
        cond = self.trip_in_scope(staff)
        return None if cond is None else select(t.Trip.id).where(cond).scalar_subquery()

    def _scope_conditions(self, staff: Staff) -> dict[str, list]:
        """WHERE fragments per table, so a scoped administrator's totals count only their own area."""
        if staff.everywhere:
            return {k: [] for k in ("driver", "trip", "request", "booking", "payment", "complaint", "rating")}
        trip_ids = self.scope_trip_ids(staff)
        places = list(staff.place_ids())
        booking_ids = select(t.Booking.id).where(t.Booking.trip_id.in_(trip_ids)).scalar_subquery()
        return {
            "driver": [t.DriverProfile.service_region.in_(list(staff.regions))],
            "trip": [t.Trip.id.in_(trip_ids)],
            "request": [or_(t.RideRequest.origin_id.in_(places), t.RideRequest.destination_id.in_(places))],
            "booking": [t.Booking.trip_id.in_(trip_ids)],
            "payment": [t.Payment.booking_id.in_(booking_ids)],
            "complaint": [t.Complaint.booking_id.in_(booking_ids)],
            "rating": [t.Rating.booking_id.in_(booking_ids)],
        }

    def stats(self, staff: Staff | None = None) -> dict[str, object]:
        """Counts for the admin dashboard, limited to what this administrator may see."""
        staff = staff or Staff(role=Role.SUPER_ADMIN)
        w = self._scope_conditions(staff)

        def count(model, *where) -> int:
            return int(self.db.scalar(select(func.count()).select_from(model).where(*where)) or 0)

        by_status = dict(
            self.db.execute(
                select(t.Booking.status, func.count()).where(*w["booking"]).group_by(t.Booking.status)
            ).all()
        )
        paid = self.db.scalar(
            select(func.coalesce(func.sum(t.Payment.amount - t.Payment.refunded_amount), 0)).where(
                t.Payment.status.in_(("paid", "partially_refunded")), *w["payment"]
            )
        )
        avg = self.db.scalar(select(func.avg(t.Rating.stars)).where(*w["rating"]))
        offers_q = select(func.count(func.distinct(t.Offer.request_id)))
        if not staff.everywhere:
            offers_q = offers_q.where(
                t.Offer.request_id.in_(select(t.RideRequest.id).where(*w["request"]).scalar_subquery())
            )
        return {
            "drivers": {
                s: count(t.DriverProfile, t.DriverProfile.status == s, *w["driver"])
                for s in ("submitted", "approved", "rejected", "suspended")
            },
            "trips_published": count(t.Trip, t.Trip.whole_car.is_(False), *w["trip"]),
            "requests": count(t.RideRequest, *w["request"]),
            "requests_with_offers": int(self.db.scalar(offers_q) or 0),
            "bookings": by_status,
            "paid_total": int(paid or 0),
            "refund_needed": count(t.Booking, t.Booking.status_reason.like("%refund needed%"), *w["booking"]),
            "average_rating": round(float(avg), 2) if avg is not None else None,
            "complaints_open": count(
                t.Complaint,
                or_(t.Complaint.status == "open", t.Complaint.status == "in_review"),
                *w["complaint"],
            ),
        }

    # --- payment status, notifications -----------------------------------------------------------------
    def payment_status(self, b: t.Booking) -> str:
        """unpaid | pending | paid | refunded | failed (cash bookings stay unpaid: paid to the driver)."""
        latest = self.db.scalar(
            select(t.Payment).where(t.Payment.booking_id == b.id).order_by(t.Payment.created_at.desc())
        )
        if latest is None:
            return "unpaid"
        return {"created": "pending", "partially_refunded": "refunded"}.get(latest.status, latest.status)

    def notifications(self, user: m.User, limit: int = 50) -> list[t.Notification]:
        return self._all(
            select(t.Notification)
            .where(t.Notification.user_id == user.id)
            .order_by(t.Notification.created_at.desc(), t.Notification.id.desc())
            .limit(limit)
        )

    def unread_count(self, user: m.User) -> int:
        return int(
            self.db.scalar(
                select(func.count())
                .select_from(t.Notification)
                .where(t.Notification.user_id == user.id, t.Notification.read_at.is_(None))
            )
            or 0
        )

    def mark_read(self, user: m.User) -> None:
        self.db.execute(
            update(t.Notification)
            .where(t.Notification.user_id == user.id, t.Notification.read_at.is_(None))
            .values(read_at=self.now)
            .execution_options(synchronize_session=False)
        )

    # --- admin: journeys, people, history, analytics ---------------------------------------------------
    def admin_trips(self, status: str | None, place: str | None, staff: Staff | None = None) -> list[t.Trip]:
        q = select(t.Trip).where(t.Trip.whole_car.is_(False)).order_by(t.Trip.departs_at.desc()).limit(300)
        if status:
            q = q.where(t.Trip.status == status)
        if place:
            q = q.where(or_(t.Trip.origin_id == place, t.Trip.destination_id == place))
        if staff is not None and (cond := self.trip_in_scope(staff)) is not None:
            q = q.where(cond)
        return self._all(q)

    def suspend_listing(self, admin: m.User, trip_id: uuid.UUID, reason: str) -> t.Trip:
        trip = self.trip(trip_id)
        if not reason:
            raise ValidationFailed("Give a reason.", details=[{"field": "reason", "message": "Required."}])
        self.cancel_trip(admin, trip, f"suspended by Yölçi: {reason}")
        self._notify(trip.driver.user, f"Yölçi eʼloningizni toʻxtatdi: {reason}.", kind="journey_suspended")
        return trip

    def admin_users(self, q: str | None, staff: Staff | None = None) -> list[m.User]:
        """People. A scoped administrator sees only those who met their area: a passenger with a
        booking on one of its journeys, or a driver who serves one of its regions."""
        query = select(m.User).order_by(m.User.created_at.desc()).limit(100)
        if q:
            needle = f"%{q.strip()}%"
            query = query.where(or_(m.User.phone.like(needle), m.User.display_name.ilike(needle)))
        if staff is not None and not staff.everywhere:
            trip_ids = self.scope_trip_ids(staff)
            passengers = select(t.Booking.passenger_id).where(t.Booking.trip_id.in_(trip_ids))
            drivers = select(t.DriverProfile.user_id).where(
                t.DriverProfile.service_region.in_(list(staff.regions))
            )
            query = query.where(
                or_(m.User.id.in_(passengers.scalar_subquery()), m.User.id.in_(drivers.scalar_subquery()))
            )
        return self._all(query)

    def set_user_active(self, admin: m.User, user_id: uuid.UUID, active: bool, reason: str | None) -> m.User:
        user = self.db.get(m.User, user_id)
        if user is None:
            raise NotFound("User not found.")
        if user.id == admin.id:
            raise Conflict("You cannot block your own account.")
        if not active and not reason:
            raise ValidationFailed("Give a reason.", details=[{"field": "reason", "message": "Required."}])
        if user.is_active == active:
            return user
        user.is_active = active
        self._log(
            "user",
            user.id,
            "active" if not active else "blocked",
            "active" if active else "blocked",
            admin,
            reason,
        )
        if not active:
            for s in self._all(
                select(m.Session).where(m.Session.user_id == user.id, m.Session.revoked_at.is_(None))
            ):
                s.revoked_at = self.now  # signed out everywhere
            for b in self._all(
                select(t.Booking).where(
                    t.Booking.passenger_id == user.id, t.Booking.status.in_(ACTIVE_BOOKINGS)
                )
            ):
                if b.trip.status in ("published", "full"):
                    self._set(b, "booking", "cancelled_by_passenger", admin, "account blocked by Yölçi")
                    self._release(b)
        return user

    def history(
        self, subject_type: str | None, subject_id: str | None, limit: int = 200
    ) -> list[t.StatusLog]:
        q = select(t.StatusLog).order_by(t.StatusLog.at.desc(), t.StatusLog.id.desc()).limit(limit)
        if subject_type:
            q = q.where(t.StatusLog.subject_type == subject_type)
        if subject_id:
            q = q.where(t.StatusLog.subject_id == subject_id)
        return self._all(q)

    def analytics(self, days: int = 14, staff: Staff | None = None) -> dict[str, object]:
        """Real numbers from the database; a metric with no data is None (shown as unavailable).
        A scoped administrator sees only journeys and bookings in their own area."""
        staff = staff or Staff(role=Role.SUPER_ADMIN)
        w = self._scope_conditions(staff)
        since = self.now - timedelta(days=days)
        rows = self._all(select(t.Booking).where(t.Booking.created_at >= since, *w["booking"]))
        daily: dict[str, int] = {}
        for b in rows:
            key = b.created_at.astimezone(self.tz).date().isoformat()
            daily[key] = daily.get(key, 0) + 1
        all_bookings = self._all(select(t.Booking).where(*w["booking"]))
        total = len(all_bookings)
        good = [b for b in all_bookings if b.status in ("confirmed", "completed")]
        cancelled = [b for b in all_bookings if b.status.startswith("cancelled")]
        per_passenger: dict[uuid.UUID, int] = {}
        for b in all_bookings:
            per_passenger[b.passenger_id] = per_passenger.get(b.passenger_id, 0) + 1
        active_drivers = self.db.scalar(
            select(func.count(func.distinct(t.Trip.driver_id))).where(
                t.Trip.created_at >= self.now - timedelta(days=30), *w["trip"]
            )
        )
        return {
            "days": days,
            "daily_bookings": [
                {
                    "date": (self.now - timedelta(days=i)).astimezone(self.tz).date().isoformat(),
                    "count": daily.get(
                        (self.now - timedelta(days=i)).astimezone(self.tz).date().isoformat(), 0
                    ),
                }
                for i in range(days - 1, -1, -1)
            ],
            "bookings_total": total,
            "completed_rides": sum(1 for b in all_bookings if b.status == "completed"),
            "booking_conversion": round(len(good) / total, 3) if total else None,
            "cancellation_rate": round(len(cancelled) / total, 3) if total else None,
            "returning_passengers": sum(1 for n in per_passenger.values() if n >= 2)
            if per_passenger
            else None,
            "active_drivers_30d": int(active_drivers or 0),
            "average_booking_value": round(sum(b.total for b in good) / len(good)) if good else None,
            # Money, in two figures, because they are two different things and conflating them
            # would overstate what this platform earns by the whole of it.
            #
            # gross_booked is what passengers owe drivers for seats Yölçi arranged. It is not
            # Yölçi's money and most of it never touches Yölçi: the pilot is paid in cash, at
            # the car. It is here because it is the size of what the platform is carrying.
            #
            # commission_earned is Yölçi's own fee, the only part it may call income. In the
            # pilot every corridor's commission_percent is zero and so is the fallback, so this
            # is zero and the screen says zero. A dashboard that filled it in from the gross
            # would be inventing revenue (specification, section 19).
            #
            # Both count confirmed and completed bookings only. A cancelled seat owes nobody
            # anything, and a pending one has not been agreed yet.
            "gross_booked": sum(b.total for b in good),
            "commission_earned": sum(b.commission for b in good),
            # Registration counts are platform-wide facts and are not shown to scoped staff,
            # who have no business seeing how many people signed up outside their area.
            "passengers_registered": int(
                self.db.scalar(select(func.count()).select_from(m.User).where(m.User.phone.is_not(None))) or 0
            )
            if staff.everywhere
            else None,
            "drivers_registered": int(
                self.db.scalar(select(func.count()).select_from(t.DriverProfile).where(*w["driver"])) or 0
            ),
            "journeys_active": int(
                self.db.scalar(
                    select(func.count())
                    .select_from(t.Trip)
                    .where(t.Trip.status.in_(("published", "full", "in_progress")), *w["trip"])
                )
                or 0
            ),
            "scope": list(staff.scope) or None,
        }

    # --- vehicles, cash payments, earnings ---------------------------------------------------------
    def review_vehicle(
        self, admin: m.User, vehicle_id: uuid.UUID, decision: str, reason: str | None
    ) -> t.Vehicle:
        car = self.db.get(t.Vehicle, vehicle_id)
        if car is None:
            raise NotFound("Vehicle not found.")
        if decision == "reject" and not reason:
            raise ValidationFailed("Give a reason.", details=[{"field": "reason", "message": "Required."}])
        new = "approved" if decision == "approve" else "rejected"
        old = car.status
        car.status, car.status_reason = new, reason
        self._log("vehicle", car.id, old, new, admin, reason)
        if new == "rejected":
            for trip in self._all(
                select(t.Trip).where(t.Trip.vehicle_id == car.id, t.Trip.status.in_(("published", "full")))
            ):
                self.cancel_trip(admin, trip, f"vehicle rejected: {reason}")
            self._notify(
                car.driver.user, f"Mashinangiz ({car.plate}) rad etildi: {reason}.", kind="vehicle_rejected"
            )
        else:
            self._notify(car.driver.user, f"Mashinangiz ({car.plate}) tasdiqlandi.", kind="vehicle_approved")
        return car

    def record_cash(self, user: m.User, booking_id: uuid.UUID) -> t.Payment:
        """The driver records the passenger's cash payment (an auditable payment record)."""
        b, side = self.booking_for(user, booking_id)
        if side != "driver":
            raise Forbidden("Only the driver records cash payments.")
        if b.payment_method != "cash" or b.status not in ("confirmed", "completed"):
            raise Conflict("Only a confirmed cash booking can be marked as paid.")
        if self.db.scalar(select(t.Payment).where(t.Payment.booking_id == b.id, t.Payment.status == "paid")):
            raise Conflict("This booking is already marked as paid.")
        payment = t.Payment(booking_id=b.id, method="cash", amount=b.total, status="paid", paid_at=self.now)
        self.db.add(payment)
        self.db.flush()
        self._log("payment", payment.id, None, "paid", user, "cash recorded by the driver")
        self._notify(
            b.passenger, f"Naqd toʻlovingiz qayd etildi: {som(b.total)} soʻm.", kind="payment_update"
        )
        return payment

    # ---- the card a passenger means to pay with -------------------------------------------
    #
    # Nothing here can charge anything. Yölçi stores a brand, four digits and an expiry so that a
    # passenger can say how they intend to pay and a driver can be told; the money in the pilot
    # moves as cash in the car. When a provider contract exists the charge will be made by the
    # provider, who holds the card.

    CARD_LIMIT = 5

    def cards(self, user: m.User) -> list[t.PaymentCard]:
        return self._all(
            select(t.PaymentCard)
            .where(t.PaymentCard.user_id == user.id)
            .order_by(t.PaymentCard.is_default.desc(), t.PaymentCard.created_at)
        )

    def add_card(
        self,
        user: m.User,
        *,
        brand: str,
        last4: str,
        expires_month: int,
        expires_year: int,
        holder: str | None,
        make_default: bool,
    ) -> t.PaymentCard:
        if not (len(last4) == 4 and last4.isdigit()):
            raise ValidationFailed("Enter the last four digits of the card.")
        today = self.now.astimezone(self.tz).date()
        if (expires_year, expires_month) < (today.year, today.month):
            raise ValidationFailed("That card has expired.")
        held = self.cards(user)
        if len(held) >= self.CARD_LIMIT:
            raise ValidationFailed(f"You can keep up to {self.CARD_LIMIT} cards.")
        if any(c.last4 == last4 and c.brand == brand for c in held):
            raise Conflict("That card is already saved.")
        first = not held
        card = t.PaymentCard(
            user_id=user.id,
            brand=brand,
            last4=last4,
            expires_month=expires_month,
            expires_year=expires_year,
            holder=holder,
            is_default=make_default or first,
        )
        self.db.add(card)
        self.db.flush()
        if card.is_default:
            self._only_default(user, card)
        return card

    def remove_card(self, user: m.User, card_id: uuid.UUID) -> None:
        card = self.db.get(t.PaymentCard, card_id)
        if card is None or card.user_id != user.id:
            raise NotFound("Card not found.")
        was_default = card.is_default
        self.db.delete(card)
        self.db.flush()
        # Someone has to be the default while any card is left, or the next booking has no answer
        # to "which card did you mean".
        rest = self.cards(user)
        if was_default and rest:
            self._only_default(user, rest[0])

    def default_card(self, user: m.User, card_id: uuid.UUID) -> t.PaymentCard:
        card = self.db.get(t.PaymentCard, card_id)
        if card is None or card.user_id != user.id:
            raise NotFound("Card not found.")
        self._only_default(user, card)
        return card

    def _only_default(self, user: m.User, card: t.PaymentCard) -> None:
        self.db.execute(
            update(t.PaymentCard)
            .where(t.PaymentCard.user_id == user.id, t.PaymentCard.id != card.id)
            .values(is_default=False)
        )
        card.is_default = True
        self.db.flush()

    def earnings(self, user: m.User) -> dict[str, int]:
        """Totals from recorded bookings and payments only (nothing estimated)."""
        d = self.approved_driver(user)
        done = self._all(
            select(t.Booking)
            .join(t.Trip, t.Booking.trip_id == t.Trip.id)
            .where(t.Trip.driver_id == d.id, t.Booking.status == "completed")
        )
        paid_ids = (
            {
                p.booking_id
                for p in self._all(
                    select(t.Payment).where(
                        t.Payment.booking_id.in_([b.id for b in done]), t.Payment.status == "paid"
                    )
                )
            }
            if done
            else set()
        )
        return {
            "completed_bookings": len(done),
            "gross": sum(b.total for b in done),
            "platform_fees": sum(b.commission for b in done),
            "net": sum(b.price for b in done),
            "paid_bookings": len(paid_ids),
            "unpaid_bookings": len(done) - len(paid_ids),
        }

    # --- staff roles, scope and the audit log (app/taxi/access.py) ---------------------------
    def staff_of(self, user: m.User) -> Staff:
        """The live role of a signed-in person, or ``Staff.nobody()``.

        The phone numbers in ``YOLCI_TAXI_ADMIN_PHONES`` are super admins by configuration (that is
        how the owner gets in before any grant exists); everyone else needs a grant row.
        """
        grant = self.db.scalars(
            select(t.StaffRole)
            .where(t.StaffRole.user_id == user.id, t.StaffRole.revoked_at.is_(None))
            .order_by(t.StaffRole.granted_at.desc())
            .limit(1)
        ).first()
        if grant is not None:
            return Staff(role=Role(grant.role), scope=tuple(grant.scope or ()))
        if user.is_admin:
            return Staff(role=Role.SUPER_ADMIN)
        return Staff.nobody()

    def audit(
        self,
        actor: m.User | None,
        staff: Staff | None,
        action: str,
        entity_type: str,
        entity_id: object | None = None,
        *,
        old: dict | None = None,
        new: dict | None = None,
        reason: str | None = None,
    ) -> None:
        """Record an administrative action. Never pass document bytes, codes or tokens."""
        self.db.add(
            t.AuditLog(
                actor_id=actor.id if actor else None,
                actor_role=(staff.role.value if staff and staff.role else None),
                action=action[:40],
                entity_type=entity_type[:24],
                entity_id=None if entity_id is None else str(entity_id)[:40],
                old_value=old,
                new_value=new,
                reason=(reason or None) and reason[:280],
                at=self.now,
            )
        )

    def audit_entries(
        self,
        actor: m.User,
        staff: Staff,
        entity_type: str | None = None,
        entity_id: str | None = None,
        limit: int = 200,
    ) -> list[t.AuditLog]:
        """The audit trail. Staff limited to regions see only their own actions, because an entry
        names a person and an entity they may have no business knowing about."""
        q = select(t.AuditLog).order_by(t.AuditLog.at.desc(), t.AuditLog.id.desc()).limit(limit)
        if entity_type:
            q = q.where(t.AuditLog.entity_type == entity_type)
        if entity_id:
            q = q.where(t.AuditLog.entity_id == entity_id)
        if not staff.everywhere:
            q = q.where(t.AuditLog.actor_id == actor.id)
        return self._all(q)

    # --- scope filters --------------------------------------------------------------------
    def trip_in_scope(self, staff: Staff):
        """A WHERE condition putting ``t.Trip`` inside the scope, or None when unrestricted."""
        if staff.everywhere:
            return None
        ids = list(staff.place_ids())
        return or_(t.Trip.origin_id.in_(ids), t.Trip.destination_id.in_(ids))

    def scoped_trips(self, staff: Staff):
        q = select(t.Trip)
        cond = self.trip_in_scope(staff)
        return q if cond is None else q.where(cond)

    def scoped_bookings(self, staff: Staff):
        q = select(t.Booking)
        cond = self.trip_in_scope(staff)
        return q if cond is None else q.join(t.Trip, t.Booking.trip_id == t.Trip.id).where(cond)

    def scoped_payments(self, staff: Staff):
        q = select(t.Payment)
        cond = self.trip_in_scope(staff)
        if cond is None:
            return q
        return (
            q.join(t.Booking, t.Payment.booking_id == t.Booking.id)
            .join(t.Trip, t.Booking.trip_id == t.Trip.id)
            .where(cond)
        )

    def scoped_complaints(self, staff: Staff):
        q = select(t.Complaint)
        cond = self.trip_in_scope(staff)
        if cond is None:
            return q
        return (
            q.join(t.Booking, t.Complaint.booking_id == t.Booking.id)
            .join(t.Trip, t.Booking.trip_id == t.Trip.id)
            .where(cond)
        )

    def sees_driver(self, staff: Staff, driver: t.DriverProfile) -> bool:
        """A driver who has not said which region they serve is visible platform-wide only; this
        fails closed, so a district operator never sees an application they cannot place."""
        return staff.everywhere or staff.allows_region(driver.service_region)

    def sees_trip(self, staff: Staff, trip: t.Trip) -> bool:
        return staff.allows_route(trip.origin_id, trip.destination_id)

    def sees_booking(self, staff: Staff, booking: t.Booking) -> bool:
        trip = booking.trip or self.db.get(t.Trip, booking.trip_id)
        return trip is not None and self.sees_trip(staff, trip)

    def sees_corridor_end(self, staff: Staff, value: str) -> bool:
        """A fare-rule end: either ``region:<name>`` or a ``Location.id``."""
        if staff.everywhere:
            return True
        if value.startswith("region:"):
            return value[7:] in staff.whole_regions
        return staff.allows_place(value)

    # --- role management (super admin only; the permission is checked in the route) ---------
    def staff_members(self) -> list[t.StaffRole]:
        return self._all(
            select(t.StaffRole)
            .where(t.StaffRole.revoked_at.is_(None))
            .order_by(t.StaffRole.granted_at.desc())
            .limit(200)
        )

    def grant_role(
        self, actor: m.User, staff: Staff, phone: str, role: str, scope: list[str], note: str | None
    ) -> t.StaffRole:
        try:
            wanted = Role(role)
        except ValueError:
            raise ValidationFailed(
                "Unknown role.",
                details=[{"field": "role", "message": f"Choose one of: {', '.join(r.value for r in Role)}."}],
            ) from None
        cleaned = check_scope_entries(wanted, scope)
        user = self.db.scalars(select(m.User).where(m.User.phone == phone)).first()
        if user is None:
            raise NotFound("Nobody has signed in with that phone number yet.")

        previous = self.db.scalars(
            select(t.StaffRole).where(t.StaffRole.user_id == user.id, t.StaffRole.revoked_at.is_(None))
        ).all()
        old = {"role": previous[0].role, "scope": list(previous[0].scope or ())} if previous else None
        for row in previous:  # at most one grant is live per person
            row.revoked_at, row.revoked_by = self.now, actor.id

        grant = t.StaffRole(
            user_id=user.id,
            role=wanted.value,
            scope=cleaned,
            granted_by=actor.id,
            granted_at=self.now,
            note=(note or None) and note[:280],
        )
        self.db.add(grant)
        self.db.flush()
        self.audit(
            actor,
            staff,
            "staff.grant",
            "staff",
            user.id,
            old=old,
            new={"role": wanted.value, "scope": cleaned},
            reason=note,
        )
        self._notify(
            user,
            f"Sizga Yölçi boshqaruv roli berildi: {wanted.value}.",
            kind="role_granted",
        )
        return grant

    def revoke_role(self, actor: m.User, staff: Staff, grant_id: uuid.UUID, reason: str | None) -> None:
        grant = self.db.get(t.StaffRole, grant_id)
        if grant is None or grant.revoked_at is not None:
            raise NotFound("Role grant not found.")
        if grant.user_id == actor.id:
            raise ValidationFailed(
                "You cannot take away your own role.",
                details=[{"field": "grant_id", "message": "Ask another super admin."}],
            )
        grant.revoked_at, grant.revoked_by = self.now, actor.id
        self.audit(
            actor,
            staff,
            "staff.revoke",
            "staff",
            grant.user_id,
            old={"role": grant.role, "scope": list(grant.scope or ())},
            new=None,
            reason=reason,
        )
        user = self.db.get(m.User, grant.user_id)
        self._notify(user, "Yölçi boshqaruv rolingiz bekor qilindi.", kind="role_revoked")
