"""taxi pilot: Telegram accounts, drivers, trips, requests, offers, bookings, payments

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-14 12:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UTC_TS = sa.DateTime(timezone=True)
BIG_ID = sa.BigInteger().with_variant(sa.Integer(), "sqlite")
JSON = sa.JSON().with_variant(sa.dialects.postgresql.JSONB(), "postgresql")
BOOKING_STATUSES = (
    "pending",
    "awaiting_payment",
    "confirmed",
    "completed",
    "rejected",
    "expired",
    "cancelled_by_passenger",
    "cancelled_by_driver",
    "no_show",
)


def _stamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", UTC_TS, server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", UTC_TS, server_default=sa.func.now(), nullable=False),
    ]


def upgrade() -> None:
    with op.batch_alter_table("users") as b:
        b.alter_column("email", existing_type=sa.String(254), nullable=True)
        b.alter_column("password_hash", existing_type=sa.String(255), nullable=True)
        b.add_column(sa.Column("phone", sa.String(20), nullable=True))
        b.add_column(sa.Column("telegram_id", sa.BigInteger(), nullable=True))
        b.add_column(sa.Column("phone_verified_at", UTC_TS, nullable=True))
        b.add_column(sa.Column("is_admin", sa.Boolean(), server_default=sa.false(), nullable=False))
        b.create_unique_constraint("uq_users_phone", ["phone"])
        b.create_unique_constraint("uq_users_telegram_id", ["telegram_id"])

    op.create_table(
        "taxi_telegram_logins",
        sa.Column("id", BIG_ID, primary_key=True, autoincrement=True),
        sa.Column("code_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("telegram_id", sa.BigInteger(), nullable=True),
        sa.Column("phone", sa.String(20), nullable=True),
        sa.Column("first_name", sa.String(80), nullable=True),
        sa.Column("created_at", UTC_TS, nullable=False),
        sa.Column("expires_at", UTC_TS, nullable=False),
        sa.CheckConstraint(
            "status in ('pending','awaiting_contact','verified','consumed')", name="ck_tg_login_status"
        ),
    )
    op.create_index("ix_tg_login_telegram", "taxi_telegram_logins", ["telegram_id"])

    op.create_table(
        "taxi_driver_profiles",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True
        ),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("status_reason", sa.String(280), nullable=True),
        sa.Column("reviewed_by", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("reviewed_at", UTC_TS, nullable=True),
        *_stamps(),
        sa.CheckConstraint(
            "status in ('draft','submitted','approved','rejected','suspended')", name="ck_driver_status"
        ),
    )
    op.create_index("ix_driver_status", "taxi_driver_profiles", ["status"])

    op.create_table(
        "taxi_vehicles",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "driver_id",
            sa.Uuid(),
            sa.ForeignKey("taxi_driver_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("make_model", sa.String(60), nullable=False),
        sa.Column("color", sa.String(30), nullable=False),
        sa.Column("plate", sa.String(16), nullable=False, unique=True),
        sa.Column("seats", sa.Integer(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        *_stamps(),
        sa.CheckConstraint("seats between 1 and 8", name="ck_vehicle_seats"),
    )

    op.create_table(
        "taxi_driver_documents",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "driver_id",
            sa.Uuid(),
            sa.ForeignKey("taxi_driver_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(24), nullable=False),
        sa.Column("content_type", sa.String(16), nullable=False),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column("expires_on", sa.Date(), nullable=True),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("uploaded_at", UTC_TS, nullable=False),
        sa.CheckConstraint(
            "kind in ('driving_licence','vehicle_registration','vehicle_photo','driver_photo','taxi_licence','other')",
            name="ck_document_kind",
        ),
        sa.CheckConstraint("status in ('submitted','accepted','rejected')", name="ck_document_status"),
    )
    op.create_index("ix_document_driver", "taxi_driver_documents", ["driver_id"])

    op.create_table(
        "taxi_pickup_points",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("location_id", sa.String(64), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("note", sa.String(280), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        *_stamps(),
    )
    op.create_index("ix_taxi_pickup_points_location_id", "taxi_pickup_points", ["location_id"])

    op.create_table(
        "taxi_fare_rules",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("origin", sa.String(72), nullable=False),
        sa.Column("destination", sa.String(72), nullable=False),
        sa.Column("seat_min", sa.BigInteger(), nullable=False),
        sa.Column("seat_max", sa.BigInteger(), nullable=False),
        sa.Column("car_min", sa.BigInteger(), nullable=False),
        sa.Column("car_max", sa.BigInteger(), nullable=False),
        sa.Column("commission_percent", sa.Integer(), nullable=False),
        *_stamps(),
        sa.UniqueConstraint("origin", "destination", name="uq_fare_rule_corridor"),
        sa.CheckConstraint("seat_min > 0 and seat_max >= seat_min", name="ck_fare_seat_bounds"),
        sa.CheckConstraint("car_min > 0 and car_max >= car_min", name="ck_fare_car_bounds"),
        sa.CheckConstraint("commission_percent between 0 and 50", name="ck_fare_commission"),
    )

    op.create_table(
        "taxi_trips",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "driver_id",
            sa.Uuid(),
            sa.ForeignKey("taxi_driver_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "vehicle_id", sa.Uuid(), sa.ForeignKey("taxi_vehicles.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("origin_id", sa.String(64), nullable=False),
        sa.Column("destination_id", sa.String(64), nullable=False),
        sa.Column(
            "pickup_point_id",
            sa.Uuid(),
            sa.ForeignKey("taxi_pickup_points.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("pickup_note", sa.String(280), nullable=True),
        sa.Column("departs_at", UTC_TS, nullable=False),
        sa.Column("seats_total", sa.Integer(), nullable=False),
        sa.Column("seats_free", sa.Integer(), nullable=False),
        sa.Column("seat_price", sa.BigInteger(), nullable=False),
        sa.Column("whole_car", sa.Boolean(), nullable=False),
        sa.Column("note", sa.String(280), nullable=True),
        sa.Column("status", sa.String(12), nullable=False),
        *_stamps(),
        sa.CheckConstraint(
            "status in ('published','full','in_progress','completed','cancelled')", name="ck_trip_status"
        ),
        sa.CheckConstraint("seats_total between 1 and 8", name="ck_trip_seats"),
        sa.CheckConstraint("seats_free between 0 and seats_total", name="ck_trip_seats_free"),
        sa.CheckConstraint("seat_price > 0", name="ck_trip_price"),
    )
    op.create_index("ix_trip_route_time", "taxi_trips", ["origin_id", "destination_id", "departs_at"])
    op.create_index("ix_trip_driver", "taxi_trips", ["driver_id"])

    op.create_table(
        "taxi_ride_requests",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("passenger_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("origin_id", sa.String(64), nullable=False),
        sa.Column("destination_id", sa.String(64), nullable=False),
        sa.Column("earliest_at", UTC_TS, nullable=False),
        sa.Column("latest_at", UTC_TS, nullable=False),
        sa.Column("seats", sa.Integer(), nullable=False),
        sa.Column("whole_car", sa.Boolean(), nullable=False),
        sa.Column("wanted_price", sa.BigInteger(), nullable=True),
        sa.Column("note", sa.String(280), nullable=True),
        sa.Column("status", sa.String(10), nullable=False),
        *_stamps(),
        sa.CheckConstraint("status in ('open','accepted','expired','cancelled')", name="ck_request_status"),
        sa.CheckConstraint("seats between 1 and 8", name="ck_request_seats"),
    )
    op.create_index("ix_request_route", "taxi_ride_requests", ["origin_id", "destination_id", "status"])

    op.create_table(
        "taxi_offers",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "request_id",
            sa.Uuid(),
            sa.ForeignKey("taxi_ride_requests.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "driver_id",
            sa.Uuid(),
            sa.ForeignKey("taxi_driver_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "vehicle_id", sa.Uuid(), sa.ForeignKey("taxi_vehicles.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("price", sa.BigInteger(), nullable=False),
        sa.Column("departs_at", UTC_TS, nullable=False),
        sa.Column("note", sa.String(280), nullable=True),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("expires_at", UTC_TS, nullable=False),
        *_stamps(),
        sa.CheckConstraint(
            "status in ('sent','accepted','declined','expired','withdrawn')", name="ck_offer_status"
        ),
        sa.CheckConstraint("price > 0", name="ck_offer_price"),
        sa.UniqueConstraint("request_id", "driver_id", name="uq_offer_per_driver"),
    )

    op.create_table(
        "taxi_bookings",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("passenger_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("trip_id", sa.Uuid(), sa.ForeignKey("taxi_trips.id", ondelete="CASCADE"), nullable=False),
        sa.Column("source", sa.String(8), nullable=False),
        sa.Column("seats", sa.Integer(), nullable=False),
        sa.Column("price", sa.BigInteger(), nullable=False),
        sa.Column("commission", sa.BigInteger(), nullable=False),
        sa.Column("payment_method", sa.String(8), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("status_reason", sa.String(280), nullable=True),
        sa.Column("respond_by", UTC_TS, nullable=True),
        *_stamps(),
        sa.CheckConstraint(f"status in {BOOKING_STATUSES!r}", name="ck_booking_status"),
        sa.CheckConstraint("seats between 1 and 8", name="ck_booking_seats"),
        sa.CheckConstraint("source in ('trip','request')", name="ck_booking_source"),
        sa.CheckConstraint(
            "payment_method in ('cash','test','click','uzum','wallet')", name="ck_booking_pay"
        ),
    )
    op.create_index("ix_booking_passenger", "taxi_bookings", ["passenger_id"])
    op.create_index("ix_booking_trip", "taxi_bookings", ["trip_id"])

    op.create_table(
        "taxi_payments",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "booking_id", sa.Uuid(), sa.ForeignKey("taxi_bookings.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("method", sa.String(8), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("refunded_amount", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("external_id", sa.String(64), nullable=True),
        sa.Column("paid_at", UTC_TS, nullable=True),
        *_stamps(),
        sa.CheckConstraint(
            "status in ('created','pending','paid','failed','refunded','partially_refunded')",
            name="ck_payment_status",
        ),
        sa.CheckConstraint("amount > 0", name="ck_payment_amount"),
        sa.UniqueConstraint("method", "external_id", name="uq_payment_external"),
    )
    op.create_index("ix_payment_booking", "taxi_payments", ["booking_id"])

    op.create_table(
        "taxi_payment_events",
        sa.Column("id", BIG_ID, primary_key=True, autoincrement=True),
        sa.Column(
            "payment_id", sa.Uuid(), sa.ForeignKey("taxi_payments.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column("method", sa.String(8), nullable=False),
        sa.Column("verified", sa.Boolean(), nullable=False),
        sa.Column("payload", JSON, nullable=False),
        sa.Column("received_at", UTC_TS, nullable=False),
    )

    op.create_table(
        "taxi_ratings",
        sa.Column("id", BIG_ID, primary_key=True, autoincrement=True),
        sa.Column(
            "booking_id", sa.Uuid(), sa.ForeignKey("taxi_bookings.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("author_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("subject_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("stars", sa.Integer(), nullable=False),
        sa.Column("comment", sa.String(500), nullable=True),
        sa.Column("created_at", UTC_TS, nullable=False),
        sa.UniqueConstraint("booking_id", "author_id", name="uq_rating_per_author"),
        sa.CheckConstraint("stars between 1 and 5", name="ck_rating_stars"),
    )
    op.create_index("ix_rating_subject", "taxi_ratings", ["subject_id"])

    op.create_table(
        "taxi_complaints",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "booking_id", sa.Uuid(), sa.ForeignKey("taxi_bookings.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("author_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(12), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("resolution", sa.String(1000), nullable=True),
        sa.Column("handled_by", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        *_stamps(),
        sa.CheckConstraint(
            "status in ('open','in_review','resolved','dismissed')", name="ck_complaint_status"
        ),
        sa.CheckConstraint(
            "kind in ('safety','no_show','price','behaviour','vehicle','payment','other')",
            name="ck_complaint_kind",
        ),
    )
    op.create_index("ix_complaint_status", "taxi_complaints", ["status"])

    op.create_table(
        "taxi_status_log",
        sa.Column("id", BIG_ID, primary_key=True, autoincrement=True),
        sa.Column("subject_type", sa.String(16), nullable=False),
        sa.Column("subject_id", sa.String(40), nullable=False),
        sa.Column("old_status", sa.String(24), nullable=True),
        sa.Column("new_status", sa.String(24), nullable=False),
        sa.Column("actor_id", sa.Uuid(), nullable=True),
        sa.Column("reason", sa.String(280), nullable=True),
        sa.Column("at", UTC_TS, nullable=False),
    )
    op.create_index("ix_status_log_subject", "taxi_status_log", ["subject_type", "subject_id"])


def downgrade() -> None:
    for table in (
        "taxi_status_log",
        "taxi_complaints",
        "taxi_ratings",
        "taxi_payment_events",
        "taxi_payments",
        "taxi_bookings",
        "taxi_offers",
        "taxi_ride_requests",
        "taxi_trips",
        "taxi_fare_rules",
        "taxi_pickup_points",
        "taxi_driver_documents",
        "taxi_vehicles",
        "taxi_driver_profiles",
        "taxi_telegram_logins",
    ):
        op.drop_table(table)
    with op.batch_alter_table("users") as b:
        b.drop_constraint("uq_users_telegram_id", type_="unique")
        b.drop_constraint("uq_users_phone", type_="unique")
        b.drop_column("is_admin")
        b.drop_column("phone_verified_at")
        b.drop_column("telegram_id")
        b.drop_column("phone")
        b.alter_column("password_hash", existing_type=sa.String(255), nullable=False)
        b.alter_column("email", existing_type=sa.String(254), nullable=False)
