# Development setup

Requirements: Python 3.12+, Node.js 22.

## Install

```
cd backend
python -m venv .venv
.venv/Scripts/python -m pip install -e ".[dev]"      # macOS/Linux: .venv/bin/python
cd ..
npm --prefix web install
npm --prefix mobile install
```

## Run

```
node scripts/dev.mjs            # API :8000, admin website :3100, app in the browser :8001
node scripts/dev.mjs --no-app   # API and admin website only
```

The script applies the database migrations to a local SQLite file (`backend/.local/yolci-dev.db`)
and uses `YOLCI_SMS_PROVIDER=console`: sign-in codes appear in the `[api]` log as
`DEVELOPMENT SMS to +998…`. To become an admin, start it with your number:

```
YOLCI_TAXI_ADMIN_PHONES='["+998901234567"]' node scripts/dev.mjs
```

PowerShell: `$env:YOLCI_TAXI_ADMIN_PHONES='["+998901234567"]'; node scripts/dev.mjs`

### Signing in

There is no password anywhere in Yölçi, and no username or email. An account **is** a phone number,
proved by a 6-digit code, so there is nothing to look up or remember:

1. Open the admin website (<http://localhost:3100>) or the app (<http://localhost:8001>).
2. Type the number. In development no SMS is sent: the code is written to the `[api]` log as
   `DEVELOPMENT SMS to +998…: Yölçi kirish kodi: 123456`.
3. Type that code. The first sign-in creates the account and asks for a name.

To stop reading the log every time, set a fixed code in `backend/.env`:

```
YOLCI_OTP_DEV_CODE=000000
```

The sign-in screens then say "the code is always 000000" instead of pointing at the log. It only
decides what the code **is**: it is still spent on use, still expires, and the wait between codes
and the hourly limit still apply. Settings refuses it when `YOLCI_ENVIRONMENT=production`, where it
would let anybody sign in as anybody.

A number listed in `YOLCI_TAXI_ADMIN_PHONES` becomes a **super administrator** on sign-in, which is
how the first administrator exists before anybody can grant roles. Everyone else is a passenger
until a super administrator gives them a role under **Staff**.

The same code cannot be used twice, a new one cannot be asked for within
`YOLCI_OTP_RESEND_SECONDS`, and there is an hourly limit per number — all enforced by the API, not
the screen, so they apply to anything that calls it.

### The app on a phone

`cd mobile && npx expo start`, then scan the QR code with Expo Go. Create `mobile/.env` (git-ignored)
from `mobile/.env.example` and set `EXPO_PUBLIC_API_URL` to your computer's network address, e.g.
`http://192.168.1.20:8000` (Android emulator: `http://10.0.2.2:8000`). Add
`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` for the map on journey details.

## Settings

Backend: environment variables or `backend/.env` (see `backend/.env.example`). The main ones:

| Variable | Meaning |
|---|---|
| `YOLCI_DATABASE_URL` | PostgreSQL (`postgresql://…`) or SQLite |
| `YOLCI_SMS_PROVIDER` | `none`, `eskiz` (with `YOLCI_ESKIZ_EMAIL`, `YOLCI_ESKIZ_PASSWORD`, `YOLCI_ESKIZ_SENDER`), `telegram_gateway` (with `YOLCI_TELEGRAM_GATEWAY_TOKEN`, see below) or `console` (development only) |
| `YOLCI_TAXI_ADMIN_PHONES` | JSON list of admin phone numbers |
| `YOLCI_OTP_DEV_CODE` | Development only: always issue this 6-digit sign-in code (refused in production) |
| `YOLCI_TAXI_HOME_REGIONS` | A trip must start or end in one of these regions |
| `YOLCI_TAXI_DEFAULT_ORIGIN_ID` | Where place pickers start (`district-surxondaryo-sariosiyo`) |
| `YOLCI_TAXI_ROUTES_RESTRICTED` | `true`: only routes switched on in admin → Fares take journeys |
| `YOLCI_TAXI_APP_FEATURES` | App sections: `["explore","tai"]` |
| `YOLCI_TAXI_SUPPORT_PHONE`, `YOLCI_TAXI_SUPPORT_EMAIL` | Shown on the app's support screen |
| `YOLCI_TELEGRAM_BOT_TOKEN`, `YOLCI_TELEGRAM_BOT_USERNAME`, `YOLCI_TELEGRAM_WEBHOOK_SECRET` | Telegram notifications and Telegram sign-in (see below); the app hides the Telegram button unless the token and the username are both set |
| `YOLCI_CORS_ORIGINS` | Browser origins allowed to call the API |

Admin website: `API_INTERNAL_URL` (default `http://127.0.0.1:8000`).
App: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, `EXPO_PUBLIC_UZ_ALPHABET=1995`
(current Uzbek letters instead of the 2027 alphabet).

## Telegram bot

The bot does two jobs: it delivers notifications, and it is the second way to sign in. Both are off
until the bot exists, and the app's login screen hides the Telegram button rather than showing one
that opens nothing.

1. In Telegram, open **@BotFather**, send `/newbot`, and pick a name and a username ending in `bot`.
2. BotFather replies with a token. Put it and the username in `backend/.env`, which is git-ignored:

```
YOLCI_TELEGRAM_BOT_TOKEN=<the token BotFather gave you>
YOLCI_TELEGRAM_BOT_USERNAME=<the username, without the @>
```

3. Restart the API. `GET /api/v1/taxi/config` now reports `"telegram_login": true` and the button
   appears in the app.
4. For the **admin website's** "Log in with Telegram" button, also send BotFather `/setdomain` and
   give it the admin site's domain. Telegram serves that button as an iframe and refuses to draw it
   anywhere else: on an unregistered domain it shows "Bot domain invalid" instead. It can never be
   `localhost`, so the button is left out there and the phone form is the way in.

Telegram's button proves which Telegram account somebody holds but never reveals their phone
number, and a Yölçi account is a verified phone number. So it signs in only someone whose Telegram is
already tied to an account; a first sign-in goes through the phone, which ties the two together.
Anyone else gets `telegram_not_linked` and is told to use their number once.

Signing in needs one more step. The app polls the API, so it works from localhost, but the bot can
only hand Telegram's confirmation back over a **webhook**, and Telegram will only call a public
HTTPS address. On a development machine, point it at a tunnel; in the pilot, at the API's own
domain. Set `YOLCI_TELEGRAM_WEBHOOK_SECRET` to a random string first: the webhook rejects any request
whose `X-Telegram-Bot-Api-Secret-Token` header does not match it.

## Sign-in codes through Telegram

`YOLCI_SMS_PROVIDER=telegram_gateway` delivers the 6-digit code inside Telegram instead of as an SMS,
using Telegram's Verification Platform. Yölçi still makes the code, stores only its hash and checks
it here; the platform only carries it.

It reaches **only numbers that have a Telegram account**. Set the Eskiz values as well and anyone
it cannot reach falls back to an SMS automatically. With no Eskiz settings, those people cannot
sign in by code at all, and the app tells them the code could not be sent.

What it needs from you, none of which can be done from here:

1. Sign in at <https://gateway.telegram.org> with your Telegram account and give the basic details
   it asks about you and the business.
2. Copy the access token from <https://gateway.telegram.org/account/api> into
   `YOLCI_TELEGRAM_GATEWAY_TOKEN`. You can restrict the token to your server's IP on the same page.
3. Add funds at <https://gateway.telegram.org/account/budget>. Payment goes through **Fragment**,
   which settles in TON, so a card alone will not do. Telegram states that the credits cannot be
   withdrawn or moved to another account, so start with a small amount.

Telegram's published price is **$0.01 per delivered code**, and undelivered codes are refunded.
Telegram does not publish a list of supported countries, so **test a real +998 number before the
pilot depends on it**. The adapter is written from Telegram's API description and has not been run
against the live service.

## Staff roles

`YOLCI_TAXI_ADMIN_PHONES` makes those numbers super admins; everyone else gets a role in the admin
website under **Staff**. The roles and what each may do are in `backend/app/taxi/access.py`:

| Role | For | Area |
|---|---|---|
| `super_admin` | The owner. The only role that may give or take away roles. | whole platform |
| `platform_admin` | Everything except handing out roles. | whole platform |
| `regional_admin` | A region: drivers, journeys, bookings, complaints, fares, pickup points. | required |
| `district_operator` | A district: watches journeys, bookings and pickup points. No approvals, no money. | required |
| `verification_officer` | Checks driver and car documents. Nothing else. | required |
| `support_agent` | Bookings, complaints and people. Never documents, never money. | required |

An area is a list of `region:<name>` or `place:<location id>` entries; the person is given at
least one unless the role is platform-wide. The server checks the permission and the area on every
request, so the website's menu is a convenience, not the boundary. Role changes, document views
and administrative decisions are written to the audit log (admin → **Audit log**).

## Checks

```
cd backend && .venv/Scripts/python -m pytest && .venv/Scripts/python -m ruff check app tests
cd web && npm run typecheck && npm run lint && npm test && npm run build
cd mobile && npx tsc --noEmit && npm test
```

Database changes: edit the models, then
`.venv/Scripts/python -m alembic revision --autogenerate -m "what changed"` in `backend/`, read the
generated file, and run `alembic upgrade head`, `alembic check` and `alembic downgrade -1` against a
throwaway database.

## Maps

Two different maps, with different providers:

* **`MapPanel`** — the interactive map in the route picker: the pilot's districts as pins, tap two
  of them, and the road route between them is drawn with the minutes and kilometres the router
  reports. **OpenStreetMap through Leaflet, with no API key and no billing account.** Styles: OSM
  standard, Esri World Imagery (satellite), OpenTopoMap (terrain), and CARTO dark and light.
  Routing comes from the **public OSRM demo server** (`router.project-osrm.org`).
* **`RouteMap`** — a static Google picture of the two pins on a trip that is already chosen.

### What still needs doing

* **OSRM.** The demo server is fine for the pilot but its operators ask that it not be leaned on in
  production. Before launch, either self-host OSRM or move to a routing provider with a contract.
  No key is needed today; one may be later.
* **Tile attribution is a licence condition.** Leaflet prints it in the corner of the map. Do not
  remove it, and keep it when restyling.
* **Native.** `MapPanel` is web only. A device needs `react-native-maps` (or a Leaflet WebView),
  which is a native module and so needs a development build rather than Expo Go. Until then the
  screens fall back to the place list; nothing shows an empty frame.
* **Google.** `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` in `mobile/.env` is still used by `RouteMap`, and
  it needs **billing enabled on the Google Cloud project**: without it the key is accepted but every
  request is refused with `BillingNotEnabledMapError`. That is why the interactive map uses OSM.

District coordinates come from the reference data (`backend/app/data/administrative.py`,
`_CENTRES`), looked up from OpenStreetMap. Only Surxondaryo is filled in; a district with no entry
has no coordinates and is left off the map rather than pinned at a guess.
