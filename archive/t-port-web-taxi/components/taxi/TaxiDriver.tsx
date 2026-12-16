"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useLang } from "../LanguageSelect";
import { BookingCard } from "./TaxiMy";
import {
  card,
  danger,
  ErrorNote,
  input,
  label,
  PlaceSelect,
  primary,
  secondary,
  SignedIn,
  Som,
  Status,
  TaxiTabs,
  Tx,
  useClock,
  useTaxiData,
  useTx,
} from "./TaxiKit";
import {
  shrinkPhoto,
  tashkentDay,
  tashkentIso,
  tashkentTime,
  taxiApi,
  type Booking,
  type DriverProfile,
  type Place,
  type PickupPoint,
  type RideRequest,
  type Trip,
} from "@/lib/taxi";
import type { TxKey } from "@/lib/taxi-i18n";

const REFRESH_MS = 15_000;

/** The driver's side: profile and documents until approved, then trips, bookings and requests. */
export function TaxiDriver() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3 py-4 sm:px-6 lg:px-0 lg:py-0">
      <h1 className="text-3xl font-extrabold tracking-tight">
        <Tx k="driverTitle" />
      </h1>
      <TaxiTabs active="driver" />
      <SignedIn next="/taxi/driver">
        <DriverArea />
      </SignedIn>
    </div>
  );
}

function DriverArea() {
  const { places } = useTaxiData();
  const [profile, setProfile] = useState<DriverProfile | null | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => {
    taxiApi.driverProfile().then(setProfile).catch(setError);
  }, []);
  useEffect(load, [load]);

  if (profile === undefined) return error ? <ErrorNote error={error} /> : <div role="status" className="h-40 animate-pulse rounded-3xl bg-surface" />;
  if (profile?.status === "approved") return <ApprovedDriver places={places} />;
  return <Onboarding profile={profile} onChange={setProfile} />;
}

// --- onboarding -------------------------------------------------------------------------------------
function Onboarding({ profile, onChange }: { profile: DriverProfile | null; onChange: (p: DriverProfile) => void }) {
  const id = useId();
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [make, setMake] = useState(profile?.vehicle?.make_model ?? "");
  const [color, setColor] = useState(profile?.vehicle?.color ?? "");
  const [plate, setPlate] = useState(profile?.vehicle?.plate ?? "");
  const [seats, setSeats] = useState(profile?.vehicle?.seats ?? 4);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const editable = !profile || ["draft", "rejected"].includes(profile.status);

  async function run(action: () => Promise<DriverProfile>) {
    setBusy(true);
    setError(null);
    try {
      onChange(await action());
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className={card}>
        {profile && (
          <p className="mb-2 flex flex-wrap items-center gap-2">
            <Status status={profile.status} />
            {profile.status_reason && <span className="text-sm text-muted">{profile.status_reason}</span>}
          </p>
        )}
        <p className="text-sm text-muted">
          <Tx k="driverIntro" />
        </p>
      </div>
      {profile?.status === "suspended" ? null : (
        <form
          className={`${card} grid gap-3 sm:grid-cols-2`}
          onSubmit={(e) => {
            e.preventDefault();
            run(() => taxiApi.saveDriverProfile({ full_name: fullName, vehicle: { make_model: make, color, plate, seats } }));
          }}
        >
          <div className="sm:col-span-2">
            <label htmlFor={`${id}-name`} className={label}>
              <Tx k="fullName" />
            </label>
            <input id={`${id}-name`} value={fullName} onChange={(e) => setFullName(e.target.value)} required minLength={3} maxLength={120} autoComplete="name" className={input} />
          </div>
          <div>
            <label htmlFor={`${id}-make`} className={label}>
              <Tx k="car" />
            </label>
            <input id={`${id}-make`} value={make} onChange={(e) => setMake(e.target.value)} required minLength={2} maxLength={60} placeholder="Chevrolet Cobalt" className={input} />
          </div>
          <div>
            <label htmlFor={`${id}-color`} className={label}>
              <Tx k="color" />
            </label>
            <input id={`${id}-color`} value={color} onChange={(e) => setColor(e.target.value)} required minLength={2} maxLength={30} className={input} />
          </div>
          <div>
            <label htmlFor={`${id}-plate`} className={label}>
              <Tx k="plate" />
            </label>
            <input id={`${id}-plate`} value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} required minLength={5} maxLength={16} placeholder="75 A 123 BC" className={input} />
          </div>
          <div>
            <label htmlFor={`${id}-seats`} className={label}>
              <Tx k="carSeats" />
            </label>
            <select id={`${id}-seats`} value={seats} onChange={(e) => setSeats(Number(e.target.value))} className={input}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={busy} className={`${primary} sm:col-span-2`}>
            <Tx k="save" />
          </button>
        </form>
      )}
      {profile && profile.status !== "suspended" && <Documents profile={profile} onChange={onChange} />}
      <ErrorNote error={error} />
      {profile && editable && (
        <button
          type="button"
          disabled={busy || profile.missing_documents.length > 0 || !profile.vehicle}
          onClick={() => run(taxiApi.submitDriver)}
          className={`${primary} w-full`}
        >
          <Tx k="submit" />
        </button>
      )}
    </div>
  );
}

