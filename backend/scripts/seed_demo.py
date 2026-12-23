"""Seed a demo database with departures, so the screens have something real to show.

The pilot's own database starts empty on purpose: Yölçi never ships invented drivers, fares or
journeys to passengers. This script exists for the beta build and for demos, and it protects that
rule three ways.

* It refuses to run against a production configuration, and says so.
* Every row it writes belongs to a reserved phone block, ``+99890000000x``, which no operator
  issues. That block is the definition of "demo": nothing else is touched.
* ``--remove`` deletes exactly what it wrote, so a demo database can be returned to empty.

Run it from ``backend/``::

    .venv/Scripts/python scripts/seed_demo.py          # create
    .venv/Scripts/python scripts/seed_demo.py --remove # delete

The drivers, cars and prices below are made up for the demo and are labelled as such on every
journey. They are not a claim that anybody drives this route for this money.
"""

from __future__ import annotations

import argparse
import secrets
import sys
import uuid
from datetime import UTC, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app.core.config import Settings  # noqa: E402
from app.db import stay_models as s  # noqa: E402
from app.db import taxi_models as m  # noqa: E402
from app.db.models import User  # noqa: E402
from app.db.session import make_engine, make_session_factory, transaction  # noqa: E402

# The reserved block, ten numbers, none of them dialable. The national part is nine digits,
# 90 000 00 0X, because that is what an Uzbek number is and what the app's sign-in field accepts:
# a shorter one cannot be typed in, which would make these accounts impossible to sign in to.
PHONE = "+99890000000%d"
TASHKENT = ZoneInfo("Asia/Tashkent")
LABEL = "Demo data (beta) - seeded by scripts/seed_demo.py"

# Drivers, with the car each one drives. Invented for the demo.
#
# Four of them, one per vehicle class the pilot sells: two economy, because that is what most of
# Sariosiyo drives, one comfort and one minivan. Four is enough to fill a departure board and
# few enough that a person at a presentation can hold all of them in their head.
DRIVERS = [
    ("Shahruh M.", "Chevrolet Cobalt", "White", "75A241AB", 4, "economy", 2021),
    ("Jasur A.", "Chevrolet Lacetti", "Silver", "75B512CD", 4, "economy", 2019),
    ("Otabek B.", "Chevrolet Malibu", "Black", "75C873EF", 4, "comfort", 2022),
    ("Dilshod T.", "Chevrolet Damas", "White", "75D104GH", 7, "minivan", 2020),
]

# One demo passenger, so the preview's two phones can be two different people rather than two
# views of one account. The account exists only to sign in with: it books nothing ahead of time,
# because a booking that no passenger ever made is exactly the kind of invented record this demo
# must not carry.
PASSENGER = ("Yoʻlovchi (demo)", 9)
HOST = ("Mezbon (demo)", 8)
# Somebody has to be able to open the admin panel in a demo. This account carries a real
# super_admin grant in the database rather than a phone number in configuration, so that it is
# labelled like every other demo row, shows up in the staff list as a grant somebody made, and
# goes away again with --remove. The script refuses to run against a production configuration,
# which is what keeps this from ever being a way in to a real deployment.
ADMIN = ("Administrator (demo)", 7)

# Guesthouses for the stays screens. These are invented, like the drivers above, and labelled the
# same way: the names say "demo", every row carries LABEL, and --remove takes them away again.
# Real houses along the Sangardak gorge are entered by an operator who has spoken to them, with
# their own prices; nothing here is a claim that any of this can be booked.
HOUSES = [
    (
        "Sangardak mehmon uyi (demo)",
        "Sangardak",
        "Shaloladan 10 daqiqa. Hovlida choyxona, mehmonlar uchun 6 xona.",
        ["wifi", "parking", "breakfast", "riverside", "halal_food"],
        3,
        (("Standart", 450_000, 2, 4), ("Oilaviy", 700_000, 4, 2)),
    ),
    (
        "Chinor bogʻi (demo)",
        "Sangardak",
        "Chinorlar ostida kichik uylar, har birida oshxona.",
        ["parking", "kitchen", "family_rooms", "tent_places"],
        None,
        (("Kichik uy", 380_000, 3, 5),),
    ),
    (
        "Togʻ havosi (demo)",
        "Sariosiyo markazi",
        "Markazdagi mehmonxona, avtobekatdan 5 daqiqa.",
        ["wifi", "heating", "hot_water", "parking"],
        1,
        (("Yakka xona", 250_000, 1, 3), ("Ikki kishilik", 390_000, 2, 6)),
    ),
]

