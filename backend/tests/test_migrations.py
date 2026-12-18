"""The migrations must build the same database the models describe.

The test suite builds its schema straight from the models, so a migration can drift from them
without a single test noticing -- which is how ``stay_events.id`` once reached a development
database as a BIGINT, a type SQLite will not auto-increment, so every insert failed there while
every test passed. These run the migrations for real and check the result.
"""

from __future__ import annotations

import uuid
from datetime import date
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Integer, insert, inspect, select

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
