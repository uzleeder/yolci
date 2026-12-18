"""Seats a driver keeps for women passengers.

They are part of the car's seats, not extra: ``women_seats`` of ``seats_total`` are reserved, and
``women_free`` tracks how many of those are still open, alongside ``seats_free``. A booking records
which block its seats came from so the right counter is given back when it ends.

Revision ID: 0004
Revises: 0003
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("taxi_trips", sa.Column("women_seats", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("taxi_trips", sa.Column("women_free", sa.Integer(), nullable=False, server_default="0"))
    op.add_column(
        "taxi_bookings",
        sa.Column("for_women", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    with op.batch_alter_table("taxi_trips") as batch:
        batch.create_check_constraint("ck_trip_women_seats", "women_seats between 0 and seats_total")
        batch.create_check_constraint("ck_trip_women_free", "women_free between 0 and women_seats")


def downgrade() -> None:
    with op.batch_alter_table("taxi_trips") as batch:
        batch.drop_constraint("ck_trip_women_free", type_="check")
        batch.drop_constraint("ck_trip_women_seats", type_="check")
    op.drop_column("taxi_bookings", "for_women")
    op.drop_column("taxi_trips", "women_free")
    op.drop_column("taxi_trips", "women_seats")
