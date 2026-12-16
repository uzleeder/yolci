"""Sessions.

* Accounts have no password: a phone number is verified by SMS code (app/taxi/sms.py).
* Sessions: 256-bit random opaque token (the app's Bearer token, or an HttpOnly cookie on the
  admin website); only its SHA-256 is stored, so a database leak yields no usable tokens.
* CSRF (cookies only): per-session random token in a readable cookie, required back in the
  ``X-CSRF-Token`` header on state-changing requests.
"""

from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy.orm import Session as DbSession

from app.core.errors import AppError
from app.db import models as m
from app.db.repositories import SessionRepository


class Unauthorized(AppError):
    status_code = 401
    code = "unauthorized"


class Forbidden(AppError):
    status_code = 403
    code = "forbidden"


class Conflict(AppError):
    status_code = 409
    code = "conflict"


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


@dataclass(frozen=True, slots=True)
class IssuedSession:
    token: str
    csrf_token: str
    expires_at: datetime


class AuthService:
    def __init__(self, ttl: timedelta) -> None:
        self.ttl = ttl

    def issue_session(self, db: DbSession, user: m.User, now: datetime) -> IssuedSession:
        token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        expires = now + self.ttl
        SessionRepository(db).create(user.id, hash_token(token), csrf, now, expires)
        return IssuedSession(token, csrf, expires)

    def resolve(self, db: DbSession, token: str | None, now: datetime) -> m.Session | None:
        if not token or len(token) > 128:
            return None
        session = SessionRepository(db).get_active(hash_token(token), now)
        if session is None or not session.user.is_active:
            return None
        # Sliding activity timestamp (expiry stays absolute).
        if now - session.last_seen_at > timedelta(minutes=5):
            session.last_seen_at = now
        return session

    @staticmethod
    def check_csrf(session: m.Session, header_value: str | None) -> None:
        if not header_value or not secrets.compare_digest(session.csrf_token, header_value):
            raise Forbidden("Missing or invalid CSRF token. Reload the page and try again.")
