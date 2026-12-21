"""staff roles and the administrative audit log

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-16

Adds the role grants that scope administrators to regions (app/taxi/access.py) and the audit log
of administrative actions. Nothing existing is changed: the phone numbers in
YOLCI_TAXI_ADMIN_PHONES keep working as super admins without a row here.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = '0002'
down_revision: str | None = '0001'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_JSON = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        'taxi_staff_roles',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('role', sa.String(length=24), nullable=False),
        sa.Column('scope', _JSON, nullable=False),
        sa.Column('granted_by', sa.Uuid(), nullable=True),
        sa.Column('granted_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('revoked_by', sa.Uuid(), nullable=True),
        sa.Column('note', sa.String(length=280), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint(
            "role in ('super_admin','platform_admin','regional_admin','district_operator',"
            "'verification_officer','support_agent')",
            name='ck_staff_role',
        ),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['granted_by'], ['users.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['revoked_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_staff_role_user', 'taxi_staff_roles', ['user_id'], unique=False)

    op.create_table(
        'taxi_audit_log',
        sa.Column('id', sa.BigInteger().with_variant(sa.Integer(), 'sqlite'), autoincrement=True, nullable=False),
        sa.Column('actor_id', sa.Uuid(), nullable=True),
        sa.Column('actor_role', sa.String(length=24), nullable=True),
        sa.Column('action', sa.String(length=40), nullable=False),
        sa.Column('entity_type', sa.String(length=24), nullable=False),
        sa.Column('entity_id', sa.String(length=40), nullable=True),
        sa.Column('old_value', _JSON, nullable=True),
        sa.Column('new_value', _JSON, nullable=True),
        sa.Column('reason', sa.String(length=280), nullable=True),
        sa.Column('at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['actor_id'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_audit_entity', 'taxi_audit_log', ['entity_type', 'entity_id'], unique=False)
    op.create_index('ix_audit_actor_at', 'taxi_audit_log', ['actor_id', 'at'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_audit_actor_at', table_name='taxi_audit_log')
    op.drop_index('ix_audit_entity', table_name='taxi_audit_log')
    op.drop_table('taxi_audit_log')
    op.drop_index('ix_staff_role_user', table_name='taxi_staff_roles')
    op.drop_table('taxi_staff_roles')
