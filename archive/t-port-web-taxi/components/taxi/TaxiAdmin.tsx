"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useLang } from "../LanguageSelect";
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
  Stars,
  Status,
  TaxiTabs,
  Tx,
  useTaxiData,
  useTx,
} from "./TaxiKit";
import { useMe } from "@/lib/session";
import {
  adminApi,
  tashkentDay,
  tashkentTime,
  type AdminBooking,
  type AdminDriver,
  type Complaint,
  type FareRule,
  type Payment,
  type PickupPoint,
  type Place,
  type TaxiStats,
} from "@/lib/taxi";
import type { TxKey } from "@/lib/taxi-i18n";

type Section = "drivers" | "bookings" | "payments" | "fares" | "pickups" | "complaints" | "stats" | "journeys" | "users" | "history" | "analytics";
const SECTIONS: Section[] = ["drivers", "bookings", "journeys", "users", "history", "analytics", "payments", "fares", "pickups", "complaints", "stats"];

/** TGO admin panel (docs/taxi-pilot-spec.md, section 12). */
export function TaxiAdmin() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-3 py-4 sm:px-6 lg:px-0 lg:py-0">
      <h1 className="text-3xl font-extrabold tracking-tight">
        <Tx k="adminTitle" />
      </h1>
      <TaxiTabs active="admin" />
      <SignedIn next="/taxi/admin">
        <AdminGate />
      </SignedIn>
    </div>
  );
}

function AdminGate() {
  const [me] = useMe();
  if (me.status === "ready" && !me.me.user.is_admin) {
    return (
      <p className={card}>
        <Tx k="adminOnly" />
      </p>
    );
  }
  return <AdminPanel />;
}

