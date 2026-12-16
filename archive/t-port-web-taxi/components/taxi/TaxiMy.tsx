"use client";

import { useCallback, useEffect, useState } from "react";
import { useLang } from "../LanguageSelect";
import {
  card,
  danger,
  ErrorNote,
  input,
  primary,
  secondary,
  SignedIn,
  Som,
  Stars,
  Status,
  TaxiTabs,
  Tx,
  useClock,
  useTaxiData,
  useTx,
} from "./TaxiKit";
import { tashkentDay, tashkentTime, taxiApi, type Booking, type RideRequest } from "@/lib/taxi";

const REFRESH_MS = 15_000; // the site has no live connection (Vercel); Telegram messages are instant

/** "My taxi trips" for passengers: bookings and requests with their offers. */
export function TaxiMy() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3 py-4 sm:px-6 lg:px-0 lg:py-0">
      <h1 className="text-3xl font-extrabold tracking-tight">
        <Tx k="myTrips" />
      </h1>
      <TaxiTabs active="my" />
      <SignedIn next="/taxi/my">
        <MyLists />
      </SignedIn>
    </div>
  );
}

function MyLists() {
  const { config } = useTaxiData();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [requests, setRequests] = useState<RideRequest[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => {
    Promise.all([taxiApi.myBookings(), taxiApi.myRequests()])
      .then(([b, r]) => {
        setBookings(b);
        setRequests(r);
        setError(null);
      })
      .catch(setError);
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const openRequests = (requests ?? []).filter((r) => r.status === "open");
  return (
    <div className="space-y-6">
      <ErrorNote error={error} />
      {openRequests.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">
            <Tx k="requests" />
          </h2>
          {openRequests.map((r) => (
            <RequestCard key={r.id} request={r} online={config?.payment_methods ?? []} onChange={load} />
          ))}
        </section>
      )}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">
          <Tx k="bookings" />
        </h2>
        {bookings === null ? (
          <div role="status" className="h-32 animate-pulse rounded-3xl bg-surface" />
        ) : bookings.length === 0 ? (
          <p className="text-muted">
            <Tx k="nothingYet" />
          </p>
        ) : (
          bookings.map((b) => <BookingCard key={b.id} booking={b} onChange={load} />)
        )}
      </section>
    </div>
  );
}

function RequestCard({ request: r, online, onChange }: { request: RideRequest; online: string[]; onChange: () => void }) {
  const lang = useLang();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChange();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {r.origin_name} → {r.destination_name}
        </p>
        <Status status={r.status} />
      </div>
      <p className="text-sm text-muted">
        {tashkentDay(r.earliest_at, lang)}, {tashkentTime(r.earliest_at)}–{tashkentTime(r.latest_at)} ·{" "}
        {r.whole_car ? <Tx k="wholeCar" /> : <>{r.seats} <Tx k="seats" /></>}
        {r.wanted_price && (
          <>
            {" · "}
            <Som amount={r.wanted_price} />
          </>
        )}
      </p>
      <h3 className="text-sm font-semibold">
        <Tx k="offers" /> ({r.offers.length})
      </h3>
      {r.offers.length === 0 ? (
        <p className="text-sm text-muted">
          <Tx k="noOffers" />
        </p>
      ) : (
        <ul className="space-y-2">
          {r.offers.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-2 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  <Som amount={o.price} /> · {tashkentTime(o.departs_at)}
                </p>
                <p className="text-sm">
                  {o.driver.name} <Stars rating={o.driver.rating} count={o.driver.ratings_count} /> ·{" "}
                  <span className="text-muted">
                    {o.driver.vehicle.make_model}, {o.driver.vehicle.color}
                  </span>
                </p>
                {o.note && <p className="text-xs text-muted">{o.note}</p>}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => taxiApi.acceptOffer(o.id, online[0] ?? null))}
                className={primary}
              >
                <Tx k="accept" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote error={error} />
      <button type="button" disabled={busy} onClick={() => run(() => taxiApi.cancelRequest(r.id))} className={danger}>
        <Tx k="cancelRequest" />
      </button>
    </article>
  );
}

export function BookingCard({ booking: b, onChange }: { booking: Booking; onChange: () => void }) {
  const lang = useLang();
  const tx = useTx();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<"none" | "rate" | "complain">("none");
  const [stars, setStars] = useState(5);
  const [text, setText] = useState("");
  const [kind, setKind] = useState("other");
  const [thanks, setThanks] = useState(false);
  const driverView = b.role === "driver";
  const { now } = useClock();

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChange();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const started = await taxiApi.pay(b.id);
      window.location.href = started.checkout_url;
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  return (
    <article className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">
            {b.trip.origin_name} → {b.trip.destination_name}
          </p>
          <p className="text-sm text-muted">
            {tashkentDay(b.trip.departs_at, lang)}, {tashkentTime(b.trip.departs_at)} · {b.seats} <Tx k="seats" />
          </p>
        </div>
        <Status status={b.status} />
      </div>
      <p className="text-sm">
        <Tx k="total" />: <strong><Som amount={b.total} /></strong>
        {b.commission > 0 && (
          <span className="text-muted">
            {" "}
            (<Tx k="fee" /> <Som amount={b.commission} />)
          </span>
        )}
        {b.payment_method === "cash" && (
          <span className="text-muted">
            {" · "}
            <Tx k="payCash" />
          </span>
        )}
      </p>
      <p className="text-sm">
        {b.other.name} <Stars rating={b.other.rating} count={b.other.ratings_count} />
        {!driverView && (
          <span className="text-muted">
            {" · "}
            {b.trip.driver.vehicle.make_model}, {b.trip.driver.vehicle.color}
          </span>
        )}
      </p>
      {b.other.phone && (
        <p className="text-sm">
          <Tx k={driverView ? "passengerPhone" : "driverPhone"} />:{" "}
          <a href={`tel:${b.other.phone}`} className="font-semibold text-blue underline">
            {b.other.phone}
          </a>
          {!driverView && b.trip.driver.vehicle.plate && (
            <>
              {" · "}
              <Tx k="plate" />: <strong>{b.trip.driver.vehicle.plate}</strong>
            </>
          )}
        </p>
      )}
      {(b.trip.pickup_point || b.trip.pickup_note) && (
        <p className="text-sm">
          <span className="text-muted">
            <Tx k="pickup" />:
          </span>{" "}
          {[b.trip.pickup_point?.name, b.trip.pickup_note].filter(Boolean).join(" — ")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {driverView && b.status === "pending" && (
          <>
            <button type="button" disabled={busy} onClick={() => run(() => taxiApi.bookingAction(b.id, "confirm"))} className={primary}>
              <Tx k="confirm" />
            </button>
            <button type="button" disabled={busy} onClick={() => run(() => taxiApi.bookingAction(b.id, "reject"))} className={danger}>
              <Tx k="reject" />
            </button>
            {b.respond_by && (
              <span className="self-center text-xs text-muted">
                <Tx k="respondBy" vars={{ time: tashkentTime(b.respond_by) }} />
              </span>
            )}
          </>
        )}
        {!driverView && b.status === "awaiting_payment" && (
          <button type="button" disabled={busy} onClick={pay} className={primary}>
            <Tx k="pay" /> · <Som amount={b.total} />
            {b.respond_by && (
              <span className="text-xs font-normal opacity-80">
                (<Tx k="payBy" vars={{ time: tashkentTime(b.respond_by) }} />)
              </span>
            )}
          </button>
        )}
        {driverView && b.status === "confirmed" && now !== undefined && new Date(b.trip.departs_at).getTime() < now && (
          <button type="button" disabled={busy} onClick={() => run(() => taxiApi.bookingAction(b.id, "no-show"))} className={secondary}>
            <Tx k="noShow" />
          </button>
        )}
        {b.can_cancel && (
          <button type="button" disabled={busy} onClick={() => run(() => taxiApi.bookingAction(b.id, "cancel"))} className={danger}>
            <Tx k="cancel" />
          </button>
        )}
        {b.can_rate && !thanks && (
          <button type="button" onClick={() => setPanel(panel === "rate" ? "none" : "rate")} className={secondary}>
            <Tx k="rate" />
          </button>
        )}
        {!thanks && (
          <button type="button" onClick={() => setPanel(panel === "complain" ? "none" : "complain")} className={secondary}>
            <Tx k="complain" />
          </button>
        )}
      </div>
      {panel === "rate" && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await taxiApi.rate(b.id, stars, text);
              setPanel("none");
              setThanks(true);
            });
          }}
        >
          <div role="radiogroup" aria-label={tx("rate")} className="flex">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={stars === n}
                aria-label={`${n}`}
                onClick={() => setStars(n)}
                className={`px-1 text-2xl ${n <= stars ? "text-gold" : "text-muted/40"}`}
              >
                ★
              </button>
            ))}
          </div>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={tx("note")} className={`${input} min-w-0 flex-1`} />
          <button type="submit" disabled={busy} className={primary}>
            <Tx k="send" />
          </button>
        </form>
      )}
      {panel === "complain" && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await taxiApi.complain(b.id, kind, text);
              setPanel("none");
              setThanks(true);
            });
          }}
        >
          <select aria-label={tx("complain")} value={kind} onChange={(e) => setKind(e.target.value)} className={input}>
            {["behaviour", "safety", "no_show", "price", "vehicle", "payment", "other"].map((k) => (
              <option key={k} value={k}>
                {tx(`kind.${k}` as Parameters<typeof tx>[0])}
              </option>
            ))}
          </select>
          <textarea value={text} onChange={(e) => setText(e.target.value)} minLength={10} maxLength={2000} rows={3} placeholder={tx("complaintText")} className={input} />
          <button type="submit" disabled={busy || text.trim().length < 10} className={primary}>
            <Tx k="send" />
          </button>
        </form>
      )}
      {thanks && (
        <p role="status" className="text-sm font-medium text-success">
          <Tx k="thanks" />
        </p>
      )}
      <ErrorNote error={error} />
    </article>
  );
}
