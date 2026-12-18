"""/api/v1 account routes: who am I, display name, sign out, delete the account.

Signing in is in app/taxi/routes.py (SMS code; optionally the Telegram bot).
"""

from __future__ import annotations

import base64
import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.api.deps import Principal, get_db, require_csrf, require_principal
from app.db import models as m
from app.db.repositories import SessionRepository, UserRepository
from app.services.auth import IssuedSession
from app.services.images import inspect_image

router = APIRouter(prefix="/api/v1")


class UserOut(BaseModel):
    id: uuid.UUID
    phone: str | None = Field(default=None, description="Verified by SMS code; only shown to its owner.")
    display_name: str | None
    profile_photo: str | None = None
    created_at: datetime
    is_admin: bool = False

    @classmethod
    def of(cls, u: m.User) -> UserOut:
        return cls(
            id=u.id,
            phone=u.phone,
            display_name=u.display_name,
            created_at=u.created_at,
            is_admin=bool(u.is_admin),
        )


def _user_out(db: DbSession, u: m.User) -> UserOut:  # noqa: ARG001 - same shape as the callers expect
    return UserOut.of(u)


class AuthResponse(BaseModel):
    user: UserOut
    session_expires_at: datetime


class MeResponse(BaseModel):
    user: UserOut
    session_expires_at: datetime


# --- cookies (admin website) -----------------------------------------------------------------
def _set_session_cookies(request: Request, response: Response, issued: IssuedSession) -> None:
    s = request.app.state.settings
    max_age = int((issued.expires_at - request.app.state.clock.now()).total_seconds())
    common = dict(max_age=max_age, path="/", secure=s.secure_cookies, samesite="lax")
    response.set_cookie(s.session_cookie_name, issued.token, httponly=True, **common)
    # Readable by the page's JS so it can echo it in X-CSRF-Token (double submit).
    response.set_cookie(s.csrf_cookie_name, issued.csrf_token, httponly=False, **common)


def _clear_session_cookies(request: Request, response: Response) -> None:
    s = request.app.state.settings
    for name in (s.session_cookie_name, s.csrf_cookie_name):
        response.delete_cookie(name, path="/", secure=s.secure_cookies, samesite="lax")


@router.post("/auth/logout", status_code=204, tags=["auth"])
def logout(
    request: Request,
    principal: Annotated[Principal, Depends(require_csrf)],
    db: Annotated[DbSession, Depends(get_db)],
) -> Response:
    SessionRepository(db).revoke(principal.session.id, request.app.state.clock.now())
    db.commit()
    response = Response(status_code=204)
    _clear_session_cookies(request, response)
    return response


@router.get("/me", response_model=MeResponse, tags=["account"])
def me(
    principal: Annotated[Principal, Depends(require_principal)], db: Annotated[DbSession, Depends(get_db)]
) -> MeResponse:
    user = _user_out(db, principal.user)
    user.profile_photo = db.scalar(select(m.User.profile_photo).where(m.User.id == user.id))
    return MeResponse(user=user, session_expires_at=principal.session.expires_at)


class ProfileIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    display_name: str | None = Field(default=None, max_length=80, description="Empty clears it.")

    profile_photo: str | None = Field(default=None, max_length=350_000)

    @field_validator("profile_photo")
    @classmethod
    def _photo(cls, value: str | None) -> str | None:
        if value is None:
            return None
        prefix = "data:image/jpeg;base64,"
        if not value.startswith(prefix):
            raise ValueError("Choose a JPEG profile photo.")
        data = base64.b64decode(value[len(prefix):], validate=True)
        info = inspect_image(data)
        if (
            info.content_type != "image/jpeg"
            or not data.endswith(b"\xff\xd9")
            or info.width != info.height
            or info.width > 512
        ):
            raise ValueError("Choose a square JPEG up to 512 pixels.")
        return value

    @field_validator("display_name")
    @classmethod
    def _clean(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = " ".join(v.split())  # trims and collapses whitespace, drops tabs and newlines
        if any(not ch.isprintable() for ch in v):
            raise ValueError("Use letters, numbers and punctuation only.")
        return v or None


@router.patch("/me", response_model=UserOut, tags=["account"])
def update_profile(
    body: ProfileIn,
    principal: Annotated[Principal, Depends(require_csrf)],
    db: Annotated[DbSession, Depends(get_db)],
) -> UserOut:
    """Update only the supplied account fields."""
    user = db.merge(principal.user)
    if "display_name" in body.model_fields_set:
        user.display_name = body.display_name
    if "profile_photo" in body.model_fields_set:
        user.profile_photo = body.profile_photo
    db.commit()
    result = _user_out(db, user)
    result.profile_photo = user.profile_photo
    return result


@router.delete("/me", status_code=204, tags=["account"])
def delete_account(
    request: Request,
    principal: Annotated[Principal, Depends(require_csrf)],
    db: Annotated[DbSession, Depends(get_db)],
) -> Response:
    """Permanently delete the account and its taxi data. The signed-in session is the check
    (accounts have no password)."""
    UserRepository(db).delete(principal.user)
    db.commit()
    response = Response(status_code=204)
    _clear_session_cookies(request, response)
    return response
