"""TGO: vehicle approval and year, journey boarding status, route switches, complaint assignment

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-16 10:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD_TRIP = "status in ('draft','published','full','in_progress','completed','cancelled')"
NEW_TRIP = "status in ('draft','published','full','boarding','in_progress','completed','cancelled')"


def upgrade() -> None:
    with op.batch_alter_table("taxi_vehicles") as b:
        b.add_column(sa.Column("year", sa.Integer(), nullable=True))
        b.add_column(sa.Column("status", sa.String(10), server_default="submitted", nullable=False))
        b.add_column(sa.Column("status_reason", sa.String(280), nullable=True))
        b.create_check_constraint("ck_vehicle_status", "status in ('submitted','approved','rejected')")
    # Cars of drivers who are already approved were checked together with the driver.
    op.execute(
        "UPDATE taxi_vehicles SET status = 'approved' WHERE driver_id IN "
        "(SELECT id FROM taxi_driver_profiles WHERE status = 'approved')"
    )
    with op.batch_alter_table("taxi_trips") as b:
        b.drop_constraint("ck_trip_status", type_="check")
        b.create_check_constraint("ck_trip_status", NEW_TRIP)
    with op.batch_alter_table("taxi_fare_rules") as b:
        b.add_column(sa.Column("enabled", sa.Boolean(), server_default=sa.true(), nullable=False))
    with op.batch_alter_table("taxi_complaints") as b:
        b.add_column(sa.Column("assigned_to", sa.Uuid(), nullable=True))
        b.create_foreign_key("fk_complaint_assigned_to", "users", ["assigned_to"], ["id"], ondelete="SET NULL")


def downgrade() -> None:
    with op.batch_alter_table("taxi_complaints") as b:
        b.drop_constraint("fk_complaint_assigned_to", type_="foreignkey")
        b.drop_column("assigned_to")
    with op.batch_alter_table("taxi_fare_rules") as b:
        b.drop_column("enabled")
    op.execute("UPDATE taxi_trips SET status = 'full' WHERE status = 'boarding'")
    with op.batch_alter_table("taxi_trips") as b:
        b.drop_constraint("ck_trip_status", type_="check")
        b.create_check_constraint("ck_trip_status", OLD_TRIP)
    with op.batch_alter_table("taxi_vehicles") as b:
        b.drop_constraint("ck_vehicle_status", type_="check")
        b.drop_column("status_reason")
        b.drop_column("status")
        b.drop_column("year")
