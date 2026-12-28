"""Sign-ups on the platform: `event_registrations`.

Members (and signed-out visitors) sign up for an event with the Sign up
form instead of on an agency's own site. One live row per email per event;
cancelling sets `cancelled_at`, nothing is deleted.

Additive (a new table), so the deployed code keeps working against the
migrated database until the release that uses it ships.

Revision ID: 0030_event_registrations
Revises: 0029_org_spaces
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0030_event_registrations"
down_revision = "0029_org_spaces"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "event_registrations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "event_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("events.id"), nullable=False
        ),
        sa.Column(
            "user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True
        ),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_event_registrations_event", "event_registrations", ["event_id"])
    op.create_index("ix_event_registrations_user", "event_registrations", ["user_id"])
    op.create_index(
        "uq_event_registrations_live_email",
        "event_registrations",
        ["event_id", sa.text("lower(email)")],
        unique=True,
        postgresql_where=sa.text("cancelled_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_event_registrations_live_email", table_name="event_registrations")
    op.drop_index("ix_event_registrations_user", table_name="event_registrations")
    op.drop_index("ix_event_registrations_event", table_name="event_registrations")
    op.drop_table("event_registrations")
