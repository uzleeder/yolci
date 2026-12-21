"""Seats with names, a timed hold, a boarding code, and a cutoff for cars that wait to fill.

What the Sariosiyo pilot document asks for and the schema could not hold. A booking knew it had
two seats but not *which* two, so a driver's list could not say B1 and B2 and a seat map could
not be drawn from anything real. A passenger's seats were taken the moment they tapped, with no
window in which to read the fare, and no window that could expire. A driver had no way to check
a passenger in, so nothing could say "2 of 2 present" or stop a car leaving with a seat
unaccounted for. And a car that waits for its last seat had no hour by which it leaves anyway.

The old bookings keep working: this adds a seat row per seat of every trip that has not left,
assigns the seats of every live booking in label order, and gives those bookings a boarding
code. Seats of a trip that has already gone are not reconstructed -- nobody can board it.

Revision ID: 0007
Revises: 0006
"""

from __future__ import annotations

import secrets
import uuid

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

ACTIVE = ("held", "pending", "awaiting_payment", "confirmed")


def _labels(total: int) -> list[str]:
    out = ["A1"]
    for row in "BCD":
        for n in (1, 2, 3):
            if len(out) >= total:
                return out[:total]
            out.append(f"{row}{n}")
    return out[:total]


def upgrade() -> None:
    op.create_table(
        "taxi_trip_seats",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("trip_id", sa.Uuid(), sa.ForeignKey("taxi_trips.id", ondelete="CASCADE"), nullable=False),
        sa.Column("label", sa.String(length=3), nullable=False),
        sa.Column("for_women", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        sa.Column(
            "booking_id", sa.Uuid(), sa.ForeignKey("taxi_bookings.id", ondelete="SET NULL"), nullable=True
        ),
        sa.UniqueConstraint("trip_id", "label", name="uq_trip_seat_label"),
    )
    op.create_index("ix_trip_seat_booking", "taxi_trip_seats", ["booking_id"])

    with op.batch_alter_table("taxi_bookings") as b:
        b.add_column(sa.Column("boarding_code", sa.String(length=6), nullable=True))
        b.add_column(sa.Column("boarded_at", sa.DateTime(timezone=True), nullable=True))
    with op.batch_alter_table("taxi_trips") as b:
        b.add_column(
            sa.Column("fills_when_full", sa.Boolean(), nullable=False, server_default=sa.text("0"))
        )
        b.add_column(sa.Column("latest_at", sa.DateTime(timezone=True), nullable=True))

    _backfill()


def _backfill() -> None:
    """Give every trip that has not left a seat map, and every live booking its seats."""
    conn = op.get_bind()
    trips = conn.execute(
        sa.text(
            "select id, seats_total, women_seats from taxi_trips "
            "where status in ('draft','published','full','boarding')"
        )
    ).all()
    for trip_id, total, women in trips:
        labels = _labels(int(total))
        # The women's block sits at the back of the car, which is where it sits in practice.
        women_from = len(labels) - int(women or 0)
        rows = [
            {
                "id": str(uuid.uuid4()),
                "trip_id": trip_id,
                "label": label,
                "for_women": i >= women_from,
                "booking_id": None,
            }
            for i, label in enumerate(labels)
        ]
        taken = conn.execute(
            sa.text(
                "select id, seats, for_women from taxi_bookings "
                "where trip_id = :t and status in :s order by created_at"
            ).bindparams(sa.bindparam("s", expanding=True)),
            {"t": trip_id, "s": list(ACTIVE)},
        ).all()
        for booking_id, seats, for_women in taken:
            want = [r for r in rows if r["booking_id"] is None and bool(r["for_women"]) == bool(for_women)]
            # A booking made before the women's block existed can land anywhere that is free.
            if len(want) < int(seats):
                want = [r for r in rows if r["booking_id"] is None]
            for r in want[: int(seats)]:
                r["booking_id"] = booking_id
            conn.execute(
                sa.text("update taxi_bookings set boarding_code = :c where id = :b and boarding_code is null"),
                {"c": f"{secrets.randbelow(1000000):06d}", "b": booking_id},
            )
        conn.execute(sa.text(
            "insert into taxi_trip_seats (id, trip_id, label, for_women, booking_id) "
            "values (:id, :trip_id, :label, :for_women, :booking_id)"
        ), rows)


def downgrade() -> None:
    with op.batch_alter_table("taxi_trips") as b:
        b.drop_column("latest_at")
        b.drop_column("fills_when_full")
    with op.batch_alter_table("taxi_bookings") as b:
        b.drop_column("boarded_at")
        b.drop_column("boarding_code")
    op.drop_index("ix_trip_seat_booking", table_name="taxi_trip_seats")
    op.drop_table("taxi_trip_seats")
