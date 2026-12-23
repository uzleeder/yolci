"""Yölçi settings, read from environment variables (prefix ``YOLCI_``)."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="YOLCI_",
        env_file=".env",
        extra="ignore",
        env_ignore_empty=True,
        populate_by_name=True,
    )

    environment: Literal["development", "test", "production"] = "development"
    log_level: str = "INFO"
    log_format: Literal["text", "json"] = "text"

    # JSON list, e.g. YOLCI_CORS_ORIGINS='["https://admin.yolci.uz"]'. The phone app sends no Origin.
    cors_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:3100", "http://localhost:8001"]
    )
    market_timezone: str = "Asia/Tashkent"

    # Per-IP fixed-window limits (in memory, per process).
    rate_limit_per_minute: int = Field(default=120, ge=1)
    auth_rate_limit_per_minute: int = Field(default=10, ge=1)

    # --- database -------------------------------------------------------------------------
    database_url: str = Field(
        default="postgresql+psycopg://yolci:yolci@127.0.0.1:5432/yolci",
        validation_alias=AliasChoices("YOLCI_DATABASE_URL", "DATABASE_URL"),
    )
    database_echo: bool = False

    @field_validator("database_url", mode="before")
    @classmethod
    def _postgres_driver(cls, value: str) -> str:
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix) :]
        return value

    # --- sessions ---------------------------------------------------------------------------
    # The app sends its token as "Authorization: Bearer"; the admin website uses these cookies.
    session_cookie_name: str = "yolci_session"
    csrf_cookie_name: str = "yolci_csrf"
    session_ttl_hours: int = Field(default=24 * 30, ge=1, le=24 * 90)
    cookie_secure: bool = False

    # --- taxi service (docs/taxi-pilot-spec.md) ---------------------------------------------
    taxi_enabled: bool = True
    # Telegram bot that verifies phone numbers and sends notifications. Unset = sign-in through
    # Telegram is unavailable and notifications are only logged.
    telegram_bot_token: SecretStr | None = Field(default=None, repr=False)
    telegram_bot_username: str | None = None  # without @, for the t.me link
    telegram_webhook_secret: SecretStr | None = Field(default=None, repr=False)
    telegram_login_ttl_minutes: int = Field(default=5, ge=1, le=30)

    @field_validator("telegram_bot_username", mode="before")
    @classmethod
    def _bot_username(cls, value: object) -> object:
        """Take the name out of whatever BotFather's reply was copied from.

        ``@tgo_bot``, ``t.me/tgo_bot`` and the full link all mean ``tgo_bot``. The sign-in link is
        built as ``https://t.me/{username}``, so a pasted URL would otherwise make
        ``https://t.me/https://t.me/tgo_bot`` and the button would open nothing.
        """
        if not isinstance(value, str):
            return value
        name = value.strip().rstrip("/")
        for prefix in ("https://", "http://"):
            if name.lower().startswith(prefix):
                name = name[len(prefix) :]
        for host in ("t.me/", "telegram.me/", "telegram.dog/"):
            if name.lower().startswith(host):
                name = name[len(host) :]
        return name.lstrip("@") or None

    # Phone numbers (E.164, e.g. +998901234567) that become admins when they sign in.
    taxi_admin_phones: list[str] = Field(default_factory=list)
    # Where the app's place pickers start (the owner-confirmed pilot stand); empty = no default.
    taxi_default_origin_id: str = "district-surxondaryo-sariosiyo"
    # A trip or request must start or end in one of these regions (Location.region values).
    # One entry, because Surxondaryo has one name: the second spelling here used to exist only
    # to let the city of Termez through, which was written in English while every district
    # around it was written in Uzbek.
    taxi_home_regions: list[str] = Field(default_factory=lambda: ["Surxondaryo viloyati"])
    # True: both ends must be in taxi_home_regions, and the place pickers offer nothing else. That
    # is the pilot — Yölçi serves Surxondaryo and has no drivers anywhere else, so offering the rest
    # of the country would be offering trips nobody can take. Set it False to open the long routes
    # once a region beyond the home one is actually served.
    taxi_home_routes_only: bool = False
    # Online payment methods offered. Empty = the passenger pays the driver in cash.
    # "test" is a sandbox for development and automated tests; it is refused in production.
    taxi_payment_methods: list[Literal["test", "click", "uzum", "wallet"]] = Field(default_factory=list)
    taxi_commission_percent: int = Field(default=0, ge=0, le=50)  # when no fare rule sets one
    # --- Click (my.click.uz) -------------------------------------------------------------------
    # All four come from the Click merchant cabinet and exist only once a merchant contract is
    # signed, which needs a registered legal entity. Until then "click" in the list above simply
    # switches itself off with a line in the log (app/taxi/payments.py); nothing pretends to work.
    # The secret key signs every callback: anybody holding it can forge a "paid" message, so it
    # belongs in the environment and never in the repository or a log line.
    click_service_id: str = ""
    click_merchant_id: str = ""
    click_merchant_user_id: str = ""
    click_secret_key: SecretStr = SecretStr("")
    click_pay_base_url: str = "https://my.click.uz/services/pay"
    # Where Click returns the passenger afterwards. Landing there is not proof of payment -- it
    # is the passenger's own browser and anyone can type the address -- so the page reads the
    # booking from the API. Only Click's complete callback marks a payment paid.
    click_return_url: str = ""
    # How long a passenger's chosen seats are theirs while they read the fare and the pickup
    # point. The pilot document proposes five minutes; it is a setting because the right number
    # is the one the Sariosiyo drivers find bearable, and they have not run it yet.
    taxi_seat_hold_minutes: int = Field(default=5, ge=1, le=60)
    taxi_driver_reply_minutes: int = Field(default=10, ge=1, le=120)
    # How long a host has to answer a room request before the operator is told it is overdue.
    taxi_stay_reply_hours: int = Field(default=12, ge=1, le=168)
    taxi_payment_minutes: int = Field(default=15, ge=1, le=120)
    taxi_offer_ttl_minutes: int = Field(default=30, ge=1, le=24 * 60)
    taxi_max_days_ahead: int = Field(default=30, ge=1, le=90)
    # Phone numbers of the other side are shown from confirmation until this long after departure.
    taxi_phone_visible_hours_after: int = Field(default=6, ge=0, le=72)
    taxi_max_open_requests: int = Field(default=3, ge=1, le=20)
    taxi_max_pending_bookings: int = Field(default=3, ge=1, le=20)
    # True: journeys and requests only on corridors an admin has enabled (admin → Fares).
    taxi_routes_restricted: bool = False
    # Extra app sections next to the taxi service (Explore: region guide; T-AI: trip assistant).
    taxi_app_features: list[Literal["explore", "tai", "stays"]] = Field(
        default_factory=lambda: ["explore", "tai", "stays"]
    )
    # Shown on every booking. Defaults: Uzbekistan's fire, police and ambulance numbers.
    taxi_emergency_numbers: dict[str, str] = Field(
        default_factory=lambda: {"fire": "101", "police": "102", "ambulance": "103"}
    )

    # Shown on the app's support screen; unset = not shown.
    taxi_support_phone: str | None = None
    taxi_support_email: str | None = None

    # --- sign-in by SMS code ----------------------------------------------------------------------
    # "none": SMS sign-in is off. "eskiz": Eskiz.uz (needs the account below). "console": DEVELOPMENT
    # ONLY, the code is written to the server log instead of sent; refused in production.
    sms_provider: Literal["none", "console", "eskiz", "telegram_gateway"] = "none"
    # Telegram's Verification Platform (https://gateway.telegram.org) delivers the code inside
    # Telegram instead of by SMS. It reaches only people who have Telegram, so it falls back to
    # Eskiz when those settings are present as well.
    telegram_gateway_token: SecretStr | None = Field(default=None, repr=False)
    eskiz_email: str | None = None
    eskiz_password: SecretStr | None = Field(default=None, repr=False)
    eskiz_sender: str = "4546"  # Eskiz's default sender id until your own is approved
    otp_ttl_minutes: int = Field(default=5, ge=1, le=15)
    otp_max_attempts: int = Field(default=5, ge=1, le=10)
    otp_resend_seconds: int = Field(default=60, ge=10, le=600)
    # Development only: always issue this code, so signing in locally does not mean reading the
    # log every time. Production refuses it below, because it would let anybody sign in as
    # anybody. It changes only what the code is: the resend wait, the hourly limit, the single
    # use and the expiry all still apply.
    otp_dev_code: str | None = Field(default=None, pattern=r"^\d{4,8}$")
    # How many digits a sign-in code has. Four is what most Uzbek services send and what people
    # here expect to retype; six is the safer default, so a deployment that wants four says so.
    # It is worth knowing what the trade costs: four digits is ten thousand combinations against
    # a million, so a single code is a hundred times easier to guess. What keeps that from
    # mattering is the limits around it -- five attempts per code, five codes per number per
    # hour, one use, and an expiry -- which together allow far too few guesses to be worth
    # anybody's while. Those limits are the protection, not the length, and they must stay.
    otp_code_digits: int = Field(default=6, ge=4, le=8)
    otp_max_per_phone_per_hour: int = Field(default=5, ge=1, le=30)
    # Phone numbers allowed to sign in (country codes). Uzbekistan for the pilot.
    phone_prefixes: list[str] = Field(default_factory=lambda: ["+998"])

    @model_validator(mode="after")
    def _dev_code_fits(self) -> Settings:
        """A fixed development code must be as long as the codes this deployment issues.

        Otherwise the sign-in box, which is built to the configured length, can never hold the
        code it is waiting for, and local sign-in breaks with nothing in the log to say why.
        """
        if self.otp_dev_code and len(self.otp_dev_code) != self.otp_code_digits:
            raise ValueError(
                f"YOLCI_OTP_DEV_CODE must have {self.otp_code_digits} digits "
                f"(YOLCI_OTP_CODE_DIGITS); it has {len(self.otp_dev_code)}"
            )
        return self

    @model_validator(mode="after")
    def _production_safety(self) -> Settings:
        """Refuse to start in production with development defaults."""
        if self.environment != "production":
            return self
        problems = []
        if "yolci:yolci@" in self.database_url or "change-me" in self.database_url:
            problems.append("YOLCI_DATABASE_URL uses a development password")
        if any(not o.startswith("https://") for o in self.cors_origins):
            problems.append("YOLCI_CORS_ORIGINS must list only https:// origins")
        if self.database_echo:
            problems.append("YOLCI_DATABASE_ECHO must be off (it logs query parameters)")
        if self.otp_dev_code:
            problems.append("YOLCI_OTP_DEV_CODE is for development only")
        if self.sms_provider == "console":
            problems.append("YOLCI_SMS_PROVIDER=console is for development only")
        if self.sms_provider == "eskiz" and not (self.eskiz_email and self.eskiz_password):
            problems.append("YOLCI_ESKIZ_EMAIL and YOLCI_ESKIZ_PASSWORD are required for SMS")
        if self.sms_provider == "telegram_gateway" and not self.telegram_gateway_token:
            problems.append("YOLCI_TELEGRAM_GATEWAY_TOKEN is required for telegram_gateway")
        if "test" in self.taxi_payment_methods:
            problems.append("YOLCI_TAXI_PAYMENT_METHODS must not include the test sandbox")
        if "click" in self.taxi_payment_methods and not self.click_ready:
            problems.append(
                "YOLCI_CLICK_SERVICE_ID, YOLCI_CLICK_MERCHANT_ID, YOLCI_CLICK_MERCHANT_USER_ID "
                "and YOLCI_CLICK_SECRET_KEY are required to offer Click"
            )
        if self.telegram_bot_token and (
            not self.telegram_webhook_secret or len(self.telegram_webhook_secret.get_secret_value()) < 32
        ):
            problems.append("YOLCI_TELEGRAM_WEBHOOK_SECRET (32+ characters) is required with a bot token")
        if problems:
            raise ValueError("Unsafe production configuration: " + "; ".join(problems))
        return self

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def click_ready(self) -> bool:
        """Every Click credential is present. Missing one means the gateway stays off."""
        return bool(
            self.click_service_id
            and self.click_merchant_id
            and self.click_merchant_user_id
            and self.click_secret_key.get_secret_value()
        )

    @property
    def secure_cookies(self) -> bool:
        return self.is_production or self.cookie_secure


@lru_cache
def get_settings() -> Settings:
    return Settings()
