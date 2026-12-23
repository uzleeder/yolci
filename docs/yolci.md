# Yölçi: architecture and status

Yölçi is a standalone taxi product in the UzLeeder ecosystem: one app for passengers and drivers,
an admin website and an API with its own database. It was first built inside the T-Port
repository and moved into this separate project on 2026-12-14; T-Port is back to its own code.
The business specification (Uzbek) is [taxi-pilot-spec.md](taxi-pilot-spec.md).

## 1. Architecture

```
Yölçi app (mobile/, Expo) ──── Bearer token ──┐
                                            ├─> Yölçi API (backend/, FastAPI) ─> PostgreSQL
Yölçi admin (web/, Next.js) ── cookies + CSRF ┘        ├─ sign-in codes: Eskiz.uz SMS or Telegram Gateway
                                                     ├─ Telegram Bot API (optional notifications)
                                                     └─ payment gateways (interface only, none live)
```

* Accounts are phone numbers verified by a 6-digit SMS code. There are no passwords and no email.
  Where the Telegram bot is configured, both sign-in screens lead with Telegram. In the app it opens
  the bot, which confirms the number. On the admin website it is Telegram's own login button, which
  gives no phone number and so only signs in an account already tied to that Telegram; it needs the
  site's domain registered with BotFather (`/setdomain`). There is no Google sign-in and no button
  for one.
* Staff roles live in `taxi_staff_roles` and are described in `backend/app/taxi/access.py`:
  six roles, each with a set of permissions, and each (except the two platform-wide ones) limited
  to regions or districts. The phone numbers in `YOLCI_TAXI_ADMIN_PHONES` are super admins by
  configuration, so the owner can always get in before any role has been granted.
* The admin website proxies `/api/*` to the API, so its cookies stay on one site.
* Explore (the 14-region guide with its pictures in `backend/media/guide/`) and T-AI are sections of
  the app; `YOLCI_TAXI_APP_FEATURES` switches them on or off.
* T-AI is Yölçi's own rule-based trip assistant (`backend/app/assistant.py`, no external AI service).
  It turns "Sariosiyodan Toshkentga ertaga 2 kishi" (Uzbek, Russian or English) into a taxi search
  and answers "what to see in Samarkand" from the guide. It never says a taxi is free: only the
  search shows what drivers have published.

## 2. Status

**Built and covered by automated tests** (`backend/tests`, 40 tests):

1. Sign-in by SMS code: 5-minute codes, 5 attempts, 60-second resend wait, 5 codes per hour,
   Uzbek numbers only; codes are stored only as salted hashes.
2. Driver application: profile, car (category, year), document photos (private, ≤1.5 MB).
3. Admin review of drivers and cars; a changed car needs a new check before new journeys.
4. Journeys: drafts, publish, boarding, start, complete, cancel; seats taken atomically, so two
   passengers never get the same seat.
5. Search by route, day, car category and time; popular routes from real journeys.
6. Booking: price, fee and total shown before booking; driver confirms or rejects; unanswered
   bookings expire.
7. Requests and driver offers (second booking mode), ratings, complaints with the admin who took them.
8. Cash: the driver records cash received; earnings are counted only from recorded bookings.
9. Notifications inbox in the app (optionally also by Telegram).
10. Admin: drivers, cars, documents, bookings, journeys (suspend), people (block/unblock), status
    history, analytics from real records, payments and refunds, fare rules with route on/off
    switches, pickup points, complaints, statistics.
11. Account: name, sign out, delete the account.
12. T-AI trip assistant and the Explore guide.
13. Staff roles and regional scope: every admin endpoint asks for a named permission, and the
    records it returns are filtered to the staff member's own regions. A district operator does
    not see another district's journeys, bookings, people, pickup points or totals, and cannot
    reach them by guessing an id (out of scope reads as "not found"). Only a super admin may give
    or take away a role, and nobody may remove their own.
14. Audit log (`taxi_audit_log`): who changed which record, from what, to what and why, for driver
    and car decisions, journey suspensions, blocks, refunds, fares, pickup points, role changes
    and every view of a driver's document. Staff limited to regions see only their own entries.

**Built, checked in the browser, not yet on real phones:** the app's screens (onboarding, sign-in
with code boxes, Home, place picker, results with filters, journey details, seat selection, booking
confirmation, My trips, booking details, driver mode, notifications, profile, support, Explore,
T-AI). Android and iOS builds need an Expo account (EAS) and the store accounts.

**Not built (each needs an outside account or decision first):**

| Feature | What it needs |
|---|---|
| Real SMS delivery | An Eskiz.uz account and an approved message template. The Eskiz adapter exists but is untested against the live service. |
| Sign-in codes through Telegram (`telegram_gateway`) | A Telegram Gateway account, an access token and a prepaid balance funded through Fragment. Reaches only numbers that have Telegram, so it falls back to Eskiz. Adapter written, untested against the live service; Telegram publishes no country list, so +998 must be tried. |
| Online payments (Click, Uzum Pay, Google/Apple Pay) | Merchant contracts, a legal entity and the providers' keys. Today passengers pay drivers in cash. |
| Map with pins | Works with `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (Google Maps Static API). |
| Live driver location, route line, arrival times | Google Directions/Routes and live location from drivers' phones, plus a long-running server. |
| Push notifications | Expo push plus Firebase/APNs credentials. |

### A region has two names — fixed for the pilot region, open everywhere else

The place catalogue (`backend/app/data/`) names each region twice: the fourteen hand-written
cities use English names (`Samarkand Region`, `Kashkadarya Region`) and the generated districts
use Uzbek ones (`Samarqand viloyati`, `Qashqadaryo viloyati`).

This was not cosmetic. A role scoped `region:Surxondaryo viloyati` covered every district and
silently stopped at the city of Termez, which the catalogue filed under `Surkhandarya Region` —
a regional administrator missing a place inside their own region. The place picker showed the
same city twice over, once per spelling, as if it sat in two regions.

Surxondaryo now has one name. The city is `Termiz shahri` in `Surxondaryo viloyati`, with
`Termez` and `Термез` kept as search aliases so nobody has to know that, and
`YOLCI_TAXI_HOME_REGIONS` is back to a single entry.

The other thirteen regions are untouched, because nothing is scoped to them and no trip can be
taken in them. Before any of them is served, give it one name the same way: a region a grant
cannot fully cover is an access bug waiting to be found by whoever is denied.

## 3. Settings

Backend settings use the `YOLCI_` prefix: see `backend/.env.example` and [setup.md](setup.md).
No pilot place is fixed in code: home regions, the default starting point, admin phones, payment
methods, time limits, route restriction and app sections are all settings. Fares, commission,
open routes and pickup points are managed in the admin website.

## 4. Accounts and decisions still needed

| Item | For |
|---|---|
| Eskiz.uz account | SMS sign-in codes, and the fallback for anyone without Telegram |
| Telegram Gateway account + balance | Sign-in codes delivered inside Telegram ($0.01 each) |
| BotFather `/setdomain` for the admin site | Telegram's login button on the admin website |
| Expo account + EAS, Google Play Console, Apple Developer | Phone builds and store publishing (in the company's name) |
| Payment providers | Online payments |
| A new, restricted Google Maps key | Maps (the key pasted in chat earlier must be deleted and replaced) |
| Hosting for the API and database | Production (see [deployment.md](deployment.md)) |
| Legal advice | Storage of personal data, driver documents, who receives the money, refund rules |
