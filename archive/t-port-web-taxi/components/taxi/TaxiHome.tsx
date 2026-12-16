"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { ModeIcon } from "../ModeIcon";
import {
  card,
  ErrorNote,
  input,
  label,
  PlaceSelect,
  primary,
  secondary,
  SignedIn,
  Som,
  Stars,
  TaxiTabs,
  Tx,
  useClock,
  useTaxiData,
  useTx,
} from "./TaxiKit";
import { useLang } from "../LanguageSelect";
import { useMe } from "@/lib/session";
import { tashkentDay, tashkentIso, tashkentTime, taxiApi, type TaxiConfig, type Trip } from "@/lib/taxi";

/** Passenger start page: find a published trip, or send a request so drivers offer a price. */
export function TaxiHome() {
  const { config, places } = useTaxiData();
  const [tab, setTab] = useState<"find" | "request">("find");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");

  useEffect(() => {
    // The pilot's main stand, from the server's settings.
    const start = config?.default_origin_id;
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- default once the settings have loaded */
    if (start && places.length && !origin) setOrigin(places.find((p) => p.id === start)?.id ?? "");
  }, [places, origin, config]);

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3 py-4 sm:px-6 lg:px-0 lg:py-0">
      <header className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-blue/15 text-blue">
          <ModeIcon mode="taxi" className="h-7 w-7" />
        </span>
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">
            <Tx k="title" />
          </h1>
          <p className="text-sm text-muted">
            <Tx k="pilot" />
          </p>
        </div>
      </header>
      <TaxiTabs active="home" />
      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1 shadow-soft">
        {(["find", "request"] as const).map((id) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${tab === id ? "bg-blue text-white" : "text-ink/80"}`}
          >
            <Tx k={id === "find" ? "tabFind" : "tabRequest"} />
          </button>
        ))}
      </div>
      {tab === "find" ? (
        <FindTrips
          config={config}
          places={places}
          origin={origin}
          destination={destination}
          setOrigin={setOrigin}
          setDestination={setDestination}
          onAsk={() => setTab("request")}
        />
      ) : (
        <SignedIn next="/taxi">
          <RequestForm
            places={places}
            origin={origin}
            destination={destination}
            setOrigin={setOrigin}
            setDestination={setDestination}
          />
        </SignedIn>
      )}
    </div>
  );
}

function FindTrips({
  config,
  places,
  origin,
  destination,
  setOrigin,
  setDestination,
  onAsk,
}: {
  config: TaxiConfig | null;
  places: ReturnType<typeof useTaxiData>["places"];
  origin: string;
  destination: string;
  setOrigin: (v: string) => void;
  setDestination: (v: string) => void;
  onAsk: () => void;
}) {
  const id = useId();
  const [date, setDate] = useState("");
  const [seats, setSeats] = useState(1);
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const clock = useClock();
  const today = clock.day();

  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- default once the clock is known */
    if (today && !date) setDate(today);
  }, [today, date]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setTrips(await taxiApi.searchTrips(origin, destination, date, seats));
    } catch (err) {
      setError(err);
      setTrips(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={search} className={`${card} grid gap-3 sm:grid-cols-2`}>
        <div>
          <label htmlFor={`${id}-from`} className={label}>
            <Tx k="from" />
          </label>
          <PlaceSelect id={`${id}-from`} value={origin} onChange={setOrigin} places={places} />
        </div>
        <div>
          <label htmlFor={`${id}-to`} className={label}>
            <Tx k="to" />
          </label>
          <PlaceSelect id={`${id}-to`} value={destination} onChange={setDestination} places={places} />
        </div>
        <div>
          <label htmlFor={`${id}-date`} className={label}>
            <Tx k="date" />
          </label>
          <input
            id={`${id}-date`}
            type="date"
            value={date}
            min={today || undefined}
            max={config && today ? clock.day(config.max_days_ahead) : undefined}
            onChange={(e) => setDate(e.target.value)}
            required
            className={input}
          />
        </div>
        <div>
          <label htmlFor={`${id}-seats`} className={label}>
            <Tx k="seats" />
          </label>
          <select id={`${id}-seats`} value={seats} onChange={(e) => setSeats(Number(e.target.value))} className={input}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={busy || !origin || !destination} className={`${primary} sm:col-span-2`}>
          <Tx k="search" />
        </button>
      </form>
      <ErrorNote error={error} />
      {trips && trips.length === 0 && (
        <div className={`${card} text-center`}>
          <p className="font-semibold">
            <Tx k="noTrips" />
          </p>
          <p className="mt-1 text-sm text-muted">
            <Tx k="noTripsHint" />
          </p>
          <button type="button" onClick={onAsk} className={`${secondary} mt-3`}>
            <Tx k="tabRequest" />
          </button>
        </div>
      )}
      {trips && trips.length > 0 && (
        <ul className="space-y-3">
          {trips.map((trip) => (
            <li key={trip.id}>
              <TripCard trip={trip} seats={seats} config={config} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function TripCard({ trip, seats, config }: { trip: Trip; seats: number; config: TaxiConfig | null }) {
  const lang = useLang();
  const tx = useTx();
  const [me] = useMe();
  const [method, setMethod] = useState<string>("");
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const online = config?.payment_methods ?? [];

  async function book() {
    setBusy(true);
    setError(null);
    try {
      await taxiApi.book(trip.id, seats, online.length ? method || online[0] : null);
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-2xl font-bold tabular-nums">{tashkentTime(trip.departs_at)}</p>
          <p className="text-sm text-muted">{tashkentDay(trip.departs_at, lang)}</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold">
            <Som amount={trip.seat_price + trip.seat_commission} />
          </p>
          <p className="text-xs text-muted">
            <Tx k="perSeat" />
            {trip.seat_commission > 0 && (
              <>
                {" · "}
                <Tx k="fee" /> <Som amount={trip.seat_commission} />
              </>
            )}
          </p>
        </div>
      </div>
      <p className="font-semibold">
        {trip.origin_name} → {trip.destination_name}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span>
          {trip.driver.name} <Stars rating={trip.driver.rating} count={trip.driver.ratings_count} />
        </span>
        <span className="text-muted">
          {trip.driver.vehicle.make_model}, {trip.driver.vehicle.color}
        </span>
        <span className="font-medium text-success">
          <Tx k="seatsFree" vars={{ n: trip.seats_free }} />
        </span>
      </div>
      {(trip.pickup_point || trip.pickup_note) && (
        <p className="text-sm">
          <span className="text-muted">
            <Tx k="pickup" />:
          </span>{" "}
          {[trip.pickup_point?.name, trip.pickup_note].filter(Boolean).join(" — ")}
        </p>
      )}
      {trip.note && <p className="text-sm text-muted">{trip.note}</p>}
      {done ? (
        <p role="status" className="rounded-xl bg-success/15 px-3 py-2 text-sm font-medium text-success">
          <Tx k="booked" vars={{ m: config?.driver_reply_minutes ?? 10 }} />{" "}
          <Link href="/taxi/my" className="underline">
            <Tx k="myTrips" />
          </Link>
        </p>
      ) : me.status === "ready" ? (
        <div className="flex flex-wrap items-center gap-2">
          {online.length > 0 ? (
            <select
              aria-label={tx("payMethod")}
              value={method || online[0]}
              onChange={(e) => setMethod(e.target.value)}
              className={`${input} w-auto`}
            >
              {online.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-muted">
              <Tx k="payCash" />
            </span>
          )}
          <button type="button" onClick={book} disabled={busy} className={`${primary} ml-auto`}>
            <Tx k="book" /> · <Som amount={(trip.seat_price + trip.seat_commission) * seats} />
          </button>
        </div>
      ) : (
        <Link href="/taxi/login?next=/taxi" className={primary}>
          <Tx k="signIn" />
        </Link>
      )}
      <ErrorNote error={error} />
    </article>
  );
}

function RequestForm({
  places,
  origin,
  destination,
  setOrigin,
  setDestination,
}: {
  places: ReturnType<typeof useTaxiData>["places"];
  origin: string;
  destination: string;
  setOrigin: (v: string) => void;
  setDestination: (v: string) => void;
}) {
  const id = useId();
  const [date, setDate] = useState("");
  const [from, setFrom] = useState("08:00");
  const [until, setUntil] = useState("12:00");
  const [seats, setSeats] = useState(1);
  const [wholeCar, setWholeCar] = useState(false);
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const clock = useClock();
  const today = clock.day();

  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- default once the clock is known */
    if (today && !date) setDate(clock.day(1));
  }, [today, date, clock]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await taxiApi.createRequest({
        origin_id: origin,
        destination_id: destination,
        earliest_at: tashkentIso(date, from),
        latest_at: tashkentIso(date, until),
        seats,
        whole_car: wholeCar,
        wanted_price: price ? Number(price.replace(/\s/g, "")) : null,
        note: note || null,
      });
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className={`${card} text-center`} role="status">
        <p className="font-semibold text-success">
          <Tx k="requestSent" />
        </p>
        <Link href="/taxi/my" className={`${primary} mt-3`}>
          <Tx k="myTrips" />
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={send} className={`${card} grid gap-3 sm:grid-cols-2`}>
      <div>
        <label htmlFor={`${id}-from`} className={label}>
          <Tx k="from" />
        </label>
        <PlaceSelect id={`${id}-from`} value={origin} onChange={setOrigin} places={places} />
      </div>
      <div>
        <label htmlFor={`${id}-to`} className={label}>
          <Tx k="to" />
        </label>
        <PlaceSelect id={`${id}-to`} value={destination} onChange={setDestination} places={places} />
      </div>
      <div>
        <label htmlFor={`${id}-date`} className={label}>
          <Tx k="date" />
        </label>
        <input id={`${id}-date`} type="date" value={date} min={today || undefined} onChange={(e) => setDate(e.target.value)} required className={input} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={`${id}-a`} className={label}>
            <Tx k="earliest" />
          </label>
          <input id={`${id}-a`} type="time" value={from} onChange={(e) => setFrom(e.target.value)} required className={input} />
        </div>
        <div>
          <label htmlFor={`${id}-b`} className={label}>
            <Tx k="latest" />
          </label>
          <input id={`${id}-b`} type="time" value={until} onChange={(e) => setUntil(e.target.value)} required className={input} />
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-seats`} className={label}>
          <Tx k="seats" />
        </label>
        <select id={`${id}-seats`} value={seats} onChange={(e) => setSeats(Number(e.target.value))} className={input}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <label className="flex items-center gap-2 self-end pb-2.5 text-sm">
        <input type="checkbox" checked={wholeCar} onChange={(e) => setWholeCar(e.target.checked)} className="h-5 w-5" />
        <Tx k="wholeCar" />
      </label>
      <div>
        <label htmlFor={`${id}-price`} className={label}>
          <Tx k="wantedPrice" />
        </label>
        <input id={`${id}-price`} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d\s]/g, ""))} className={input} />
      </div>
      <div>
        <label htmlFor={`${id}-note`} className={label}>
          <Tx k="note" />
        </label>
        <input id={`${id}-note`} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} className={input} />
      </div>
      <div className="sm:col-span-2">
        <ErrorNote error={error} />
      </div>
      <button type="submit" disabled={busy || !origin || !destination} className={`${primary} sm:col-span-2`}>
        <Tx k="sendRequest" />
      </button>
    </form>
  );
}
