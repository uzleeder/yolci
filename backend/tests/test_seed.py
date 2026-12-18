"""The demo seeder, which a pilot machine runs again every time the data is refreshed.

Seeding is guarded against running twice over live demo users, but pickup points are shared
reference data that `--remove` deliberately leaves behind, so they are the one thing a second
run can duplicate. It did: every remove-and-seed cycle added another copy of every point, and
by the sixth cycle a driver publishing a ride was offered the Sariosiyo bus station six times.
"""

from __future__ import annotations

import sys
from pathlib import Path

from sqlalchemy import func, select

from app.db import taxi_models as m

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import seed_demo  # noqa: E402


def _points(db) -> list[tuple[str, str]]:
    return sorted(db.execute(select(m.PickupPoint.location_id, m.PickupPoint.name)).all())


def test_seeding_twice_leaves_one_of_every_pickup_point(db_factory):
    with db_factory() as db:
        seed_demo.seed(db)
        db.commit()
        first = _points(db)
        assert first, "the seeder should lay down pickup points"

    with db_factory() as db:
        seed_demo.remove(db)
        db.commit()
        seed_demo.seed(db)
        db.commit()
        assert _points(db) == first

    with db_factory() as db:
        dupes = db.execute(
            select(m.PickupPoint.location_id, m.PickupPoint.name)
            .group_by(m.PickupPoint.location_id, m.PickupPoint.name)
            .having(func.count() > 1)
        ).all()
        assert dupes == []


def test_removing_keeps_the_pickup_points_a_real_trip_may_point_at(db_factory):
    with db_factory() as db:
        seed_demo.seed(db)
        db.commit()
        before = _points(db)
        seed_demo.remove(db)
        db.commit()
        assert _points(db) == before
