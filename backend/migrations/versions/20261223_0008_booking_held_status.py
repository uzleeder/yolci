"""Let a booking actually be "held", and give the fill-up cutoff its rules.

Migration 0007 gave the pilot its seat hold: a passenger's seats are theirs for a few minutes
while they read the fare and the pickup point. The model learned the new status, the service
writes it, and ACTIVE in 0007 itself lists it -- but nothing widened the CHECK constraint on
taxi_bookings.status, so the database went on allowing only the nine statuses it knew before.

The effect was that every new booking failed. The insert of a row with status 'held' tripped
ck_booking_status, the request died with a 500 and, because an unhandled error never reaches
the CORS middleware, the app could not even read the response: it showed "no connection" and
the passenger was told to check their internet.

The tests did not catch it because they build the schema from the model's metadata, where the
status list has always been right. Only a database that exists and has been upgraded sees it,
which is every real one. tests/test_migrations.py now compares every CHECK constraint with
its model, and that found two more from the same release: ck_trip_cutoff and
ck_trip_cutoff_order were never built
either, so a trip could claim to wait until it fills with no hour by which it leaves, or name
an hour before its own departure. Both are added here. No existing row breaks them -- the
columns arrived defaulted to "not waiting" and NULL.

Revision ID: 0008
Revises: 0007
"""

from __future__ import annotations

from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None

# Deliberately written out rather than imported from app.db.taxi_models: a migration records
# what the schema became on the day it ran, and must not change meaning later when the model does.
BEFORE = (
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
AFTER = ("held", *BEFORE)


def _check(statuses: tuple[str, ...]) -> str:
    return "status in ({})".format(", ".join(f"'{s}'" for s in statuses))


CUTOFF = "(fills_when_full = 0 and latest_at is null) or (fills_when_full = 1 and latest_at is not null)"
CUTOFF_ORDER = "latest_at is null or latest_at >= departs_at"


def upgrade() -> None:
    # SQLite cannot alter a constraint in place, so batch mode copies the table. On PostgreSQL
    # this is a plain pair of ALTERs.
    with op.batch_alter_table("taxi_bookings") as b:
        b.drop_constraint("ck_booking_status", type_="check")
        b.create_check_constraint("ck_booking_status", _check(AFTER))
    with op.batch_alter_table("taxi_trips") as b:
        b.create_check_constraint("ck_trip_cutoff", CUTOFF)
        b.create_check_constraint("ck_trip_cutoff_order", CUTOFF_ORDER)


def downgrade() -> None:
    with op.batch_alter_table("taxi_trips") as b:
        b.drop_constraint("ck_trip_cutoff_order", type_="check")
        b.drop_constraint("ck_trip_cutoff", type_="check")
    # Going back means no holds may remain, or the constraint cannot be created. They are
    # short-lived by nature, so expire them rather than refusing or deleting a passenger's row.
    op.execute("update taxi_bookings set status = 'expired' where status = 'held'")
    with op.batch_alter_table("taxi_bookings") as b:
        b.drop_constraint("ck_booking_status", type_="check")
        b.create_check_constraint("ck_booking_status", _check(BEFORE))
