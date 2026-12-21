"""Telegram bot: phone-number sign-in and notifications.

Sign-in (Telegram's website login widget gives no phone number, so the bot asks for the contact):

1. ``start_login`` makes a one-time code (only its SHA-256 is stored) and the link
   ``t.me/<bot>?start=<code>``.
2. In the bot, ``/start <code>`` ties the code to the Telegram account and the bot shows a
   "share my phone number" button.
3. The contact is accepted only if it is the sender's own (``contact.user_id == from.id``).
4. ``finish_login`` (polled by the website) turns a verified code into a signed-in account, once.

Telegram's own login widget (``oauth.telegram.org``) is handled separately by ``widget_login``. It
proves which Telegram account somebody holds but never reveals their phone number, so it can only
sign in a person whose Telegram is already tied to a Yölçi account by the flow above. A Yölçi account
without a verified phone would be useless: drivers ring passengers on it.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import secrets
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from app.core.config import Settings
from app.core.errors import AppError
from app.core.outbound import guarded_client
from app.db import models as m
from app.db import taxi_models as t
from app.services.auth import Conflict, hash_token
from app.taxi.geography import normalize_phone
from app.text.uz import uz_out

log = logging.getLogger("yolci.taxi.telegram")
TELEGRAM_HOST = "api.telegram.org"


class LoginUnavailable(AppError):
    status_code = 503
    code = "telegram_unavailable"


class LoginExpired(AppError):
    status_code = 410
    code = "login_expired"


class NotLinked(AppError):
    """The Telegram account is genuine but no Yölçi account has been tied to it yet."""

    status_code = 404
    code = "telegram_not_linked"


@dataclass(frozen=True, slots=True)
class Message:
    chat_id: int
    text: str
    reply_markup: dict[str, Any] | None = None
    notification_id: int | None = None  # the in-app inbox row whose Telegram status this updates


@dataclass
class Outbox:
    """Messages to send after the database transaction has committed."""

    messages: list[Message] = field(default_factory=list)

    def add(
        self,
        chat_id: int | None,
        text: str,
        reply_markup: dict[str, Any] | None = None,
        notification_id: int | None = None,
    ) -> None:
        if chat_id:
            self.messages.append(Message(chat_id, uz_out(text), reply_markup, notification_id))


class TelegramSender(Protocol):
    async def send(self, message: Message) -> str:
        """'sent' (Telegram accepted it), 'failed' or 'not_configured'."""
        ...


class LogSender:
    """No bot configured: messages are only logged (without their text, which may hold names)."""

    async def send(self, message: Message) -> str:
        log.info("telegram (not configured): message to chat %s not sent", message.chat_id)
        return "not_configured"


class BotApiSender:
    def __init__(self, token: str) -> None:
        self._url = f"https://{TELEGRAM_HOST}/bot{token}/sendMessage"

    async def send(self, message: Message) -> str:
        body: dict[str, Any] = {"chat_id": message.chat_id, "text": message.text}
        if message.reply_markup:
            body["reply_markup"] = message.reply_markup
        try:
            async with guarded_client(frozenset({TELEGRAM_HOST}), timeout=10) as client:
                response = await client.post(self._url, json=body)
            if response.status_code == 200 and response.json().get("ok"):
                return "sent"
            log.warning("telegram sendMessage failed: HTTP %s", response.status_code)
        except Exception as exc:  # noqa: BLE001 - a lost notification must not break the request
            log.warning("telegram sendMessage failed: %s", type(exc).__name__)
        return "failed"


def make_sender(settings: Settings) -> TelegramSender:
    token = settings.telegram_bot_token.get_secret_value() if settings.telegram_bot_token else None
    return BotApiSender(token) if token else LogSender()


async def deliver(sender: TelegramSender, outbox: Outbox, session_factory: Any = None) -> None:
    """Send the messages, then record each inbox row's Telegram status as the Bot API reported it."""
    results: list[tuple[int, str]] = []
    for message in outbox.messages:
        status = await sender.send(message)
        if message.notification_id is not None:
            results.append((message.notification_id, status))
    if results and session_factory is not None:
        from app.core.clock import SystemClock

        now = SystemClock().now()
        with session_factory() as db:
            for notification_id, status in results:
                row = db.get(t.Notification, notification_id)
                if row is not None:
                    row.telegram_status = status or "failed"
                    row.sent_at = now if status == "sent" else None
            db.commit()