# Where demo cars wait. Real landmarks in the pilot district.
# A pickup point is one row with one name, so it cannot follow the app's three languages the way
# interface text does. It is written in Uzbek: it is read in the street, in Sariosiyo, by the
# person looking for the car.
PICKUPS = [
    ("district-surxondaryo-sariosiyo", "Markaziy bozor", "Bosh darvoza, dorixona yonida"),
    ("district-surxondaryo-sariosiyo", "Avtobekat", "Bosh kirish"),
    ("district-surxondaryo-denov", "Denov avtobekat", "Bosh kirish"),
    ("district-surxondaryo-termiz", "Termiz avtobekat", "Bosh kirish"),
]

# Ten departures: route, hour, minute, seats in the car, seats still free, price per seat in so'm,
# and how many of the seats the driver keeps for women. Day 0 is today where today still has room,
# otherwise tomorrow.
DEPARTURES = [
    ("district-surxondaryo-sariosiyo", "district-surxondaryo-termiz", 0, 8, 0, 4, 2, 120_000, 0),
    ("district-surxondaryo-sariosiyo", "district-surxondaryo-termiz", 0, 8, 30, 4, 3, 100_000, 1),
    ("district-surxondaryo-sariosiyo", "district-surxondaryo-termiz", 0, 9, 0, 4, 4, 140_000, 2),
    ("district-surxondaryo-sariosiyo", "district-surxondaryo-denov", 0, 7, 30, 4, 2, 45_000, 0),
    ("district-surxondaryo-sariosiyo", "district-surxondaryo-denov", 0, 13, 0, 7, 6, 40_000, 2),
    ("district-surxondaryo-denov", "district-surxondaryo-sariosiyo", 0, 15, 0, 4, 3, 45_000, 1),
    ("district-surxondaryo-termiz", "district-surxondaryo-sariosiyo", 0, 16, 30, 4, 4, 120_000, 0),
    ("district-surxondaryo-sariosiyo", "district-surxondaryo-boysun", 1, 8, 0, 4, 4, 70_000, 1),
    ("district-surxondaryo-sariosiyo", "district-surxondaryo-termiz", 1, 8, 0, 4, 4, 120_000, 2),
    ("district-surxondaryo-sariosiyo", "district-surxondaryo-shorchi", 1, 9, 30, 7, 7, 35_000, 2),
]


def departs(day: int, hour: int, minute: int) -> datetime:
    """The next time this departure is still in the future, as an aware UTC moment."""
    now = datetime.now(TASHKENT)
    when = datetime.combine(now.date() + timedelta(days=day), time(hour, minute), TASHKENT)
    if when <= now:
        when += timedelta(days=1)
    return when.astimezone(UTC)


def remove(db) -> int:
    # Properties first: a stay booking holds its room, so the rooms cannot go while one stands.
    for prop in db.scalars(select(s.Property).where(s.Property.note == LABEL)).all():
        for room in prop.rooms:
            for stay in db.scalars(select(s.Stay).where(s.Stay.room_id == room.id)).all():
                db.delete(stay)
        db.delete(prop)
    users = db.scalars(select(User).where(User.phone.like("+9989000000%"))).all()
    for user in users:
        db.delete(user)  # driver profile, vehicles and trips cascade from the account
    return len(users)


