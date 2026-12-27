import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Text, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class EventRegistration(Base):
    """Someone signing up for an event on this platform (its Sign up form).

    Replaces sending members to an agency's own site. The form asks for a
    name and an email (more fields, set by the organization, may follow), so
    a signed-out visitor can sign up too; `user_id` is set when a member
    was signed in. Never deleted: cancelling sets `cancelled_at`, since
    sign-ups are adoption numbers like saves. One live sign-up per email
    per event.
    """

    __tablename__ = "event_registrations"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("events.id"), nullable=False
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    email: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    __table_args__ = (
        Index("ix_event_registrations_event", "event_id"),
        Index("ix_event_registrations_user", "user_id"),
        Index(
            "uq_event_registrations_live_email",
            "event_id",
            text("lower(email)"),
            unique=True,
            postgresql_where=text("cancelled_at IS NULL"),
        ),
    )
