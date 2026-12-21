"""Yölçi API: the application factory."""

from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker

from app.api.account_routes import router as account_router
from app.api.assistant_routes import router as assistant_router
from app.api.explore_routes import router as explore_router
from app.core.clock import Clock, SystemClock
from app.core.config import Settings, get_settings
from app.core.errors import error_body, install_error_handlers
from app.core.logs import configure_logging
from app.db.session import make_engine, make_session_factory
from app.services.auth import AuthService
from app.stays.routes import router as stays_router
from app.taxi.admin_routes import router as taxi_admin_router
from app.taxi.payments import gateways as taxi_gateways
from app.taxi.routes import MAX_DOCUMENT_BYTES
from app.taxi.routes import router as taxi_router
from app.taxi.sms import make_sms
from app.taxi.telegram import make_sender

VERSION = "0.1.0"
log = logging.getLogger("yolci")
MEDIA = Path(__file__).resolve().parent.parent / "media"

_UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}


def create_app(
    settings: Settings | None = None,
    *,
    clock: Clock | None = None,
    session_factory: sessionmaker[Session] | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    clock = clock or SystemClock()
    configure_logging(settings.log_level, settings.log_format)
    if session_factory is None:
        engine = make_engine(settings.database_url, echo=settings.database_echo)
        session_factory = make_session_factory(engine)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        yield

    app = FastAPI(
        title="Yölçi API",
        version=VERSION,
        description=(
            "Yölçi: intercity taxi seats in Uzbekistan. Drivers publish journeys, passengers book seats or "
            "ask drivers for a ride. Everything shown comes from real accounts; nothing is simulated."
        ),
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/openapi.json",
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.clock = clock
    app.state.session_factory = session_factory
    app.state.auth = AuthService(timedelta(hours=settings.session_ttl_hours))
    app.state.taxi_sender = make_sender(settings)  # tests replace it to read the messages
    app.state.taxi_gateways = taxi_gateways(settings)
    app.state.taxi_sms = make_sms(settings)  # None = SMS sign-in off

    install_error_handlers(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
        allow_headers=["Content-Type", "X-CSRF-Token", "Authorization"],
        allow_credentials=True,
    )

    trusted_origins = {o.rstrip("/") for o in settings.cors_origins}
    windows: dict[tuple[str, str], tuple[int, int]] = {}

    def over_limit(ip: str, bucket: str, limit: int) -> bool:
        minute = int(time.time() // 60)
        win, count = windows.get((ip, bucket), (minute, 0))
        count = count + 1 if win == minute else 1
        windows[(ip, bucket)] = (minute, count)
        if len(windows) > 20_000:
            windows.clear()
        return count > limit

    @app.middleware("http")
    async def guard(request: Request, call_next):
        path = request.url.path
        if path.startswith("/api/"):
            # Reject cross-site state-changing requests from browsers (the app sends no Origin).
            origin = request.headers.get("origin")
            if request.method in _UNSAFE and origin:
                host = request.headers.get("host", "")
                if origin.rstrip("/") not in trusted_origins and urlsplit(origin).netloc != host:
                    return JSONResponse(error_body("forbidden", "Cross-origin request rejected."), 403)
            try:
                length = int(request.headers.get("content-length") or 0)
            except ValueError:
                length = 0
            limit = MAX_DOCUMENT_BYTES if path == "/api/v1/taxi/driver/documents" else 64 * 1024
            if length > limit:
                return JSONResponse(error_body("payload_too_large", "Request body too large."), 413)
            ip = request.client.host if request.client else "unknown"
            limited = over_limit(ip, "api", settings.rate_limit_per_minute)
            if request.method in _UNSAFE and "/auth/" in path:
                limited = over_limit(ip, "auth", settings.auth_rate_limit_per_minute) or limited
            if limited:
                return JSONResponse(
                    error_body("rate_limited", "Too many requests. Please wait a minute."),
                    429,
                    headers={"Retry-After": "60"},
                )
        started = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
            # Access log without query strings, headers or bodies (they may hold personal data).
            log.info("%s %s %s %.0fms", request.method, path, response.status_code,
                     (time.perf_counter() - started) * 1000)
        return response

    @app.get("/health", tags=["system"])
    def health() -> JSONResponse:
        try:
            with session_factory() as db:
                db.execute(text("SELECT 1"))
            db_ok = True
        except Exception:  # noqa: BLE001
            db_ok = False
        body = {
            "status": "ok" if db_ok else "degraded",
            "version": VERSION,
            "environment": settings.environment,
            "database": "ok" if db_ok else "unavailable",
            "sms": settings.sms_provider,
        }
        return JSONResponse(body, status_code=200 if db_ok else 503)

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {"name": "Yölçi API", "version": VERSION, "health": "/health"}

    if MEDIA.is_dir():  # the guide's pictures (Explore)
        app.mount("/media", StaticFiles(directory=MEDIA), name="media")

    app.include_router(account_router)
    app.include_router(explore_router)
    app.include_router(assistant_router)
    app.include_router(taxi_router)
    app.include_router(taxi_admin_router)
    app.include_router(stays_router)
    return app


def __getattr__(name: str):
    # `uvicorn app.main:app` builds the app lazily, so importing this module has no side effects.
    if name == "app":
        instance = create_app()
        globals()["app"] = instance
        return instance
    raise AttributeError(name)
