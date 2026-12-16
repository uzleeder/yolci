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

The script applies the database migrations to a local SQLite file (`backend/.local/tgo-dev.db`)
and uses `TGO_SMS_PROVIDER=console`: sign-in codes appear in the `[api]` log as
`DEVELOPMENT SMS to +998…`. To become an admin, start it with your number:

```
TGO_TAXI_ADMIN_PHONES='["+998901234567"]' node scripts/dev.mjs
```

PowerShell: `$env:TGO_TAXI_ADMIN_PHONES='["+998901234567"]'; node scripts/dev.mjs`

### The app on a phone

`cd mobile && npx expo start`, then scan the QR code with Expo Go. Create `mobile/.env` (git-ignored)
from `mobile/.env.example` and set `EXPO_PUBLIC_API_URL` to your computer's network address, e.g.
`http://192.168.1.20:8000` (Android emulator: `http://10.0.2.2:8000`). Add
`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` for the map on journey details.

## Settings

Backend: environment variables or `backend/.env` (see `backend/.env.example`). The main ones:

| Variable | Meaning |
|---|---|
| `TGO_DATABASE_URL` | PostgreSQL (`postgresql://…`) or SQLite |
| `TGO_SMS_PROVIDER` | `none`, `eskiz` (with `TGO_ESKIZ_EMAIL`, `TGO_ESKIZ_PASSWORD`, `TGO_ESKIZ_SENDER`) or `console` (development only) |
| `TGO_TAXI_ADMIN_PHONES` | JSON list of admin phone numbers |
| `TGO_TAXI_HOME_REGIONS` | A trip must start or end in one of these regions |
| `TGO_TAXI_DEFAULT_ORIGIN_ID` | Where place pickers start (`district-surxondaryo-sariosiyo`) |
| `TGO_TAXI_ROUTES_RESTRICTED` | `true`: only routes switched on in admin → Fares take journeys |
| `TGO_TAXI_APP_FEATURES` | App sections: `["explore","tai"]` |
| `TGO_TAXI_SUPPORT_PHONE`, `TGO_TAXI_SUPPORT_EMAIL` | Shown on the app's support screen |
| `TGO_TELEGRAM_BOT_TOKEN`, `TGO_TELEGRAM_BOT_USERNAME`, `TGO_TELEGRAM_WEBHOOK_SECRET` | Optional Telegram notifications |
| `TGO_CORS_ORIGINS` | Browser origins allowed to call the API |

Admin website: `API_INTERNAL_URL` (default `http://127.0.0.1:8000`).
App: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, `EXPO_PUBLIC_UZ_ALPHABET=1995`
(current Uzbek letters instead of the 2027 alphabet).

## Staff roles

`TGO_TAXI_ADMIN_PHONES` makes those numbers super admins; everyone else gets a role in the admin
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
