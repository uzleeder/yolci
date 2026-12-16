"""Run the Telegram bot without a public address (local development), or register the webhook.

    python -m app.taxi.poll                       # fetch the bot's messages itself (long polling)
    python -m app.taxi.poll --set-webhook URL     # production: Telegram calls URL instead
    python -m app.taxi.poll --delete-webhook      # back to polling

Reads TPORT_TELEGRAM_BOT_TOKEN (and TPORT_TELEGRAM_WEBHOOK_SECRET for --set-webhook) from the
environment or backend/.env. Polling and a webhook cannot both be active for one bot.
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import sys

from app.core.clock import SystemClock
from app.core.config import get_settings
from app.core.metrics import configure_logging
from app.core.outbound import guarded_client
from app.db.session import make_engine, make_session_factory
from app.taxi.telegram import TELEGRAM_HOST, Outbox, deliver, handle_update, make_sender

log = logging.getLogger("tport.taxi.poll")


async def _call(token: str, method: str, **params) -> dict:
    async with guarded_client(frozenset({TELEGRAM_HOST}), timeout=40) as client:
        response = await client.post(f"https://{TELEGRAM_HOST}/bot{token}/{method}", json=params)
    body = response.json()
    if not body.get("ok"):
        raise RuntimeError(f"Telegram {method} failed: {body.get('description', response.status_code)}")
    return body


async def poll(token: str) -> None:
    settings = get_settings()
    factory = make_session_factory(make_engine(settings.database_url))
    sender, clock, offset = make_sender(settings), SystemClock(), 0
    me = (await _call(token, "getMe"))["result"]
    print(f"Polling @{me['username']} (Ctrl+C to stop)…")
    while True:
        try:
            updates = (await _call(token, "getUpdates", offset=offset, timeout=25))["result"]
        except Exception as exc:  # noqa: BLE001 - network hiccups: wait and retry
            log.warning("getUpdates failed: %s", exc)
            await asyncio.sleep(3)
            continue
        for update in updates:
            offset = update["update_id"] + 1
            outbox = Outbox()
            with factory() as db:
                handle_update(db, update, clock.now(), outbox)
                db.commit()
            await deliver(sender, outbox)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.taxi.poll")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--set-webhook", metavar="URL")
    group.add_argument("--delete-webhook", action="store_true")
    args = parser.parse_args(argv)
    settings = get_settings()
    configure_logging(settings.log_level, settings.log_format)
    if not settings.telegram_bot_token:
        print("Set TPORT_TELEGRAM_BOT_TOKEN first (in backend/.env or the environment).", file=sys.stderr)
        return 2
    token = settings.telegram_bot_token.get_secret_value()
    if args.set_webhook:
        if not settings.telegram_webhook_secret:
            print("Set TPORT_TELEGRAM_WEBHOOK_SECRET (32+ random characters) first.", file=sys.stderr)
            return 2
        asyncio.run(
            _call(
                token,
                "setWebhook",
                url=args.set_webhook,
                secret_token=settings.telegram_webhook_secret.get_secret_value(),
                allowed_updates=["message"],
            )
        )
        print(f"Webhook set: {args.set_webhook}")
        return 0
    if args.delete_webhook:
        asyncio.run(_call(token, "deleteWebhook"))
        print("Webhook removed; you can poll now.")
        return 0
    try:
        asyncio.run(poll(token))
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