# --- sign-in ---------------------------------------------------------------------------------
CONTACT_KEYBOARD = {
    "keyboard": [[{"text": "📱 Telefon raqamimni yuborish", "request_contact": True}]],
    "resize_keyboard": True,
    "one_time_keyboard": True,
}
REMOVE_KEYBOARD = {"remove_keyboard": True}


def start_login(db: DbSession, settings: Settings, now: datetime) -> tuple[str, str, datetime]:
    if not (settings.telegram_bot_token and settings.telegram_bot_username):
        raise LoginUnavailable("Sign-in with Telegram is not set up yet.")
    code = secrets.token_urlsafe(24)  # 32 characters, allowed in t.me ?start=
    expires = now + timedelta(minutes=settings.telegram_login_ttl_minutes)
    db.add(t.TelegramLogin(code_hash=hash_token(code), status="pending", created_at=now, expires_at=expires))
    return code, f"https://t.me/{settings.telegram_bot_username}?start={code}", expires


def handle_update(db: DbSession, update: dict[str, Any], now: datetime, outbox: Outbox) -> None:
    """One webhook update from Telegram. Unknown or malformed updates are ignored."""
    message = update.get("message")
    if not isinstance(message, dict):
        return
    chat, sender = message.get("chat") or {}, message.get("from") or {}
    if chat.get("type") != "private" or not isinstance(sender.get("id"), int):
        return
    tg_id: int = sender["id"]
    text = message.get("text")
    contact = message.get("contact")

    if isinstance(text, str) and text.startswith("/start"):
        parts = text.split(maxsplit=1)
        code = parts[1].strip() if len(parts) == 2 else ""
        login = _login(db, code, now) if code else None
        if login is None or login.status != "pending":
            outbox.add(
                tg_id, "Salom! Kirish uchun Yölçi saytidagi “Telegram orqali kirish” tugmasini bosing."
            )
            return
        login.telegram_id = tg_id
        login.first_name = (sender.get("first_name") or "")[:80] or None
        login.status = "awaiting_contact"
        outbox.add(
            tg_id,
            "Yölçi ilovasiga kirish: telefon raqamingizni tasdiqlash uchun pastdagi tugmani bosing.",
            CONTACT_KEYBOARD,
        )
        return

    if isinstance(contact, dict):
        if contact.get("user_id") != tg_id:
            outbox.add(
                tg_id, "Faqat oʻzingizning raqamingizni yuboring: pastdagi tugmani bosing.", CONTACT_KEYBOARD
            )
            return
        phone = normalize_phone(str(contact.get("phone_number") or ""))
        login = db.scalar(
            select(t.TelegramLogin)
            .where(
                t.TelegramLogin.telegram_id == tg_id,
                t.TelegramLogin.status == "awaiting_contact",
                t.TelegramLogin.expires_at > now,
            )
            .order_by(t.TelegramLogin.created_at.desc())
        )
        if login is None or phone is None:
            outbox.add(
                tg_id,
                "Kirish muddati tugadi. Saytda “Telegram orqali kirish”ni qaytadan bosing.",
                REMOVE_KEYBOARD,
            )
            return
        login.phone = phone
        login.status = "verified"
        outbox.add(tg_id, "✅ Raqamingiz tasdiqlandi. Endi Yölçi saytiga qayting.", REMOVE_KEYBOARD)
        return

    outbox.add(tg_id, "Bu bot Yölçi xabarnomalari uchun. Safarlarni Yölçi ilovasida boshqaring.")