function AdminPanel() {
  const { places } = useTaxiData();
  const [section, setSection] = useState<Section>("drivers");
  return (
    <div className="space-y-4">
      <div role="tablist" className="flex gap-1 overflow-x-auto rounded-2xl bg-surface p-1 shadow-soft [scrollbar-width:none]">
        {SECTIONS.map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={section === s}
            onClick={() => setSection(s)}
            className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold ${section === s ? "bg-blue text-white" : "text-ink/80"}`}
          >
            <Tx k={`a.${s}` as TxKey} />
          </button>
        ))}
      </div>
      {section === "drivers" && <Drivers />}
      {section === "bookings" && <Bookings />}
      {section === "payments" && <Payments />}
      {section === "fares" && <Fares places={places} />}
      {section === "pickups" && <Pickups places={places} />}
      {section === "complaints" && <Complaints />}
      {section === "stats" && <Stats />}
      {(["journeys", "users", "history", "analytics"] as string[]).includes(section) && <Operations key={section} section={section as OperationsSection} />}
    </div>
  );
}

type OperationsSection = "journeys" | "users" | "history" | "analytics";
const operationColumns: Record<OperationsSection, string[]> = {
  journeys: ["route", "departs_at", "status", "driver_name", "seats_free", "seats_total", "seat_price", "bookings"],
  users: ["display_name", "phone", "is_active", "is_admin", "driver_status", "bookings", "created_at"],
  history: ["subject_type", "subject_id", "old_status", "new_status", "reason", "at"],
  analytics: ["metric", "value"],
};

function Operations({ section }: { section: OperationsSection }) {
  const load = useCallback(async () => {
    if (section !== "analytics") return adminApi[section]();
    const data = await adminApi.analytics();
    return Object.entries(data).flatMap(([metric, value]): Record<string, unknown>[] =>
      metric === "daily_bookings" && Array.isArray(value)
        ? value.map((day: { date: string; count: number }) => ({ metric: day.date, value: day.count }))
        : [{ metric, value }]);
  }, [section]);
  const { items, error, reload } = useList(load);
  const columns = operationColumns[section];
  return (
    <section className={`${card} space-y-3`} aria-label={section}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold"><Tx k={`a.${section}` as TxKey} /></h2>
        <button type="button" className={secondary} onClick={reload}><Tx k="a.refresh" /></button>
      </div>
      {error ? <ErrorNote error={error} /> : null}
      <Empty items={items} />
      {!!items?.length && <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={section}>
        <table className="w-full text-left text-sm">
          <thead><tr>{columns.map((column) => <th key={column} scope="col" className="whitespace-nowrap p-2 font-semibold">{column.replaceAll("_", " ")}</th>)}</tr></thead>
          <tbody>{items.map((row, index) => <tr key={String(row.id ?? index)} className="border-t border-ink/10">
            {columns.map((column) => <td key={column} className="max-w-xs break-words p-2">{row[column] == null ? "—" : typeof row[column] === "boolean" ? (row[column] ? "✓" : "—") : String(row[column])}</td>)}
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  );
}

/** Loads a list and reloads it after each action. */
function useList<T>(load: () => Promise<T[]>) {
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const reload = useCallback(() => {
    load()
      .then((x) => {
        setItems(x);
        setError(null);
      })
      .catch(setError);
  }, [load]);
  useEffect(reload, [reload]);
  return { items, error, reload };
}

function StatusFilter({
  value,
  onChange,
  options,
  alias = {},
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  alias?: Record<string, string>;
}) {
  const tx = useTx();
  return (
    <select aria-label="Status" value={value} onChange={(e) => onChange(e.target.value)} className={`${input} w-auto`}>
      <option value="">{tx("a.all")}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {tx(`status.${alias[o] ?? o}` as TxKey)}
        </option>
      ))}
    </select>
  );
}

function Empty({ items }: { items: unknown[] | null }) {
  if (items === null) return <div role="status" className="h-32 animate-pulse rounded-3xl bg-surface" />;
  if (items.length === 0)
    return (
      <p className="text-muted">
        <Tx k="nothingYet" />
      </p>
    );
  return null;
}

// --- drivers ---------------------------------------------------------------------------------------
function Drivers() {
  const [status, setStatus] = useState("submitted");
  const load = useCallback(() => adminApi.drivers(status), [status]);
  const { items, error, reload } = useList(load);
  return (
    <section className="space-y-3">
      <StatusFilter value={status} onChange={setStatus} options={["submitted", "approved", "rejected", "suspended", "draft"]} />
      <ErrorNote error={error} />
      <Empty items={items} />
      {items?.map((d) => <DriverCard key={d.id} driver={d} onChange={reload} />)}
    </section>
  );
}

function DriverCard({ driver: d, onChange }: { driver: AdminDriver; onChange: () => void }) {
  const lang = useLang();
  const tx = useTx();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function review(decision: "approve" | "reject" | "suspend") {
    if (decision !== "approve" && !reason.trim()) {
      setNote(tx("reasonNeeded"));
      return;
    }
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await adminApi.review(d.id, decision, reason.trim() || null);
      onChange();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg font-bold">{d.full_name}</p>
          <p className="text-sm text-muted">
            {d.phone && (
              <a href={`tel:${d.phone}`} className="text-blue underline">
                {d.phone}
              </a>
            )}
            {d.telegram_name && <> · Telegram: {d.telegram_name}</>} · <Tx k="joined" />: {tashkentDay(d.created_at, lang)}
          </p>
          <Stars rating={d.rating} count={d.ratings_count} />
        </div>
        <Status status={d.status} />
      </div>
      {d.vehicle && (
        <p className="text-sm">
          {d.vehicle.make_model}, {d.vehicle.color} · <strong>{d.vehicle.plate}</strong> · {d.vehicle.seats} <Tx k="seats" />
        </p>
      )}
      {d.status_reason && <p className="text-sm text-muted">{d.status_reason}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {["driving_licence", "vehicle_registration", "driver_photo", "vehicle_photo", "taxi_licence"].map((kind) => {
          const doc = d.documents.find((x) => x.kind === kind);
          return (
            <figure key={kind} className="rounded-2xl bg-surface-2 p-2">
              {doc ? (
                <a href={adminApi.documentUrl(doc.id)} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private image behind the admin session */}
                  <img src={adminApi.documentUrl(doc.id)} alt={tx(`doc.${kind}` as TxKey)} loading="lazy" className="h-28 w-full rounded-xl object-cover" />
                </a>
              ) : (
                <div className="grid h-28 place-items-center rounded-xl text-xs text-muted">
                  <Tx k="noDocument" />
                </div>
              )}
              <figcaption className="mt-1 text-xs">
                <Tx k={`doc.${kind}` as TxKey} />
                {doc?.expires_on && <span className="text-muted"> · {doc.expires_on}</span>}
              </figcaption>
            </figure>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={280} placeholder={tx("reason")} className={`${input} min-w-0 flex-1`} />
        {(d.status === "submitted" || d.status === "suspended") && (
          <button type="button" disabled={busy} onClick={() => review("approve")} className={primary}>
            <Tx k="approve" />
          </button>
        )}
        {d.status === "submitted" && (
          <button type="button" disabled={busy} onClick={() => review("reject")} className={danger}>
            <Tx k="reject" />
          </button>
        )}
        {(d.status === "approved" || d.status === "submitted") && (
          <button type="button" disabled={busy} onClick={() => review("suspend")} className={danger}>
            <Tx k="suspend" />
          </button>
        )}
      </div>
      {note && (
        <p role="alert" className="text-sm text-danger">
          {note}
        </p>
      )}
      <ErrorNote error={error} />
    </article>
  );
}

// --- bookings and payments ------------------------------------------------------------------------
function Bookings() {
  const lang = useLang();
  const [status, setStatus] = useState("");
  const load = useCallback(() => adminApi.bookings(status), [status]);
  const { items, error } = useList<AdminBooking>(load);
  return (
    <section className="space-y-3">
      <StatusFilter
        value={status}
        onChange={setStatus}
        options={["pending", "awaiting_payment", "confirmed", "completed", "rejected", "expired", "cancelled_by_passenger", "cancelled_by_driver", "no_show"]}
      />
      <ErrorNote error={error} />
      <Empty items={items} />
      {items && items.length > 0 && (
        <div className={`${card} overflow-x-auto p-0 sm:p-0`}>
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="text-xs uppercase text-muted">
              <tr>
                <th className="px-3 py-2"><Tx k="route" /></th>
                <th className="px-3 py-2"><Tx k="departure" /></th>
                <th className="px-3 py-2"><Tx k="passenger" /></th>
                <th className="px-3 py-2"><Tx k="driverTitle" /></th>
                <th className="px-3 py-2 text-right"><Tx k="total" /></th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((b) => (
                <tr key={b.id} className="border-t border-line align-top">
                  <td className="px-3 py-2">
                    {b.route}
                    <span className="block text-xs text-muted">
                      {b.seats} <Tx k="seats" /> · {b.payment_method}
                      {b.source === "request" && " · soʻrov"}
                    </span>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {tashkentDay(b.departs_at, lang)} {tashkentTime(b.departs_at)}
                  </td>
                  <td className="px-3 py-2">{b.passenger_phone}</td>
                  <td className="px-3 py-2">{b.driver_name}</td>
                  <td className="px-3 py-2 text-right">
                    <Som amount={b.total} />
                  </td>
                  <td className="px-3 py-2">
                    <Status status={b.status} />
                    {b.status_reason && <span className="block text-xs text-muted">{b.status_reason}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Payments() {
  const [status, setStatus] = useState("");
  const load = useCallback(() => adminApi.payments(status), [status]);
  const { items, error, reload } = useList<Payment>(load);
  return (
    <section className="space-y-3">
      <StatusFilter value={status} onChange={setStatus} options={["paid", "partially_refunded", "refunded", "pending", "failed"]} />
      <ErrorNote error={error} />
      <Empty items={items} />
      {items?.map((p) => <PaymentCard key={p.id} payment={p} onChange={reload} />)}
    </section>
  );
}

function PaymentCard({ payment: p, onChange }: { payment: Payment; onChange: () => void }) {
  const lang = useLang();
  const tx = useTx();
  const left = p.amount - p.refunded_amount;
  const [amount, setAmount] = useState(String(left));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const refundable = p.status === "paid" || p.status === "partially_refunded";

  async function refund(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminApi.refund(p.id, Number(amount.replace(/\s/g, "")), reason);
      onChange();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`${card} space-y-2`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          <Som amount={p.amount} /> · {p.method}
          {p.refunded_amount > 0 && (
            <span className="text-sm font-normal text-muted">
              {" "}
              (<Tx k="refunded" /> <Som amount={p.refunded_amount} />)
            </span>
          )}
        </p>
        <Status status={p.status} />
      </div>
      <p className="text-xs text-muted">
        {tashkentDay(p.created_at, lang)} {tashkentTime(p.created_at)} · {p.id.slice(0, 8)}
      </p>
      {refundable && (
        <form onSubmit={refund} className="flex flex-wrap gap-2">
          <input aria-label={tx("amount")} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d\s]/g, ""))} className={`${input} w-36`} />
          <input aria-label={tx("reason")} placeholder={tx("reason")} required minLength={3} maxLength={280} value={reason} onChange={(e) => setReason(e.target.value)} className={`${input} min-w-0 flex-1`} />
          <button type="submit" disabled={busy || !amount} className={danger}>
            <Tx k="refund" />
          </button>
        </form>
      )}
      <ErrorNote error={error} />
    </article>
  );
}

// --- fares and pickup points ------------------------------------------------------------------------
function CorridorSelect({ id, value, onChange, places }: { id: string; value: string; onChange: (v: string) => void; places: Place[] }) {
  const tx = useTx();
  const regions = useMemo(() => [...new Set(places.map((p) => p.region))].sort(), [places]);
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} required className={input}>
      <option value="">{tx("choose")}</option>
      <optgroup label={tx("otherGroup")}>
        {regions.map((r) => (
          <option key={r} value={`region:${r}`}>
            {r}
          </option>
        ))}
      </optgroup>
      <optgroup label={tx("route")}>
        {places.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {p.home ? "" : ` · ${p.region}`}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

function corridorName(value: string, places: Place[]): string {
  if (value.startsWith("region:")) return value.slice(7);
  return places.find((p) => p.id === value)?.name ?? value;
}

function Fares({ places }: { places: Place[] }) {
  const id = useId();
  const { items, error, reload } = useList<FareRule>(adminApi.fareRules);
  const empty: FareRule = { origin: "region:Surxondaryo viloyati", destination: "", seat_min: 0, seat_max: 0, car_min: 0, car_max: 0, commission_percent: 0 };
  const [rule, setRule] = useState<FareRule>(empty);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const num = (k: keyof FareRule) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setRule({ ...rule, [k]: Number(e.target.value.replace(/\D/g, "")) || 0 });

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setSaveError(null);
    try {
      await action();
      reload();
    } catch (e) {
      setSaveError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <p className="text-sm text-muted">
        <Tx k="fareHelp" />
      </p>
      <form
        className={`${card} grid gap-3 sm:grid-cols-2`}
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await adminApi.saveFareRule(rule);
            setRule(empty);
          });
        }}
      >
        <div>
          <label htmlFor={`${id}-o`} className={label}>
            <Tx k="from" />
          </label>
          <CorridorSelect id={`${id}-o`} value={rule.origin} onChange={(v) => setRule({ ...rule, origin: v })} places={places} />
        </div>
        <div>
          <label htmlFor={`${id}-d`} className={label}>
            <Tx k="to" />
          </label>
          <CorridorSelect id={`${id}-d`} value={rule.destination} onChange={(v) => setRule({ ...rule, destination: v })} places={places} />
        </div>
        {(["seat_min", "seat_max", "car_min", "car_max"] as const).map((k) => (
          <div key={k}>
            <label htmlFor={`${id}-${k}`} className={label}>
              <Tx k={{ seat_min: "seatMin", seat_max: "seatMax", car_min: "carMin", car_max: "carMax" }[k] as TxKey} /> (soʻm)
            </label>
            <input id={`${id}-${k}`} inputMode="numeric" required value={rule[k] || ""} onChange={num(k)} className={input} />
          </div>
        ))}
        <div>
          <label htmlFor={`${id}-c`} className={label}>
            <Tx k="commission" />
          </label>
          <input id={`${id}-c`} type="number" min={0} max={50} value={rule.commission_percent} onChange={num("commission_percent")} className={input} />
        </div>
        <button type="submit" disabled={busy || !rule.destination} className={`${primary} self-end`}>
          <Tx k="save" />
        </button>
      </form>
      <ErrorNote error={saveError ?? error} />
      <Empty items={items} />
      {items?.map((r) => (
        <article key={r.id} className={`${card} flex flex-wrap items-center gap-3`}>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {corridorName(r.origin, places)} → {corridorName(r.destination, places)}
            </p>
            <p className="text-sm text-muted">
              <Tx k="perSeat" />: <Som amount={r.seat_min} /> – <Som amount={r.seat_max} /> · <Tx k="wholeCar" />: <Som amount={r.car_min} /> –{" "}
              <Som amount={r.car_max} /> · {r.commission_percent}%
            </p>
          </div>
          <button type="button" onClick={() => setRule(r)} className={secondary}>
            ✎
          </button>
          <button type="button" disabled={busy} onClick={() => run(() => adminApi.deleteFareRule(r.id!))} className={danger}>
            <Tx k="remove" />
          </button>
        </article>
      ))}
    </section>
  );
}

function Pickups({ places }: { places: Place[] }) {
  const id = useId();
  const { items, error, reload } = useList<PickupPoint>(adminApi.pickupPoints);
  const { config } = useTaxiData();
  const [location, setLocation] = useState("");
  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- default once the settings have loaded */
    if (!location && config?.default_origin_id) setLocation(config.default_origin_id);
  }, [location, config]);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [saveError, setSaveError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setSaveError(null);
    try {
      await action();
      reload();
    } catch (e) {
      setSaveError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <form
        className={`${card} grid gap-3 sm:grid-cols-3`}
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await adminApi.addPickupPoint({ location_id: location, name, note: note || null });
            setName("");
            setNote("");
          });
        }}
      >
        <div>
          <label htmlFor={`${id}-l`} className={label}>
            <Tx k="from" />
          </label>
          <PlaceSelect id={`${id}-l`} value={location} onChange={setLocation} places={places} />
        </div>
        <div>
          <label htmlFor={`${id}-n`} className={label}>
            <Tx k="placeName" />
          </label>
          <input id={`${id}-n`} required minLength={3} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor={`${id}-x`} className={label}>
            <Tx k="note" />
          </label>
          <input id={`${id}-x`} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} className={input} />
        </div>
        <button type="submit" disabled={busy || !location} className={`${primary} sm:col-span-3`}>
          <Tx k="add" />
        </button>
      </form>
      <ErrorNote error={saveError ?? error} />
      <Empty items={items} />
      {items?.map((p) => (
        <article key={p.id} className={`${card} flex flex-wrap items-center gap-3`}>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{p.name}</p>
            <p className="text-sm text-muted">
              {places.find((x) => x.id === p.location_id)?.name ?? p.location_id}
              {p.note && ` · ${p.note}`}
            </p>
          </div>
          <button type="button" disabled={busy} onClick={() => run(() => adminApi.removePickupPoint(p.id))} className={danger}>
            <Tx k="remove" />
          </button>
        </article>
      ))}
    </section>
  );
}

// --- complaints and statistics --------------------------------------------------------------------
function Complaints() {
  const [status, setStatus] = useState("open");
  const load = useCallback(() => adminApi.complaints(status), [status]);
  const { items, error, reload } = useList<Complaint>(load);
  return (
    <section className="space-y-3">
      <StatusFilter value={status} onChange={setStatus} options={["open", "in_review", "resolved", "dismissed"]} alias={{ open: "new" }} />
      <ErrorNote error={error} />
      <Empty items={items} />
      {items?.map((c) => <ComplaintCard key={c.id} complaint={c} onChange={reload} />)}
    </section>
  );
}

function ComplaintCard({ complaint: c, onChange }: { complaint: Complaint; onChange: () => void }) {
  const lang = useLang();
  const tx = useTx();
  const [answer, setAnswer] = useState(c.resolution ?? "");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function update(status: "in_review" | "resolved" | "dismissed") {
    setBusy(true);
    setError(null);
    try {
      await adminApi.updateComplaint(c.id, status, answer || null);
      onChange();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`${card} space-y-2`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          <Tx k={`kind.${c.kind}` as TxKey} />
          <span className="text-sm font-normal text-muted">
            {" · "}
            {c.author_phone} · {tashkentDay(c.created_at, lang)} {tashkentTime(c.created_at)}
          </span>
        </p>
        <Status status={c.status === "open" ? "new" : c.status} />
      </div>
      <p className="whitespace-pre-line">{c.text}</p>
      {c.status === "open" || c.status === "in_review" ? (
        <div className="space-y-2">
          <textarea rows={2} maxLength={1000} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={tx("resolution")} className={input} />
          <div className="flex flex-wrap gap-2">
            {c.status === "open" && (
              <button type="button" disabled={busy} onClick={() => update("in_review")} className={secondary}>
                <Tx k="c.in_review" />
              </button>
            )}
            <button type="button" disabled={busy} onClick={() => update("resolved")} className={primary}>
              <Tx k="c.resolved" />
            </button>
            <button type="button" disabled={busy} onClick={() => update("dismissed")} className={danger}>
              <Tx k="c.dismissed" />
            </button>
          </div>
        </div>
      ) : (
        c.resolution && <p className="text-sm text-muted">{c.resolution}</p>
      )}
      <ErrorNote error={error} />
    </article>
  );
}

function Stats() {
  const [stats, setStats] = useState<TaxiStats | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    adminApi.stats().then(setStats).catch(setError);
  }, []);
  if (error) return <ErrorNote error={error} />;
  if (!stats) return <div role="status" className="h-32 animate-pulse rounded-3xl bg-surface" />;
  const tiles: [TxKey, React.ReactNode][] = [
    ["s.drivers", `${stats.drivers.submitted ?? 0} / ${stats.drivers.approved ?? 0}`],
    ["s.trips", stats.trips_published],
    ["s.requests", `${stats.requests} (${stats.requests_with_offers})`],
    ["s.paid", <Som key="paid" amount={stats.paid_total} />],
    ["s.refunds", stats.refund_needed],
    ["s.rating", stats.average_rating ?? "—"],
    ["s.complaints", stats.complaints_open],
  ];
  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map(([k, v]) => (
          <div key={k} className={card}>
            <p className="text-2xl font-bold tabular-nums">{v}</p>
            <p className="text-xs text-muted">
              <Tx k={k} />
            </p>
          </div>
        ))}
      </div>
      <div className={card}>
        <h2 className="mb-2 font-semibold">
          <Tx k="a.bookings" />
        </h2>
        <ul className="grid gap-1 text-sm sm:grid-cols-2">
          {Object.entries(stats.bookings).map(([status, n]) => (
            <li key={status} className="flex items-center justify-between gap-2">
              <Status status={status} />
              <span className="tabular-nums">{n}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
