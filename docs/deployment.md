# Production deployment

Status: a plan, not yet carried out. No Yölçi production environment exists.

## Pieces

| Piece | Where | Notes |
|---|---|---|
| Database | Managed PostgreSQL (for example Supabase or a server in Uzbekistan; see the legal question on storage) | Daily backups; test a restore before the pilot |
| API | A container host (`backend/Dockerfile`) or any Python host | Runs migrations on start (`docker-entrypoint.sh`); set `YOLCI_SKIP_MIGRATIONS=1` with several replicas and migrate once per release |
| Admin website | Vercel or any Node host (`web/`, `npm run build && npm start`) | `API_INTERNAL_URL` must point at the API; serve it on its own domain (for example `admin.yolci.uz`) |
| App | Expo EAS builds for Google Play and the App Store | `EXPO_PUBLIC_API_URL` = the public API address |

## API settings for production

```
YOLCI_ENVIRONMENT=production
YOLCI_DATABASE_URL=postgresql://…              # never the development password
YOLCI_CORS_ORIGINS=["https://admin.yolci.uz"]   # https only
YOLCI_SMS_PROVIDER=eskiz
YOLCI_ESKIZ_EMAIL=…  YOLCI_ESKIZ_PASSWORD=…  YOLCI_ESKIZ_SENDER=…
YOLCI_TAXI_ADMIN_PHONES=["+998…"]
YOLCI_LOG_FORMAT=json
```

The API refuses to start in production with development defaults: console SMS, the test payment
sandbox, a development database password, non-https origins, or a Telegram token without a
32-character webhook secret. Keep secrets in the host's secret settings, never in the repository.

## Release steps

1. Run the checks in [setup.md](setup.md); record the commit and results.
2. Back up the database.
3. Apply migrations (`alembic upgrade head`) on staging first, then production.
4. Deploy the API, check `/health` (`database: ok`).
5. Deploy the admin website; sign in with an admin phone.
6. Build the app with EAS (`npx eas-cli@latest build`) and test on real Android and iOS phones
   before submitting to the stores.
7. Go through [yolci-pilot-operations.md](yolci-pilot-operations.md).

Rollback: redeploy the previous API and website release. Do not downgrade the database
automatically; restore a backup only after checking what would be lost.
