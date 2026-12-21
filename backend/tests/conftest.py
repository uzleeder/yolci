"""Shared fixtures. Time is frozen so tests never depend on the real date."""

from __future__ import annotations

import os
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.clock import FixedClock
from app.core.config import Settings
from app.db.models import Base
from app.db.session import make_engine, make_session_factory
from app.main import create_app
from app.text.uz import uz_out

API = "/api/v1/taxi"
SECRET = "w" * 40
ADMIN_PHONE = "+998900000001"

# Wednesday 2026-11-11 10:00 in Tashkent (UTC+5).
NOW = datetime(2026, 11, 11, 5, 0, tzinfo=UTC)


@pytest.fixture
def clock() -> FixedClock:
    return FixedClock(NOW)


@pytest.fixture
def settings() -> Settings:
    # _env_file=None: a developer's own backend/.env (setup.md asks for one) must not reach the
    # tests, or its YOLCI_SMS_PROVIDER and admin phones would change what they are testing.
    return Settings(
        _env_file=None,
        environment="test",
        rate_limit_per_minute=1000,
        auth_rate_limit_per_minute=1000,
        cors_origins=["http://localhost:3100"],
    )


@pytest.fixture
def db_factory():
    """In-memory SQLite by default; set YOLCI_TEST_DATABASE_URL to run against PostgreSQL."""
    url = os.environ.get("YOLCI_TEST_DATABASE_URL", "sqlite://")
    engine = make_engine(url)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield make_session_factory(engine)
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def app_factory(settings, clock, db_factory):
    def build(**kwargs):
        kwargs.setdefault("clock", clock)
        kwargs.setdefault("session_factory", db_factory)
        return create_app(kwargs.pop("settings", settings), **kwargs)

    return build


@pytest.fixture
def client(app_factory):
    with TestClient(app_factory()) as c:
        yield c


def csrf_headers(client: TestClient) -> dict[str, str]:
    return {"X-CSRF-Token": client.cookies.get("yolci_csrf", "")}


class Recorder:
    """Stands in for the Telegram sender, so tests can read what a person was told."""

    def __init__(self) -> None:
        self.sent = []

    async def send(self, message) -> str:
        self.sent.append(message)
        return "sent"

    def to(self, chat_id: int) -> list[str]:
        return [m.text for m in self.sent if m.chat_id == chat_id]

    def heard(self, chat_id: int, phrase: str) -> bool:
        return any(uz_out(phrase) in m for m in self.to(chat_id))


@pytest.fixture
def taxi(app_factory, settings):
    """An app with the Telegram bot configured and ADMIN_PHONE as the owner's super admin."""

    def build(**overrides):
        s = settings.model_copy(
            update={
                "telegram_bot_token": SecretStr("123:test"),
                "telegram_bot_username": "uz_tg_name_bot",
                "telegram_webhook_secret": SecretStr(SECRET),
                "taxi_admin_phones": [ADMIN_PHONE],
                **overrides,
            }
        )
        app = app_factory(settings=s)
        app.state.taxi_sender = Recorder()
        return app

    return build
