"""The migrations must build the same database the models describe.

The test suite builds its schema straight from the models, so a migration can drift from them
without a single test noticing -- which is how ``stay_events.id`` once reached a development
database as a BIGINT, a type SQLite will not auto-increment, so every insert failed there while
every test passed. These run the migrations for real and check the result.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import CheckConstraint, Integer, insert, inspect, select

from app.db.models import Base, User
from app.db.session import make_engine

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture
def migrated(tmp_path):
    """A database built by the migrations, not by ``create_all``."""
    url = f"sqlite:///{tmp_path / 'migrated.db'}"
    cfg = Config(str(ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "migrations"))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")
    engine = make_engine(url)
    yield engine
    engine.dispose()


def test_the_migrations_build_every_table_the_models_describe(migrated):
    built = set(inspect(migrated).get_table_names())
    described = set(Base.metadata.tables)
    assert described - built == set(), "a model has no table in the migrations"


def test_every_table_has_the_columns_its_model_has(migrated):
    inspector = inspect(migrated)
    for name, table in Base.metadata.tables.items():
        if name not in inspector.get_table_names():
            continue
        built = {c["name"] for c in inspector.get_columns(name)}
        assert set(table.columns.keys()) - built == set(), f"{name} is missing columns"


def test_an_auto_numbered_id_is_a_type_sqlite_will_number(migrated):
    """What the BIGINT slip broke.

    SQLite numbers a primary key for you only when its declared type is exactly INTEGER; a
    BIGINT column looks right, passes every model-built test, and then refuses every insert.
    Each whole-number primary key the migrations build is checked, so the next one written the
    wrong way is caught here rather than in somebody's browser.
    """
    inspector = inspect(migrated)
    for name, table in Base.metadata.tables.items():
        keys = list(table.primary_key.columns)
        if len(keys) != 1 or not isinstance(keys[0].type, Integer) or keys[0].autoincrement is False:
            continue
        built = next(c for c in inspector.get_columns(name) if c["name"] == keys[0].name)
        assert str(built["type"]) == "INTEGER", (
            f"{name}.{keys[0].name} was built as {built['type']}; SQLite numbers only INTEGER. "
            "Use sa.BigInteger().with_variant(sa.Integer(), 'sqlite') in the migration."
        )


def test_every_check_constraint_says_what_the_model_says(migrated):
    """What the "held" slip broke.

    A column's type is not the only thing a migration can leave behind. Release 0007 gave the
    pilot its seat hold and taught the model a tenth booking status, but left the CHECK
    constraint on the database listing nine. Every model-built test passed, and every booking
    made against a real database failed on insert.

    Comparing the constraint text catches any status, method or category a model gains and a
    migration forgets.
    """
    inspector = inspect(migrated)

    def tidy(sql: str) -> str:
        return " ".join(sql.replace('"', "'").split()).strip("() ")

    missing: list[str] = []
    for name, table in Base.metadata.tables.items():
        if name not in inspector.get_table_names():
            continue
        built = {c["name"]: tidy(c["sqltext"]) for c in inspector.get_check_constraints(name)}
        for c in table.constraints:
            if not isinstance(c, CheckConstraint) or not c.name:
                continue
            want = tidy(str(c.sqltext))
            if c.name not in built:
                missing.append(f"{name}.{c.name} is not in the database at all")
            elif built[c.name] != want:
                missing.append(f"{name}.{c.name}\n  database: {built[c.name]}\n  model:    {want}")
    assert not missing, "a migration disagrees with its model:\n" + "\n".join(missing)


def test_a_booking_can_be_held(migrated):
    """The exact row that failed: seats held for a passenger reading the fare."""
    from app.db import taxi_models as t

    passenger, driver, vehicle, profile, trip = (uuid.UUID(int=n) for n in (11, 12, 13, 14, 15))
    with migrated.begin() as db:
        for who, name in ((passenger, "Passenger"), (driver, "Driver")):
            db.execute(insert(User.__table__).values(id=who, display_name=name, is_active=True))
        db.execute(
            insert(t.DriverProfile.__table__).values(
                id=profile,
                user_id=driver,
                full_name="Driver",
                status="approved",
                service_region="Surxondaryo viloyati",
            )
        )
        db.execute(
            insert(t.Vehicle.__table__).values(
                id=vehicle,
                driver_id=profile,
                make_model="Chevrolet Cobalt",
                color="White",
                plate="01A111AA",
                seats=4,
            )
        )
        db.execute(
            insert(t.Trip.__table__).values(
                id=trip,
                driver_id=profile,
                vehicle_id=vehicle,
                origin_id="district-surxondaryo-sariosiyo",
                destination_id="district-surxondaryo-denov",
                departs_at=datetime(2027, 1, 1, 9, 0, tzinfo=UTC),
                seats_total=4,
                seats_free=4,
                seat_price=45_000,
                status="published",
            )
        )
        db.execute(
            insert(t.Booking.__table__).values(
                id=uuid.UUID(int=16),
                passenger_id=passenger,
                trip_id=trip,
                source="trip",
                seats=1,
                price=45_000,
                commission=2_250,
                payment_method="cash",
                status="held",
            )
        )
        held = db.execute(select(t.Booking.__table__)).all()
    assert len(held) == 1 and held[0].status == "held"


def test_the_stay_event_log_can_actually_be_written(migrated):
    """The exact row that failed: a status change with no id of its own."""
    from app.db import stay_models as t

    prop, room, stay, guest = (uuid.UUID(int=n) for n in (1, 2, 3, 4))
    with migrated.begin() as db:
        db.execute(insert(User.__table__).values(id=guest, display_name="Guest", is_active=True))
        db.execute(
            insert(t.Property.__table__).values(
                id=prop,
                region="Surxondaryo viloyati",
                location_id="district-surxondaryo-sariosiyo",
                name="Test",
                phone="+998901234567",
                amenities=[],
                is_active=True,
            )
        )
        db.execute(
            insert(t.Room.__table__).values(
                id=room, property_id=prop, name="Room", price=1, capacity=1, count=1, is_active=True
            )
        )
        db.execute(
            insert(t.Stay.__table__).values(
                id=stay,
                room_id=room,
                guest_id=guest,
                from_date=date(2027, 1, 1),
                to_date=date(2027, 1, 2),
                guests=1,
                status="requested",
                price=1,
                pay_method="cash",
            )
        )
        db.execute(insert(t.StayEvent.__table__).values(stay_id=stay, status="requested"))
        written = db.execute(select(t.StayEvent.__table__)).all()
    assert len(written) == 1 and written[0].id is not None
