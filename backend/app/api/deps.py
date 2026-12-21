"""Shared FastAPI dependencies: DB session, current user, CSRF enforcement."""

from __future__ import annotations

import logging
from collections.abc import Iterator
from dataclasses import dataclass

from fastapi import Depends, Request
from sqlalchemy.orm import Session as DbSession

from app.db import models as m
from app.services.auth import AuthService, Unauthorized


def get_db(request: Request) -> Iterator[DbSession]:
    """One transaction per request; committed on success, rolled back on error."""
    factory = request.app.state.session_factory
    with factory() as db:
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise


def get_auth(request: Request) -> AuthService:
    return request.app.state.auth


@dataclass(frozen=True, slots=True)
class Principal:
    user: m.User
    session: m.Session


def _bearer(request: Request) -> str | None:
    """The mobile app's session token (Authorization: Bearer). Browsers use the cookie instead."""
    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        return None
    return header[7:].strip() or None


def _session_token(request: Request) -> str | None:
    bearer = _bearer(request)
    request.state.bearer_auth = bearer is not None
    return bearer or request.cookies.get(request.app.state.settings.session_cookie_name)


def current_principal(request: Request, db: DbSession = Depends(get_db)) -> Principal | None:
    token = _session_token(request)
    session = request.app.state.auth.resolve(db, token, request.app.state.clock.now())
    return Principal(session.user, session) if session else None


def require_principal(principal: Principal | None = Depends(current_principal)) -> Principal:
    if principal is None:
        raise Unauthorized("Sign in to continue.")
    return principal


def require_csrf(request: Request, principal: Principal = Depends(require_principal)) -> Principal:
    # CSRF exists because browsers send cookies by themselves; a bearer token is never sent
    # automatically, so a request that carries one cannot be forged by another site.
    if getattr(request.state, "bearer_auth", False):
        return principal
    AuthService.check_csrf(principal.session, request.headers.get("x-csrf-token"))
    return principal


def optional_principal(request: Request) -> Principal | None:
    """Best-effort user lookup for public endpoints: never fails the request."""
    token = _session_token(request)
    if not token:
        return None
    try:
        with request.app.state.session_factory() as db:
            session = request.app.state.auth.resolve(db, token, request.app.state.clock.now())
            if session is None:
                return None
            db.commit()
            return Principal(session.user, session)
    except Exception:
        logging.getLogger("yolci.auth").warning("session lookup failed", exc_info=False)
        return None
