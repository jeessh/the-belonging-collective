"""Signing up for an event on this platform (the member app's Sign up form).

Replaces sending members to an agency's own registration page: the form
asks for a name and an email (filled in from the account when signed in),
so a signed-out visitor can sign up too. The organization sees its sign-ups
on the event's details page. Nothing is deleted — cancelling sets
`cancelled_at` — and one live sign-up per email per event.
"""

import logging
import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, StringConstraints
from sqlalchemy import func
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app.api.deps import get_current_host, get_current_user, get_db, get_optional_user
from app.core.rate_limit import client_key, enforce, record
from app.models.event import Event
from app.models.host import Host, org_id_of
from app.models.registration import EventRegistration
from app.models.user import User

log = logging.getLogger(__name__)

router = APIRouter(tags=["registrations"])

# Sign-ups per address per window: generous for a family signing several
# people up, tight enough that the form can't be used to flood a list.
SIGNUP_LIMIT = 30

FullName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class RegistrationIn(BaseModel):
    name: FullName
    email: EmailStr


class RegistrationOut(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    created_at: datetime
    member: bool


def _live_event(db: Session, event_id: uuid.UUID) -> Event:
    event = db.get(Event, event_id)
    if not event or event.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found")
    return event


def live_count(db: Session, event_id: uuid.UUID) -> int:
    return (
        db.query(func.count(EventRegistration.id))
        .filter(EventRegistration.event_id == event_id, EventRegistration.cancelled_at.is_(None))
        .scalar()
        or 0
    )


def mark_signups_full(db: Session, rows: list[Event], out: list) -> None:
    """Set `signups_full` on each serialized event whose live sign-ups have
    reached its capacity — one grouped query for the whole page."""
    ids = [r.id for r in rows if r.requires_signup and r.capacity is not None]
    if not ids:
        return
    # In a savepoint, so a database that hasn't run migration 0030 yet (no
    # `event_registrations` table) loses only this flag, not the whole list:
    # without it the failed query aborts the transaction and every event
    # route 500s.
    try:
        with db.begin_nested():
            counts = dict(
                db.query(EventRegistration.event_id, func.count(EventRegistration.id))
                .filter(EventRegistration.event_id.in_(ids), EventRegistration.cancelled_at.is_(None))
                .group_by(EventRegistration.event_id)
                .all()
            )
    except ProgrammingError:
        log.warning("event_registrations is missing; run `alembic upgrade head`")
        return
    for row, item in zip(rows, out):
        if row.id in counts or (row.requires_signup and row.capacity is not None):
            item.signups_full = row.capacity is not None and counts.get(row.id, 0) >= row.capacity


def is_over(event: Event, now: datetime) -> bool:
    """The event has finished (its end, or its start when it has no end)."""
    last = event.ends_at or event.starts_at
    return last is not None and last <= now


def _live_row(db: Session, event_id: uuid.UUID, email: str) -> EventRegistration | None:
    return (
        db.query(EventRegistration)
        .filter(
            EventRegistration.event_id == event_id,
            func.lower(EventRegistration.email) == email.lower(),
            EventRegistration.cancelled_at.is_(None),
        )
        .first()
    )


@router.post("/events/{event_id}/registrations", status_code=status.HTTP_201_CREATED)
def sign_up(
    event_id: uuid.UUID,
    body: RegistrationIn,
    request: Request,
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Sign up for an event. Public, like the event page; a signed-in
    member's sign-up is tied to their account. Signing up twice with the
    same email answers `already: true` rather than adding a second row."""
    event = _live_event(db, event_id)
    # A special-access program: only approved members, who are signed in
    # and get Sign up from the page itself.
    if event.access_group_id is not None and user is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Log in to sign up for this event.")
    # Old and sold-out events take no more sign-ups (client feedback: past
    # events still let people sign up). The member app hides the button;
    # this is the rule.
    now = datetime.now(timezone.utc)
    if is_over(event, now):
        raise HTTPException(status.HTTP_409_CONFLICT, "This event has already happened.")
    ip_key = f"{client_key(request)}:signups"
    enforce(db, {ip_key: SIGNUP_LIMIT})
    record(db, ip_key)

    email = body.email.strip().lower()
    existing = _live_row(db, event_id, email)
    if existing:
        if user and existing.user_id is None:
            existing.user_id = user.id
            db.commit()
        return {"ok": True, "already": True, "id": str(existing.id)}
    if event.capacity is not None:
        # Lock the event row so two people can't both take the last spot.
        db.query(Event).filter(Event.id == event.id).with_for_update().one()
        if live_count(db, event.id) >= event.capacity:
            raise HTTPException(status.HTTP_409_CONFLICT, "This event is full.")
    row = EventRegistration(
        event_id=event_id,
        user_id=user.id if user else None,
        name=body.name,
        email=email,
    )
    db.add(row)
    db.commit()
    return {"ok": True, "already": False, "id": str(row.id)}


@router.delete("/events/{event_id}/registrations/me", status_code=status.HTTP_204_NO_CONTENT)
def cancel_sign_up(
    event_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """A member cancels their own sign-up (the event stays saved)."""
    now = datetime.now(timezone.utc)
    (
        db.query(EventRegistration)
        .filter(
            EventRegistration.event_id == event_id,
            EventRegistration.user_id == user.id,
            EventRegistration.cancelled_at.is_(None),
        )
        .update({EventRegistration.cancelled_at: now}, synchronize_session=False)
    )
    db.commit()


@router.get("/users/me/registrations", response_model=list[uuid.UUID])
def my_sign_ups(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The events this member is signed up for (live sign-ups only)."""
    rows = (
        db.query(EventRegistration.event_id)
        .filter(
            EventRegistration.user_id == user.id,
            EventRegistration.cancelled_at.is_(None),
        )
        .all()
    )
    return [r[0] for r in rows]


@router.get("/events/{event_id}/registrations", response_model=list[RegistrationOut])
def event_sign_ups(
    event_id: uuid.UUID,
    host: Host = Depends(get_current_host),
    db: Session = Depends(get_db),
):
    """Who signed up, oldest first. Its organization's (or a superadmin's)."""
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Event not found")
    if not host.is_superadmin and event.host_id != org_id_of(host):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only its organization can see this.")
    rows = (
        db.query(EventRegistration)
        .filter(
            EventRegistration.event_id == event_id,
            EventRegistration.cancelled_at.is_(None),
        )
        .order_by(EventRegistration.created_at.asc())
        .all()
    )
    return [
        RegistrationOut(
            id=r.id,
            name=r.name,
            email=r.email,
            created_at=r.created_at,
            member=r.user_id is not None,
        )
        for r in rows
    ]
