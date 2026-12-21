"""Places to stay: the guesthouses of the Sangardak gorge, and a guest's request for a room.

A separate product from the rides and a separate set of tables. There is no rating column: a
rating has to come from people who stayed, and nobody has yet. There is no confirmed-on-creation
booking either -- a guest asks and the host answers -- because Yölçi has no contract with these
houses and must not promise a bed on their behalf.

Revision ID: 0006
Revises: 0005
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "stay_properties",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("region", sa.String(length=80), nullable=False),
        sa.Column("location_id", sa.String(length=64), nullable=False),
        sa.Column("area", sa.String(length=80), nullable=True),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("about", sa.Text(), nullable=True),
        sa.Column("phone", sa.String(length=20), nullable=False),
        sa.Column("amenities", sa.JSON(), nullable=False),
        sa.Column("check_in_from", sa.String(length=5), nullable=True),
        sa.Column("check_out_by", sa.String(length=5), nullable=True),
        sa.Column("free_cancel_days", sa.Integer(), nullable=True),
        sa.Column("host_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("note", sa.String(length=280), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_property_region", "stay_properties", ["region", "is_active"])
    op.create_index("ix_stay_properties_location_id", "stay_properties", ["location_id"])

    op.create_table(
        "stay_property_photos",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "property_id", sa.Uuid(), sa.ForeignKey("stay_properties.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("content_type", sa.String(length=16), nullable=False),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "stay_rooms",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "property_id", sa.Uuid(), sa.ForeignKey("stay_properties.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("price", sa.BigInteger(), nullable=False),
        sa.Column("capacity", sa.Integer(), nullable=False, server_default="2"),
        sa.Column("count", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("price > 0", name="ck_room_price"),
        sa.CheckConstraint("capacity between 1 and 20", name="ck_room_capacity"),
        sa.CheckConstraint("count > 0", name="ck_room_count"),
    )
    op.create_index("ix_room_property", "stay_rooms", ["property_id"])

    op.create_table(
        "stay_bookings",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("room_id", sa.Uuid(), sa.ForeignKey("stay_rooms.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("guest_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("from_date", sa.Date(), nullable=False),
        sa.Column("to_date", sa.Date(), nullable=False),
        sa.Column("guests", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("status", sa.String(length=12), nullable=False, server_default="requested"),
        sa.Column("price", sa.BigInteger(), nullable=False),
        sa.Column("pay_method", sa.String(length=8), nullable=False, server_default="cash"),
        sa.Column(
            "card_id", sa.Uuid(), sa.ForeignKey("taxi_payment_cards.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column("note", sa.String(length=280), nullable=True),
        sa.Column("answered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint(
            "status in ('requested','confirmed','declined','cancelled','completed','expired')",
            name="ck_stay_status",
        ),
        sa.CheckConstraint("to_date > from_date", name="ck_stay_nights"),
        sa.CheckConstraint("guests between 1 and 20", name="ck_stay_guests"),
        sa.CheckConstraint("pay_method in ('cash','card')", name="ck_stay_pay"),
    )
    op.create_index("ix_stay_room_dates", "stay_bookings", ["room_id", "from_date", "to_date"])
    op.create_index("ix_stay_guest", "stay_bookings", ["guest_id"])

    op.create_table(
        "stay_events",
        sa.Column(
            "id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            primary_key=True,
            autoincrement=True,
        ),
        sa.Column("stay_id", sa.Uuid(), sa.ForeignKey("stay_bookings.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(length=12), nullable=False),
        sa.Column("by_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("stay_events")
    op.drop_index("ix_stay_guest", table_name="stay_bookings")
    op.drop_index("ix_stay_room_dates", table_name="stay_bookings")
    op.drop_table("stay_bookings")
    op.drop_index("ix_room_property", table_name="stay_rooms")
    op.drop_table("stay_rooms")
    op.drop_table("stay_property_photos")
    op.drop_index("ix_stay_properties_location_id", table_name="stay_properties")
    op.drop_index("ix_property_region", table_name="stay_properties")
    op.drop_table("stay_properties")
