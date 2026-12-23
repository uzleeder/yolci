# Yölçi

**Your ride. Your route. Your choice.** Intercity taxi seats in Uzbekistan (UzLeeder ecosystem).
Drivers publish journeys and passengers book seats, or passengers post a request and drivers
send offers. The pilot serves trips that start or end in Surxondaryo, with Sariosiyo as the
default starting point.

Yölçi is its own product with its own code, database and accounts. It shares nothing with T-Port.

| Folder | What it is | Technology |
|---|---|---|
| `backend/` | The Yölçi API | Python 3.12+, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL (SQLite in tests) |
| `mobile/` | The app for passengers and drivers (Android, iOS, browser preview) | Expo SDK 58, React Native, Expo Router |
| `web/` | The admin website | Next.js 16, Tailwind |
| `docs/` | Status, setup, deployment, pilot operations, the Uzbek business spec | |
| `archive/` | Earlier taxi code from the T-Port repository, kept for reference only | |

## Run locally

```
cd backend && python -m venv .venv && .venv/Scripts/python -m pip install -e ".[dev]" && cd ..
npm --prefix web install
npm --prefix mobile install
node scripts/dev.mjs
```

The API runs on http://localhost:8000, the admin website on http://localhost:3100 and the app in
the browser on http://localhost:8001 (a phone-sized frame on wide screens). In development, sign-in
codes are written to the `[api]` log instead of being sent by SMS. Details: [docs/setup.md](docs/setup.md).

## Documents

* [docs/yolci.md](docs/yolci.md): architecture and honest status (what works, what is not built),
  including staff roles, their regions and the audit log.
* [docs/setup.md](docs/setup.md): development setup, settings and tests.
* [docs/deployment.md](docs/deployment.md): production deployment.
* [docs/yolci-pilot-operations.md](docs/yolci-pilot-operations.md): pilot operations checklist.
* [docs/taxi-pilot-spec.md](docs/taxi-pilot-spec.md): the business specification (Uzbek).
"# yolci" 