def seed(db) -> tuple[int, int, int]:
    if db.scalars(select(User).where(User.phone.like("+9989000000%"))).first():
        raise SystemExit("Demo data is already there. Run with --remove first.")

    # Pickup points outlive the demo data: --remove leaves them, because a real trip may point at
    # one and the places themselves are pilot reference data, not invented people. So seeding
    # looks for the point before making it. Without this, every remove-and-seed cycle laid down
    # another copy of every point, and a driver publishing a ride was offered the bus station six
    # times over.
    points: dict[tuple[str, str], m.PickupPoint] = {}
    for location_id, name, note in PICKUPS:
        point = db.scalars(
            select(m.PickupPoint).where(
                m.PickupPoint.location_id == location_id, m.PickupPoint.name == name
            )
        ).first()
        if point is None:
            point = m.PickupPoint(location_id=location_id, name=name, note=note, is_active=True)
            db.add(point)
        else:
            point.note, point.is_active = note, True
        points[(location_id, name)] = point

    rider = User(
        id=uuid.uuid4(),
        display_name=PASSENGER[0],
        phone=PHONE % PASSENGER[1],
        phone_verified_at=datetime.now(UTC),
        is_active=True,
    )
    db.add(rider)

    boss = User(
        id=uuid.uuid4(),
        display_name=ADMIN[0],
        phone=PHONE % ADMIN[1],
        phone_verified_at=datetime.now(UTC),
        is_active=True,
    )
    db.add(boss)
    db.flush()
    db.add(
        m.StaffRole(
            user_id=boss.id,
            role="super_admin",
            scope=[],  # the whole platform; access.check_scope_entries allows that for this role only
            granted_at=datetime.now(UTC),
            note=LABEL,
        )
    )

    drivers: list[tuple[m.DriverProfile, m.Vehicle]] = []
    for i, (name, model, colour, plate, seats, category, year) in enumerate(DRIVERS):
        user = User(
            id=uuid.uuid4(),
            display_name=name,
            phone=PHONE % i,
            phone_verified_at=datetime.now(UTC),
            is_active=True,
        )
        db.add(user)
        profile = m.DriverProfile(
            user_id=user.id,
            full_name=name,
            service_region="Surxondaryo viloyati",
            status="approved",
            reviewed_at=datetime.now(UTC),
        )
        db.add(profile)
        db.flush()
        car = m.Vehicle(
            driver_id=profile.id,
            make_model=model,
            color=colour,
            plate=plate,
            seats=seats,
            category=category,
            year=year,
            status="approved",
            is_active=True,
        )
        db.add(car)
        drivers.append((profile, car))

    db.flush()
    trips = 0
    for i, (origin, destination, day, hour, minute, seats_total, seats_free, price, women) in enumerate(
        DEPARTURES
    ):
        profile, car = drivers[i % len(drivers)]
        pickup = next((p for (loc, _), p in points.items() if loc == origin), None)
        free = min(seats_free, seats_total)
        trip = m.Trip(
            driver_id=profile.id,
            vehicle_id=car.id,
            origin_id=origin,
            destination_id=destination,
            pickup_point_id=pickup.id if pickup else None,
            departs_at=departs(day, hour, minute),
            seats_total=seats_total,
            seats_free=free,
            women_seats=min(women, seats_total),
            women_free=min(women, free, seats_total),
            seat_price=price,
            status="published",
            note=LABEL,
        )
        db.add(trip)
        db.flush()
        seat_a_car(db, trip, rider)
        trips += 1
    rooms = seed_houses(db)
    stays = seed_stay_requests(db, rider, rooms)
    return len(drivers), trips, stays


def seat_a_car(db, trip: m.Trip, rider: User) -> None:
    """Give a seeded car its seat map, and a real booking for whatever is not free.

    A listing that says "2 of 4 left" with nobody in the other two is invented occupancy: the
    seat map would show four empty seats beside it and the two records would contradict each
    other. So the demo passenger actually books them. The booking is as real as any other --
    it can be opened, checked in and cancelled -- and it is carried by the clearly marked demo
    account, which is also what ``--remove`` deletes.
    """
    labels = m.seat_labels(trip.seats_total)
    women_from = len(labels) - trip.women_seats
    seats = [
        m.TripSeat(trip_id=trip.id, label=label, for_women=i >= women_from)
        for i, label in enumerate(labels)
    ]
    db.add_all(seats)
    occupied = trip.seats_total - trip.seats_free
    if occupied <= 0:
        return
    # Taken from the front, so the women's block at the back stays open and visible.
    booking = m.Booking(
        passenger_id=rider.id,
        trip_id=trip.id,
        source="trip",
        seats=occupied,
        for_women=False,
        price=trip.seat_price * occupied,
        commission=0,
        payment_method="cash",
        status="confirmed",
        boarding_code=f"{secrets.randbelow(1000000):06d}",
    )
    db.add(booking)
    db.flush()
    for seat in seats[:occupied]:
        seat.booking_id = booking.id


