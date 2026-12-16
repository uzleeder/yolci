"""SMS sign-in codes for the TGO app.

Providers:
* ``eskiz`` — Eskiz.uz (https://notify.eskiz.uz). Needs an Eskiz account and, for the message text,
  a template approved by Eskiz. Written from Eskiz's public API description and **not yet tested
  against the live service** (no account yet): check it with real credentials before the pilot.
* ``console`` — development only: the code goes to the server log, never to a phone. Settings refuse
  it in production, so no unverified phone can sign in there.
* ``none`` — SMS sign-in is switched off (503).
"""

from __future__ import annotations

import hashlib
import logging
import secrets
from datetime import datetime, timedelta
from typing import Protocol

from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from app.core.config import Settings
from app.core.errors import AppError, RateLimited, ValidationFailed
from app.core.outbound import guarded_client
from app.db import models as m
from app.db import taxi_models as t
from app.services.auth import Conflict
from app.taxi.geography import normalize_phone

log = logging.getLogger("tport.taxi.sms")
ESKIZ_HOST = "notify.eskiz.uz"


class SmsUnavailable(AppError):
    status_code = 503
    code = "sms_unavailable"


class WrongCode(AppError):
    status_code = 400
    code = "wrong_code"


class SmsProvider(Protocol):
    async def send(self, phone: str, text: str) -> bool: ...


class ConsoleSms:
    """Development only: the code is logged, not sent."""

    async def send(self, phone: str, text: str) -> bool:
        log.warning("DEVELOPMENT SMS to %s: %s", phone, text)
        return True


class EskizSms:
    def __init__(self, email: str, password: str, sender: str) -> None:
        self._email, self._password, self._sender = email, password, sender
        self._token: str | None = None

    async def _login(self, client) -> str:
        r = await client.post(
            f"https://{ESKIZ_HOST}/api/auth/login", data={"email": self._email, "password": self._password}
        )
        r.raise_for_status()
        self._token = r.json()["data"]["token"]
        return self._token

    async def send(self, phone: str, text: str) -> bool:
        try:
            async with guarded_client(frozenset({ESKIZ_HOST}), timeout=15) as client:
                token = self._token or await self._login(client)
                for attempt in range(2):
                    r = await client.post(
                        f"https://{ESKIZ_HOST}/api/message/sms/send",
                        headers={"Authorization": f"Bearer {token}"},
                        data={"mobile_phone": phone.lstrip("+"), "message": text, "from": self._sender},
                    )
                    if r.status_code == 401 and attempt == 0:  # token expired
                        token = await self._login(client)
                        continue
                    if r.status_code == 200:
                        return True
                    log.warning("eskiz send failed: HTTP %s", r.status_code)
                    return False
        except Exception as exc:  # noqa: BLE001 - reported to the user as "could not send"
            log.warning("eskiz send failed: %s", type(exc).__name__)
        return False


def make_sms(settings: Settings) -> SmsProvider | None:
    if settings.sms_provider == "console" and not settings.is_production:
        return ConsoleSms()
    if settings.sms_provider == "eskiz" and settings.eskiz_email and settings.eskiz_password:
        return EskizSms(
            settings.eskiz_email, settings.eskiz_password.get_secret_value(), settings.eskiz_sender
        )
    return None


def _hash(salt: str, phone: str, code: str) -> str:
    return hashlib.sha256(f"{salt}:{phone}:{code}".encode()).hexdigest()


def check_phone(raw: str, settings: Settings) -> str:
    phone = normalize_phone(raw)
    if phone is None or not any(phone.startswith(p) for p in settings.phone_prefixes):
        raise ValidationFailed(
            "Enter a valid phone number.", details=[{"field": "phone", "message": "Like +998 90 123 45 67."}]
        )
    if phone.startswith("+998") and len(phone) != 13:
        raise ValidationFailed(
            "Enter a valid phone number.", details=[{"field": "phone", "message": "9 digits after +998."}]
        )
    return phone


def issue_code(db: DbSession, settings: Settings, phone: str, now: datetime) -> tuple[str, datetime]:
    """A new code for the phone, respecting the resend wait and the hourly limit."""
    last = db.scalar(select(t.OtpCode).where(t.OtpCode.phone == phone).order_by(t.OtpCode.created_at.desc()))
    if last and (now - last.created_at).total_seconds() < settings.otp_resend_seconds:
        wait = settings.otp_resend_seconds - int((now - last.created_at).total_seconds())
        raise RateLimited(f"Wait {wait} seconds before asking for a new code.")
    hour = db.scalar(
        select(func.count())
        .select_from(t.OtpCode)
        .where(t.OtpCode.phone == phone, t.OtpCode.created_at > now - timedelta(hours=1))
    )
    if (hour or 0) >= settings.otp_max_per_phone_per_hour:
        raise RateLimited("Too many codes for this number. Try again in an hour.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    salt = secrets.token_hex(16)
    expires = now + timedelta(minutes=settings.otp_ttl_minutes)
    db.add(
        t.OtpCode(
            phone=phone,
            salt=salt,
            code_hash=_hash(salt, phone, code),
            attempts=0,
            created_at=now,
            expires_at=expires,
        )
    )
    return code, expires


def verify_code(db: DbSession, settings: Settings, phone: str, code: str, now: datetime) -> m.User:
    """The account for a correct code (created on first sign-in). A code works once."""
    row = db.scalar(
        select(t.OtpCode)
        .where(t.OtpCode.phone == phone, t.OtpCode.used_at.is_(None), t.OtpCode.expires_at > now)
        .order_by(t.OtpCode.created_at.desc())
    )
    if row is None or row.attempts >= settings.otp_max_attempts:
        raise WrongCode("The code has expired. Ask for a new one.")
    row.attempts += 1
    if not secrets.compare_digest(row.code_hash, _hash(row.salt, phone, code.strip())):
        db.commit()  # count the failed attempt even though the request fails
        left = settings.otp_max_attempts - row.attempts
        raise WrongCode(
            f"Wrong code. {left} attempts left." if left > 0 else "Wrong code. Ask for a new one."
        )
    row.used_at = now
    user = db.scalar(select(m.User).where(m.User.phone == phone))
    if user is None:
        user = m.User(phone=phone, is_active=True, is_admin=False)
        db.add(user)
    if not user.is_active:
        raise Conflict("This account is blocked. Contact support.")
    user.phone_verified_at = now
    user.last_login_at = now
    if phone in {normalize_phone(p) for p in settings.taxi_admin_phones}:
        user.is_admin = True
    db.flush()
    return user