const DOCS = ["driving_licence", "vehicle_registration", "driver_photo", "vehicle_photo", "taxi_licence"] as const;

function Documents({ profile, onChange }: { profile: DriverProfile; onChange: (p: DriverProfile) => void }) {
  const id = useId();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [expiry, setExpiry] = useState<Record<string, string>>({});
  const clock = useClock();

  async function upload(kind: string, file: File | undefined) {
    if (!file) return;
    setBusy(kind);
    setError(null);
    try {
      const photo = await shrinkPhoto(file);
      onChange(await taxiApi.uploadDocument(kind, photo, expiry[kind] || null));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className={`${card} space-y-3`}>
      <h2 className="text-lg font-bold">
        <Tx k="documents" />
      </h2>
      <p className="text-sm text-muted">
        <Tx k="docHelp" />
      </p>
      <ul className="space-y-3">
        {DOCS.map((kind) => {
          const have = profile.documents.find((d) => d.kind === kind);
          const required = profile.missing_documents.includes(kind) || ["driving_licence", "vehicle_registration", "driver_photo"].includes(kind);
          return (
            <li key={kind} className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-2 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  <Tx k={`doc.${kind}` as TxKey} />
                  {required && <span className="text-danger"> *</span>}
                </p>
                {have ? (
                  <p className="text-xs text-success">
                    ✓ <Tx k="uploaded" /> {have.expires_on && `· ${have.expires_on}`}
                  </p>
                ) : null}
              </div>
              {(kind === "driving_licence" || kind === "taxi_licence") && (
                <label className="text-xs text-muted">
                  <Tx k="expiresOn" />
                  <input
                    type="date"
                    value={expiry[kind] ?? ""}
                    min={clock.day(1) || undefined}
                    onChange={(e) => setExpiry({ ...expiry, [kind]: e.target.value })}
                    className={`${input} mt-1 py-1.5`}
                  />
                </label>
              )}
              <label htmlFor={`${id}-${kind}`} className={`${secondary} cursor-pointer`}>
                {busy === kind ? <Tx k="loading" /> : <Tx k="upload" />}
              </label>
              <input
                id={`${id}-${kind}`}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                disabled={busy !== null}
                onChange={(e) => upload(kind, e.target.files?.[0])}
              />
            </li>
          );
        })}
      </ul>
      <ErrorNote error={error} />
    </section>
  );
}

// --- approved driver --------------------------------------------------------------------------------------
function ApprovedDriver({ places }: { places: Place[] }) {
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [requests, setRequests] = useState<RideRequest[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => {
    Promise.all([taxiApi.myTrips(), taxiApi.openRequests()])
      .then(([t, r]) => {
        setTrips(t);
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

  const active = (trips ?? []).filter((t) => ["published", "full", "in_progress"].includes(t.status));
  return (
    <div className="space-y-6">
      <ErrorNote error={error} />
      <section className="space-y-3">
        <h2 className="text-lg font-bold">
          <Tx k="openRequests" />
        </h2>
        {requests === null ? null : requests.length === 0 ? (
          <p className="text-muted">
            <Tx k="noRequests" />
          </p>
        ) : (
          requests.map((r) => <OpenRequest key={r.id} request={r} onDone={load} />)
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-bold">
          <Tx k="myPublished" />
        </h2>
        {trips === null ? null : active.length === 0 ? (
          <p className="text-muted">
            <Tx k="nothingYet" />
          </p>
        ) : (
          active.map((t) => <DriverTrip key={t.id} trip={t} onChange={load} />)
        )}
      </section>
      <PublishTrip places={places} onDone={load} />
    </div>
  );
}

function PublishTrip({ places, onDone }: { places: Place[]; onDone: () => void }) {
  const id = useId();
  const tx = useTx();
  const { config } = useTaxiData();
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("08:00");
  const [seats, setSeats] = useState(4);
  const [price, setPrice] = useState("");
  const [points, setPoints] = useState<PickupPoint[]>([]);
  const [point, setPoint] = useState("");
  const [pickupNote, setPickupNote] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const clock = useClock();
  const today = clock.day();

  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- default once the clock is known */
    if (today && !date) setDate(clock.day(1));
  }, [today, date, clock]);
  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- default once the settings have loaded */
    if (!origin && config?.default_origin_id) setOrigin(config.default_origin_id);
  }, [origin, config]);
  useEffect(() => {
    if (!origin) return;
    taxiApi.pickupPoints(origin).then(setPoints).catch(() => setPoints([]));
  }, [origin]);

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(false);
    try {
      await taxiApi.createTrip({
        origin_id: origin,
        destination_id: destination,
        departs_at: tashkentIso(date, time),
        seats,
        seat_price: Number(price.replace(/\s/g, "")),
        pickup_point_id: point || null,
        pickup_note: pickupNote || null,
        note: note || null,
      });
      setOk(true);
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={publish} className={`${card} grid gap-3 sm:grid-cols-2`}>
      <h2 className="text-lg font-bold sm:col-span-2">
        <Tx k="publishTrip" />
      </h2>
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
      <div>
        <label htmlFor={`${id}-time`} className={label}>
          <Tx k="departure" />
        </label>
        <input id={`${id}-time`} type="time" value={time} onChange={(e) => setTime(e.target.value)} required className={input} />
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
      <div>
        <label htmlFor={`${id}-price`} className={label}>
          <Tx k="seatPrice" />
        </label>
        <input id={`${id}-price`} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d\s]/g, ""))} required className={input} />
      </div>
      {points.length > 0 && (
        <div>
          <label htmlFor={`${id}-point`} className={label}>
            <Tx k="pickup" />
          </label>
          <select id={`${id}-point`} value={point} onChange={(e) => setPoint(e.target.value)} className={input}>
            <option value="">{tx("choose")}</option>
            {points.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor={`${id}-pnote`} className={label}>
          <Tx k="pickupNote" />
        </label>
        <input id={`${id}-pnote`} maxLength={280} value={pickupNote} onChange={(e) => setPickupNote(e.target.value)} className={input} />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${id}-note`} className={label}>
          <Tx k="note" />
        </label>
        <input id={`${id}-note`} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} className={input} />
      </div>
      <div className="sm:col-span-2">
        <ErrorNote error={error} />
        {ok && (
          <p role="status" className="text-sm font-medium text-success">
            ✓ <Tx k="status.published" />
          </p>
        )}
      </div>
      <button type="submit" disabled={busy || !destination || !price} className={`${primary} sm:col-span-2`}>
        <Tx k="publish" />
      </button>
    </form>
  );
}

function DriverTrip({ trip, onChange }: { trip: Trip; onChange: () => void }) {
  const lang = useLang();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    taxiApi.tripBookings(trip.id).then(setBookings).catch(setError);
  }, [trip.id]);
  useEffect(load, [load, trip]);

  async function act(action: "start" | "complete" | "cancel") {
    setBusy(true);
    setError(null);
    try {
      await taxiApi.tripAction(trip.id, action);
      onChange();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const live = bookings.filter((b) => ["pending", "awaiting_payment", "confirmed", "completed", "no_show"].includes(b.status));
  return (
    <article className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">
            {trip.origin_name} → {trip.destination_name}
          </p>
          <p className="text-sm text-muted">
            {tashkentDay(trip.departs_at, lang)}, {tashkentTime(trip.departs_at)} · <Som amount={trip.seat_price} /> ·{" "}
            <Tx k="seatsFree" vars={{ n: trip.seats_free }} />
          </p>
        </div>
        <Status status={trip.status} />
      </div>
      {live.length === 0 ? (
        <p className="text-sm text-muted">
          <Tx k="noBookings" />
        </p>
      ) : (
        <ul className="space-y-2">
          {live.map((b) => (
            <li key={b.id}>
              <BookingCard
                booking={b}
                onChange={() => {
                  load();
                  onChange();
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <ErrorNote error={error} />
      <div className="flex flex-wrap gap-2">
        {(trip.status === "published" || trip.status === "full") && (
          <>
            <button type="button" disabled={busy} onClick={() => act("start")} className={primary}>
              <Tx k="start" />
            </button>
            <button type="button" disabled={busy} onClick={() => act("cancel")} className={danger}>
              <Tx k="cancelTrip" />
            </button>
          </>
        )}
        {trip.status === "in_progress" && (
          <button type="button" disabled={busy} onClick={() => act("complete")} className={primary}>
            <Tx k="complete" />
          </button>
        )}
      </div>
    </article>
  );
}

function OpenRequest({ request: r, onDone }: { request: RideRequest; onDone: () => void }) {
  const id = useId();
  const lang = useLang();
  const [price, setPrice] = useState(r.my_offer ? String(r.my_offer.price) : r.wanted_price ? String(r.wanted_price) : "");
  const [time, setTime] = useState(r.my_offer ? tashkentTime(r.my_offer.departs_at) : tashkentTime(r.earliest_at));
  const [note, setNote] = useState(r.my_offer?.note ?? "");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const day = new Date(new Date(r.earliest_at).getTime() + 5 * 3_600_000).toISOString().slice(0, 10);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onDone();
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
        {r.my_offer?.status === "sent" && (
          <span className="rounded-full bg-blue/15 px-2.5 py-0.5 text-xs font-semibold text-blue">
            <Tx k="yourOffer" />: <Som amount={r.my_offer.price} />
          </span>
        )}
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
        {" · "}
        <Tx k="offers" />: {r.offers_count}
      </p>
      {r.note && <p className="text-sm">{r.note}</p>}
      <form
        className="grid gap-2 sm:grid-cols-[1fr_8rem_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => taxiApi.makeOffer(r.id, Number(price.replace(/\s/g, "")), tashkentIso(day, time), note || null));
        }}
      >
        <label className="sr-only" htmlFor={`${id}-price`}>
          <Tx k="offerPrice" />
        </label>
        <input id={`${id}-price`} inputMode="numeric" required value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d\s]/g, ""))} placeholder="soʻm" className={input} />
        <label className="sr-only" htmlFor={`${id}-time`}>
          <Tx k="departure" />
        </label>
        <input id={`${id}-time`} type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={input} />
        <label className="sr-only" htmlFor={`${id}-note`}>
          <Tx k="note" />
        </label>
        <input id={`${id}-note`} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} className={input} />
        <button type="submit" disabled={busy || !price} className={primary}>
          <Tx k="sendOffer" />
        </button>
      </form>
      {r.my_offer?.status === "sent" && (
        <button type="button" disabled={busy} onClick={() => run(() => taxiApi.withdrawOffer(r.my_offer!.id))} className={secondary}>
          <Tx k="withdraw" />
        </button>
      )}
      <ErrorNote error={error} />
    </article>
  );
}
