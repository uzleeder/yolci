"""TGO: journey drafts, vehicle categories, driver service area, in-app notifications, SMS codes

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-15 10:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UTC_TS = sa.DateTime(timezone=True)
BIG_ID = sa.BigInteger().with_variant(sa.Integer(), "sqlite")
OLD_TRIP = "status in ('published','full','in_progress','completed','cancelled')"
NEW_TRIP = "status in ('draft','published','full','in_progress','completed','cancelled')"


def upgrade() -> None:
    with op.batch_alter_table("taxi_vehicles") as b:
        b.add_column(sa.Column("category", sa.String(10), server_default="economy", nullable=False))
        b.create_check_constraint("ck_vehicle_category", "category in ('economy','comfort','minivan')")
    with op.batch_alter_table("taxi_driver_profiles") as b:
        b.add_column(sa.Column("service_region", sa.String(80), nullable=True))
    with op.batch_alter_table("taxi_trips") as b:
        b.drop_constraint("ck_trip_status", type_="check")
        b.create_check_constraint("ck_trip_status", NEW_TRIP)
    op.create_table(
        "taxi_notifications",
        sa.Column("id", BIG_ID, primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("text", sa.String(1000), nullable=False),
        sa.Column("telegram_status", sa.String(16), nullable=False),
        sa.Column("sent_at", UTC_TS, nullable=True),
        sa.Column("read_at", UTC_TS, nullable=True),
        sa.Column("created_at", UTC_TS, nullable=False),
        sa.CheckConstraint(
            "telegram_status in ('queued','sent','failed','not_configured','no_telegram')",
            name="ck_notification_telegram",
        ),
    )
    op.create_index("ix_notification_user_created", "taxi_notifications", ["user_id", "created_at"])
    op.create_table(
        "taxi_otp_codes",
        sa.Column("id", BIG_ID, primary_key=True, autoincrement=True),
        sa.Column("phone", sa.String(20), nullable=False),
        sa.Column("salt", sa.String(32), nullable=False),
        sa.Column("code_hash", sa.String(64), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("created_at", UTC_TS, nullable=False),
        sa.Column("expires_at", UTC_TS, nullable=False),
        sa.Column("used_at", UTC_TS, nullable=True),
    )
    op.create_index("ix_otp_phone_created", "taxi_otp_codes", ["phone", "created_at"])


def downgrade() -> None:
    op.drop_table("taxi_otp_codes")
    op.drop_table("taxi_notifications")
    op.execute("DELETE FROM taxi_trips WHERE status = 'draft'")
    with op.batch_alter_table("taxi_trips") as b:
        b.drop_constraint("ck_trip_status", type_="check")
        b.create_check_constraint("ck_trip_status", OLD_TRIP)
    with op.batch_alter_table("taxi_driver_profiles") as b:
        b.drop_column("service_region")
    with op.batch_alter_table("taxi_vehicles") as b:
        b.drop_constraint("ck_vehicle_category", type_="check")
        b.drop_column("category")
