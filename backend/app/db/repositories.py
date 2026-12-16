"""Data access for accounts and sessions. Repositories never commit; the caller owns the transaction."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session, selectinload

from app.db import models as m


class UserRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get(self, user_id: uuid.UUID) -> m.User | None:
        return self.db.get(m.User, user_id)

    def delete(self, user: m.User) -> None:
        """Removes the account and its sessions; the taxi rows that belong to it go with it
        (their foreign keys cascade)."""
        self.db.execute(delete(m.Session).where(m.Session.user_id == user.id))
        self.db.execute(delete(m.User).where(m.User.id == user.id))


class SessionRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(
        self, user_id: uuid.UUID, token_hash: str, csrf_token: str, now: datetime, expires_at: datetime
    ) -> m.Session:
        s = m.Session(
            user_id=user_id,
            token_hash=token_hash,
            csrf_token=csrf_token,
            created_at=now,
            last_seen_at=now,
            expires_at=expires_at,
        )
        self.db.add(s)
        self.db.flush()
        return s

    def get_active(self, token_hash: str, now: datetime) -> m.Session | None:
        return self.db.scalar(
            select(m.Session)
            .options(selectinload(m.Session.user))
            .where(
                m.Session.token_hash == token_hash,
                m.Session.revoked_at.is_(None),
                m.Session.expires_at > now,
            )
        )

    def revoke(self, session_id: uuid.UUID, now: datetime) -> None:
        self.db.execute(update(m.Session).where(m.Session.id == session_id).values(revoked_at=now))

    def purge_expired(self, now: datetime) -> int:
        result = self.db.execute(
            delete(m.Session).where((m.Session.expires_at <= now) | m.Session.revoked_at.is_not(None))
        )
        return result.rowcount or 0