# Telegram's widget signs its payload with the bot token. A stale payload is refused so that one
# captured from a browser's history or a server log cannot be replayed later.
WIDGET_MAX_AGE = timedelta(minutes=5)


def check_widget(settings: Settings, data: dict[str, str], now: datetime) -> int:
    """The Telegram user id behind a login-widget payload, if the signature and age hold.

    Telegram's rule (https://core.telegram.org/widgets/login#checking-authorization): every field
    except ``hash``, written ``key=value``, sorted, joined with newlines, then HMAC-SHA-256 keyed by
    the SHA-256 of the bot token.
    """
    if not (settings.telegram_bot_token and settings.telegram_bot_username):
        raise LoginUnavailable("Sign-in with Telegram is not set up yet.")
    supplied = str(data.get("hash") or "")
    checked = "\n".join(sorted(f"{k}={v}" for k, v in data.items() if k != "hash" and v is not None))
    secret = hashlib.sha256(settings.telegram_bot_token.get_secret_value().encode()).digest()
    expected = hmac.new(secret, checked.encode(), hashlib.sha256).hexdigest()
    if not supplied or not hmac.compare_digest(expected, supplied):
        raise LoginExpired("This Telegram sign-in could not be verified. Try again.")
    try:
        signed_at = datetime.fromtimestamp(int(data["auth_date"]), tz=UTC)
        tg_id = int(data["id"])
    except (KeyError, TypeError, ValueError, OSError, OverflowError):
        raise LoginExpired("This Telegram sign-in could not be read. Try again.") from None
    if not -WIDGET_MAX_AGE < now - signed_at < WIDGET_MAX_AGE:
        raise LoginExpired("This Telegram sign-in has expired. Try again.")
    return tg_id


def widget_login(db: DbSession, settings: Settings, data: dict[str, str], now: datetime) -> m.User:
    """Sign in with Telegram's own button. Never creates an account: see the module docstring."""
    tg_id = check_widget(settings, data, now)
    user = db.scalar(select(m.User).where(m.User.telegram_id == tg_id))
    if user is None:
        raise NotLinked(
            "No Yölçi account uses this Telegram yet. Sign in with your phone number once, "
            "and Telegram will work from then on."
        )
    if not user.is_active:
        raise Conflict("This account is blocked. Contact support.")
    user.last_login_at = now
    db.flush()
    return user


def _login(db: DbSession, code: str, now: datetime) -> t.TelegramLogin | None:
    if not code or len(code) > 64:
        return None
    login = db.scalar(select(t.TelegramLogin).where(t.TelegramLogin.code_hash == hash_token(code)))
    return login if login and login.expires_at > now else None


def finish_login(db: DbSession, settings: Settings, code: str, now: datetime) -> m.User | None:
    """The account for a verified code (created on first sign-in); None while still waiting."""
    login = _login(db, code, now)
    if login is None or login.status == "consumed":
        raise LoginExpired("This sign-in link has expired. Start again.")
    if login.status != "verified" or login.telegram_id is None or login.phone is None:
        return None
    by_telegram = db.scalar(select(m.User).where(m.User.telegram_id == login.telegram_id))
    by_phone = db.scalar(select(m.User).where(m.User.phone == login.phone))
    if by_telegram and by_phone and by_telegram.id != by_phone.id:
        raise Conflict("This phone number belongs to another Yölçi account. Contact support.")
    user = by_telegram or by_phone
    if user is None:
        user = m.User(display_name=login.first_name, is_active=True, is_admin=False)
        db.add(user)
    if not user.is_active:
        raise Conflict("This account is blocked. Contact support.")
    user.telegram_id = login.telegram_id
    user.phone = login.phone
    user.phone_verified_at = now
    user.last_login_at = now
    if login.phone in {normalize_phone(p) for p in settings.taxi_admin_phones}:
        user.is_admin = True
    login.status = "consumed"
    db.flush()
    return user