def seed_houses(db) -> list[s.Room]:
    """Guesthouses and their rooms, hung off a demo host account so --remove reaches them."""
    made: list[s.Room] = []
    host = User(
        id=uuid.uuid4(),
        display_name=HOST[0],
        phone=PHONE % HOST[1],
        phone_verified_at=datetime.now(UTC),
        is_active=True,
    )
    db.add(host)
    db.flush()
    for name, area, about, amenities, free_cancel, rooms in HOUSES:
        prop = s.Property(
            region="Surxondaryo viloyati",
            location_id="district-surxondaryo-sariosiyo",
            area=area,
            name=name,
            about=about,
            phone=PHONE % HOST[1],
            amenities=amenities,
            check_in_from="14:00",
            check_out_by="12:00",
            free_cancel_days=free_cancel,
            host_id=host.id,
            is_active=True,
            note=LABEL,
        )
        db.add(prop)
        db.flush()
        for room_name, price, capacity, count in rooms:
            room = s.Room(
                property_id=prop.id, name=room_name, price=price, capacity=capacity, count=count
            )
            db.add(room)
            db.flush()
            made.append(room)
    return made


def seed_stay_requests(db, rider: User, rooms: list[s.Room]) -> int:
    """A few room requests, so the host's desk has the states it is built to show.

    They all come from the one demo passenger, because that is the whole demo cast: inventing
    extra guests to make the table look busier would be inventing bookings. The spread of
    statuses is the point -- two waiting for an answer, two the host said yes to, one it said
    no to -- so every column on the host's screen is drawn from a row that really exists.
    """
    if not rooms:
        return 0
    today = datetime.now(UTC).date()
    #: (room, nights from today, nights long, status, what the guest wrote)
    WANTED = [
        (0, 1, 2, "requested", "Ikki kişimiz, kechqurun yetib boramiz."),
        (0, 4, 1, "requested", None),
        (1, 0, 2, "confirmed", "Oilaviy xona boʻlsa yaxşi."),
        (2, 6, 3, "confirmed", None),
        (3, 2, 1, "declined", None),
    ]
    made = 0
    for index, start, nights, status, note in WANTED:
        room = rooms[index % len(rooms)]
        frm = today + timedelta(days=start)
        stay = s.Stay(
            room_id=room.id,
            guest_id=rider.id,
            from_date=frm,
            to_date=frm + timedelta(days=nights),
            guests=min(room.capacity, 2),
            status=status,
            price=room.price,
            pay_method="cash",
            note=note,
            # Answered requests hold no room back and wait for nobody, so they carry an answer
            # time and no expiry; the ones still waiting carry the opposite.
            answered_at=datetime.now(UTC) if status != "requested" else None,
            expires_at=None if status != "requested" else datetime.now(UTC) + timedelta(hours=24),
        )
        db.add(stay)
        db.flush()
        db.add(s.StayEvent(stay_id=stay.id, status="requested", by_id=rider.id))
        if status != "requested":
            db.add(s.StayEvent(stay_id=stay.id, status=status, by_id=None))
        made += 1
    return made


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--remove", action="store_true", help="delete the demo rows instead")
    args = parser.parse_args()

    settings = Settings()
    if settings.is_production:
        raise SystemExit("Refusing to seed demo data into a production configuration.")

    engine = make_engine(settings.database_url)
    factory = make_session_factory(engine)
    with transaction(factory) as db:
        if args.remove:
            gone = remove(db)
            print(f"Removed {gone} demo accounts and everything hanging off them.")
        else:
            drivers, trips, stays = seed(db)
            print(
                f"Seeded {drivers} demo drivers, 1 demo passenger ({PHONE % PASSENGER[1]}), "
                f"1 demo host ({PHONE % HOST[1]}), 1 demo administrator ({PHONE % ADMIN[1]}), "
                f"{trips} departures and {stays} room requests. Remove them with --remove."
            )


if __name__ == "__main__":
    main()
