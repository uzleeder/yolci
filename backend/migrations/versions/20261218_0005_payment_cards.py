"""The card a passenger means to pay with.

There is no column for a card number and none for a CVV. The app reads the brand and the last
four from the digits someone types and sends only those; the digits themselves never leave the
phone. Section 15 of the specification says never store raw card information, and a table with
nowhere to put it is how that is kept.

Revision ID: 0005
Revises: 0004
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "taxi_payment_cards",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("brand", sa.String(length=10), nullable=False),
        sa.Column("last4", sa.String(length=4), nullable=False),
        sa.Column("expires_month", sa.Integer(), nullable=False),
        sa.Column("expires_year", sa.Integer(), nullable=False),
        sa.Column("holder", sa.String(length=60), nullable=True),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("length(last4) = 4", name="ck_card_last4"),
        sa.CheckConstraint("expires_month between 1 and 12", name="ck_card_month"),
        sa.CheckConstraint("expires_year between 2000 and 2100", name="ck_card_year"),
        sa.CheckConstraint(
            "brand in ('humo','uzcard','visa','mastercard','mir','other')", name="ck_card_brand"
        ),
    )
    op.create_index("ix_card_user", "taxi_payment_cards", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_card_user", table_name="taxi_payment_cards")
    op.drop_table("taxi_payment_cards")
