"""Shared fixtures. Time is frozen so tests never depend on the real date."""

from __future__ import annotations

import os
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from app.core.clock import FixedClock
from app.core.config import Settings
from app.db.models import Base
from app.db.session import make_engine, make_session_factory
from app.main import create_app

# Wednesday 2026-11-11 10:00 in Tashkent (UTC+5).
NOW = datetime(2026, 11, 11, 5, 0, tzinfo=UTC)


@pytest.fixture
def clock() -> FixedClock:
    return FixedClock(NOW)


@pytest.fixture
def settings() -> Settings:
    return Settings(
        environment="test",
        rate_limit_per_minute=1000,
        auth_rate_limit_per_minute=1000,
        cors_origins=["http://localhost:3100"],
    )


@pytest.fixture
def db_factory():
    """In-memory SQLite by default; set TGO_TEST_DATABASE_URL to run against PostgreSQL."""
    url = os.environ.get("TGO_TEST_DATABASE_URL", "sqlite://")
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
    return {"X-CSRF-Token": client.cookies.get("tgo_csrf", "")}
