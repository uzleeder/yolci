"use client";

import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Icon, type IconName } from "../Icons";
import { T } from "../T";
import { AdminShell } from "./AdminShell";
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
  Tx,
  useTaxiData,
  useTx,
} from "./TaxiKit";
import { useMe } from "@/lib/session";
import { staysApi } from "@/lib/stays";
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
  can,
  PLATFORM_WIDE_ROLES,
  type AuditEntry,
  type MyAccess,
  type StaffMember,
  type StaffRole,
} from "@/lib/taxi";
import type { TxKey } from "@/lib/taxi-i18n";

type Section = "dashboard" | "drivers" | "bookings" | "payments" | "fares" | "pickups" | "complaints" | "stats" | "journeys" | "users" | "history" | "analytics" | "staff" | "audit";
const SECTIONS: Section[] = ["dashboard", "drivers", "journeys", "bookings", "users", "history", "audit", "analytics", "payments", "fares", "pickups", "complaints", "stats", "staff"];
const SECTION_ICON: Record<Section, IconName> = {
  dashboard: "grid",
  drivers: "taxi",
  journeys: "route",
  bookings: "ticket",
  users: "users",
  history: "clock",
  audit: "clock",
  analytics: "chart",
  payments: "coin",
  fares: "tag",
  pickups: "pin",
  complaints: "chat",
  stats: "check",
  staff: "users",
};

/**
 * The permission each section needs. The menu hides what this person cannot use, but the server
 * decides: every endpoint behind these screens checks the same permission again.
 */
const SECTION_PERMISSION: Record<Section, string> = {
  dashboard: "analytics.view",
  drivers: "drivers.view",
  journeys: "journeys.view",
  bookings: "bookings.view",
  users: "users.view",
  history: "history.view",
  audit: "history.view",
  analytics: "analytics.view",
  payments: "payments.view",
  fares: "fares.manage",
  pickups: "pickups.manage",
  complaints: "complaints.view",
  stats: "analytics.view",
  staff: "staff.manage",
};

/** Yölçi admin panel (docs/taxi-pilot-spec.md, section 12). */
export function TaxiAdmin() {
  return (
    <SignedIn next="/admin">
      <AdminGate />
    </SignedIn>
  );
}

function AdminGate() {
  const [access, setAccess] = useState<MyAccess | null | "loading">("loading");
  useEffect(() => {
    adminApi
      .myAccess()
      .then(setAccess)
      .catch(() => setAccess(null));
  }, []);
  if (access === "loading") return <Standalone><p className={card}>…</p></Standalone>;
  if (!access || !access.role) return <Standalone><NoAdminAccess /></Standalone>;
  return <AdminPanel access={access} />;
}

/**
 * What somebody with no operations role sees here.
 *
 * A guesthouse owner signs in at the same door as an operator and lands on this page, so it
 * says where their own desk is rather than only turning them away. The check is their own
 * houses: an account that runs none is told nothing about the host side, because it has none.
 */
function NoAdminAccess() {
  const [houses, setHouses] = useState<number | null>(null);
  useEffect(() => {
    staysApi
      .properties()
      .then((p) => setHouses(p.length))
      .catch(() => setHouses(0));
  }, []);
  return (
    <div className={`${card} space-y-3`}>
      <p>
        <Tx k="adminOnly" />
      </p>
      {!!houses && (
        <Link href="/partner" className={`${primary} inline-block`}>
          <Tx k="h.goToDesk" />
        </Link>
      )}
    </div>
  );
}

/**
 * The design's two groups. The first is the work of a day -- what is moving right now and who
 * is moving it. The second is what the platform is set up to be: money, complaints, the record
 * of who changed what, and the rules. A person doing dispatch never needs to scroll past the
 * first group, which is the point of splitting them.
 */
const WORKSPACE: Section[] = ["dashboard", "bookings", "journeys", "drivers", "users", "pickups"];

function AdminPanel({ access }: { access: MyAccess }) {
  const { places } = useTaxiData();
  const allowed = useMemo(() => SECTIONS.filter((x) => can(access, SECTION_PERMISSION[x])), [access]);
  const [section, setSection] = useState<Section>(() => allowed[0] ?? "dashboard");
  const groups = useMemo(() => {
    const row = (s: Section) => ({ key: s, icon: SECTION_ICON[s], label: <Tx k={`a.${s}` as TxKey} /> });
    const work = allowed.filter((s) => WORKSPACE.includes(s)).map(row);
    const manage = allowed.filter((s) => !WORKSPACE.includes(s)).map(row);
    return [
      { title: <T tr={{ en: "Workspace", uz: "Ish maydoni" }} />, items: work },
      { title: <T tr={{ en: "Management", uz: "Boshqaruv" }} />, items: manage },
    ].filter((g) => g.items.length > 0);
  }, [allowed]);
  const region = access.scope?.find((x) => x.startsWith("region:"))?.slice(7);
  return (
    <AdminShell
      groups={groups}
      current={section}
      onPick={(k) => setSection(k as Section)}
      label={<Tx k={`a.${section}` as TxKey} />}
      place={{
        // Whose workspace this is: the region the grant covers, or the pilot district when the
        // grant covers the platform. ROLE_LABEL is the admin's own name for the role, which is
        // what the staff list and the audit trail already call it.
        name: region ?? "Sariosiyo",
        note: region && access.role ? ROLE_LABEL[access.role] : "Surxondaryo, UZ",
      }}
    >
      <WhoAmI access={access} />
      {section === "dashboard" && <Dashboard onOpen={setSection} allowed={allowed} />}
      {section === "staff" && <StaffSection places={places} />}
      {section === "audit" && <AuditSection />}
      {section === "drivers" && <Drivers />}
      {section === "bookings" && <Bookings />}
      {section === "payments" && <Payments />}
      {section === "fares" && <Fares places={places} />}
      {section === "pickups" && <Pickups places={places} />}
      {section === "complaints" && <Complaints />}
      {section === "stats" && <Stats />}
      {(["journeys", "users", "history", "analytics"] as string[]).includes(section) && <Operations key={section} section={section as OperationsSection} />}
    </AdminShell>
  );
}

/** The frame for what is shown before a role is known: signing in, or being told you have none. */
function Standalone({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-md px-4 py-16">{children}</div>;
}

// --- dashboard: real numbers only (GET /admin/analytics, /admin/history) -------------------------------
interface Analytics {
  daily_bookings: { date: string; count: number }[];
  bookings_total: number;
  booking_conversion: number | null;
  active_drivers_30d: number;
  passengers_registered: number | null; // null for staff limited to regions
  gross_booked: number;
  commission_earned: number;
}

function Dashboard({ onOpen, allowed }: { onOpen: (s: Section) => void; allowed: Section[] }) {
  const lang = useLang();
  const [data, setData] = useState<Analytics | null>(null);
  const [recent, setRecent] = useState<Record<string, unknown>[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    adminApi.analytics().then((a) => setData(a as unknown as Analytics)).catch(setError);
    adminApi.history().then((h) => setRecent(h.slice(0, 6))).catch(setError);
  }, []);
  if (error) return <ErrorNote error={error} />;
  if (!data) return <div role="status" className="h-64 animate-pulse rounded-3xl bg-surface" />;
  // The design puts a drawn object on each headline figure rather than a line icon in a tinted
  // circle: four objects, four numbers, and a person can find the one they came for without
  // reading. The car stands for people carried, the wheel for the drivers, the calendar for
  // what is booked and the wallet for what came of it.
  const cards: [TxKey, string, string, Section][] = (
    [
      ["d.users", data.passengers_registered === null ? "—" : String(data.passengers_registered), "/car.webp", "users"],
      ["d.drivers", String(data.active_drivers_30d), "/wheel.webp", "drivers"],
      ["d.bookings", String(data.bookings_total), "/calendar.webp", "bookings"],
      ["d.success", data.booking_conversion === null ? "—" : `${Math.round(data.booking_conversion * 100)}%`, "/wallet.webp", "analytics"],
    ] as [TxKey, string, string, Section][]
  ).filter(([, , , target]) => allowed.includes(target));
  return (
    <section className="space-y-4" aria-label="Dashboard">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([k, value, art, target]) => (
          <button key={k} type="button" onClick={() => onOpen(target)} className={`${card} flex items-center gap-3 text-left hover:ring-1 hover:ring-brand/40`}>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted">
                <Tx k={k} />
              </span>
              <span className="block text-3xl font-extrabold tracking-tight tabular-nums">{value}</span>
            </span>
            <Image src={art} alt="" width={120} height={120} className="h-14 w-14 shrink-0 object-contain" unoptimized />
          </button>
        ))}
      </div>
      <Money gross={data.gross_booked} fee={data.commission_earned} />
      <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
        <div className={card}>
          <h2 className="mb-3 font-semibold">
            <Tx k="d.overview" />
          </h2>
          <LineChart points={data.daily_bookings} lang={lang} />
        </div>
        <div className={card}>
          <h2 className="mb-3 font-semibold">
            <Tx k="d.recent" />
          </h2>
          {recent === null ? (
            <div className="h-24 animate-pulse rounded-2xl bg-surface-2" />
          ) : recent.length === 0 ? (
            <p className="text-sm text-muted">
              <Tx k="d.noData" />
            </p>
          ) : (
            <ul className="space-y-3">
              {recent.map((r, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--pill-news)] text-news">
                    <Icon name="clock" className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold">
                      {String(r.subject_type)}: {r.old_status ? `${String(r.old_status)} → ` : ""}
                      {String(r.new_status)}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {tashkentDay(String(r.at), lang)} {tashkentTime(String(r.at))}
                      {r.actor_phone ? ` · ${String(r.actor_phone)}` : ""}
                      {r.reason ? ` · ${String(r.reason)}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="text-xs text-muted">
        <Tx k="d.realOnly" />
      </p>
    </section>
  );
}

/** Bookings per day as a line with a soft fill (SVG; no chart library). */
/**
 * The money, in the two figures it actually comes in.
 *
 * They are kept apart and labelled apart because they are not the same money and adding them
 * together, or showing only the big one, would say this platform earns something it does not.
 *
 *   What was booked   what passengers owe drivers for seats Yölçi arranged. Most of it never
 *                     touches Yölçi -- the pilot is paid in cash, at the car -- so it is the
 *                     size of what the platform carries, not of what it holds.
 *   Yölçi's fee       the only part that is income. Every corridor's commission is set to
 *                     zero for the pilot, so this reads zero, and the line underneath says
 *                     why rather than leaving somebody to wonder whether it is broken.
 *
 * Nothing here is estimated or annualised. Both come from confirmed and completed bookings in
 * the database (specification, section 19).
 */
function Money({ gross, fee }: { gross: number; fee: number }) {
  return (
    <div className={`${card} grid gap-4 sm:grid-cols-2`}>
      <div>
        <span className="block text-xs text-muted">
          <Tx k="d.booked" />
        </span>
        <span className="block text-2xl font-extrabold tracking-tight">
          <Som amount={gross} />
        </span>
        <span className="mt-1 block text-xs text-muted">
          <Tx k="d.bookedNote" />
        </span>
      </div>
      <div className="sm:border-l sm:border-line sm:pl-4">
        <span className="block text-xs text-muted">
          <Tx k="d.fee" />
        </span>
        <span className="block text-2xl font-extrabold tracking-tight text-brand">
          <Som amount={fee} />
        </span>
        <span className="mt-1 block text-xs text-muted">
          <Tx k={fee === 0 ? "d.feeZero" : "d.feeNote"} />
        </span>
      </div>
    </div>
  );
}

function LineChart({ points, lang }: { points: { date: string; count: number }[]; lang: string }) {
  const w = 640;
  const h = 200;
  const pad = { l: 28, r: 8, t: 10, b: 24 };
  const max = Math.max(1, ...points.map((p) => p.count));
  const x = (i: number) => pad.l + (i * (w - pad.l - pad.r)) / Math.max(1, points.length - 1);
  const y = (v: number) => h - pad.b - (v / max) * (h - pad.t - pad.b);
  const line = points.map((p, i) => `${x(i)},${y(p.count)}`).join(" ");
  const area = `${pad.l},${h - pad.b} ${line} ${x(points.length - 1)},${h - pad.b}`;
  const label = (d: string) => (lang === "en" ? d.slice(5).replace("-", "/") : `${d.slice(8)}.${d.slice(5, 7)}`);
  const total = points.reduce((n, p) => n + p.count, 0);
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label={`${total}`}>
        <defs>
          <linearGradient id="yolci-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#EC4B00" stopOpacity="0.30" />
            <stop offset="100%" stopColor="#EC4B00" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[...new Set([0, Math.round(max / 2), max])].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity="0.1" />
            <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="currentColor" fillOpacity="0.55">
              {v}
            </text>
          </g>
        ))}
        <polygon points={area} fill="url(#yolci-area)" />
        <polyline points={line} fill="none" stroke="#EC4B00" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle key={p.date} cx={x(i)} cy={y(p.count)} r="3.5" fill="var(--color-surface)" stroke="#EC4B00" strokeWidth="2">
            <title>{`${p.date}: ${p.count}`}</title>
          </circle>
        ))}
        {points.map((p, i) =>
          i % 2 === 0 || i === points.length - 1 ? (
            <text key={`l${p.date}`} x={x(i)} y={h - 6} textAnchor="middle" fontSize="11" fill="currentColor" fillOpacity="0.55">
              {label(p.date)}
            </text>
          ) : null,
        )}
      </svg>
    </figure>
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
  const withActions = section === "journeys" || section === "users";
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
          <thead><tr>
            {columns.map((column) => <th key={column} scope="col" className="whitespace-nowrap p-2 font-semibold">{column.replaceAll("_", " ")}</th>)}
            {withActions && <th scope="col" className="p-2 font-semibold"><Tx k="actions" /></th>}
          </tr></thead>
          <tbody>{items.map((row, index) => <tr key={String(row.id ?? index)} className="border-t border-ink/10 align-top">
            {columns.map((column) => <td key={column} className="max-w-xs break-words p-2">{row[column] == null ? "—" : typeof row[column] === "boolean" ? (row[column] ? "✓" : "—") : String(row[column])}</td>)}
            {withActions && <td className="p-2"><RowAction section={section} row={row} onDone={reload} /></td>}
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  );
}

/** Suspend a journey, or block / unblock an account. A reason is required to stop something. */
function RowAction({ section, row, onDone }: { section: OperationsSection; row: Record<string, unknown>; onDone: () => void }) {
  const tx = useTx();
  const [me] = useMe();
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const id = String(row.id);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setOpen(false);
      setReason("");
      onDone();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (section === "users") {
    if (me.status === "ready" && me.me.user.id === id) return null; // never block yourself
    if (row.is_active === false) {
      return (
        <button type="button" disabled={busy} onClick={() => run(() => adminApi.unblockUser(id))} className={secondary}>
          <Tx k="unblock" />
        </button>
      );
    }
  } else if (!["published", "full", "boarding"].includes(String(row.status))) {
    return null;
  }
  const stopLabel = section === "users" ? "block" : "suspendJourney";
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={danger}>
        <Tx k={stopLabel} />
      </button>
    );
  }
  return (
    <form
      className="flex min-w-[16rem] flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => (section === "users" ? adminApi.blockUser(id, reason.trim()) : adminApi.suspendJourney(id, reason.trim())));
      }}
    >
      <input aria-label={tx("reason")} placeholder={tx("reason")} required minLength={3} maxLength={280} value={reason} onChange={(e) => setReason(e.target.value)} className={`${input} min-w-0 flex-1 py-1.5`} />
      <button type="submit" disabled={busy || reason.trim().length < 3} className={danger}>
        <Tx k={stopLabel} />
      </button>
      <button type="button" onClick={() => setOpen(false)} className={secondary}>
        <Tx k="cancel" />
      </button>
      <ErrorNote error={error} />
    </form>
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

  async function review(decision: "approve" | "reject" | "suspend", car = false) {
    if (decision !== "approve" && !reason.trim()) {
      setNote(tx("reasonNeeded"));
      return;
    }
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      if (car && d.vehicle?.id && decision !== "suspend") await adminApi.reviewVehicle(d.vehicle.id, decision, reason.trim() || null);
      else await adminApi.review(d.id, decision, reason.trim() || null);
      onChange();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  // A changed car of an approved driver needs its own check (approving a driver also approves the car).
  const carWaiting = d.status === "approved" && d.vehicle?.status === "submitted" && !!d.vehicle.id;

  return (
    <article className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-lg font-bold">{d.full_name}</p>
          <p className="text-sm text-muted">
            {d.phone && (
              <a href={`tel:${d.phone}`} className="text-news underline">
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
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            {d.vehicle.make_model}, {d.vehicle.color}
            {d.vehicle.year ? `, ${d.vehicle.year}` : ""} · <strong>{d.vehicle.plate}</strong> · {d.vehicle.seats} <Tx k="seats" />
            {d.vehicle.category ? ` · ${d.vehicle.category}` : ""}
          </span>
          {d.vehicle.status && <Status status={d.vehicle.status} />}
          {d.vehicle.status_reason && <span className="text-xs text-muted">{d.vehicle.status_reason}</span>}
        </div>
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
        {carWaiting && (
          <>
            <button type="button" disabled={busy} onClick={() => review("approve", true)} className={primary}>
              <Tx k="approveCar" />
            </button>
            <button type="button" disabled={busy} onClick={() => review("reject", true)} className={danger}>
              <Tx k="rejectCar" />
            </button>
          </>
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
  const empty: FareRule = { origin: "region:Surxondaryo viloyati", destination: "", seat_min: 0, seat_max: 0, car_min: 0, car_max: 0, commission_percent: 0, enabled: true };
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
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={rule.enabled} onChange={(e) => setRule({ ...rule, enabled: e.target.checked })} className="h-4 w-4 accent-brand" />
          <Tx k="routeEnabled" />
        </label>
        <button type="submit" disabled={busy || !rule.destination} className={`${primary} self-end`}>
          <Tx k="save" />
        </button>
      </form>
      <ErrorNote error={saveError ?? error} />
      <Empty items={items} />
      {items?.map((r) => (
        <article key={r.id} className={`${card} flex flex-wrap items-center gap-3 ${r.enabled ? "" : "opacity-70"}`}>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {corridorName(r.origin, places)} → {corridorName(r.destination, places)}{" "}
              <span className={`ml-1 rounded-full px-2 py-0.5 text-xs ${r.enabled ? "bg-success/15 text-success" : "bg-surface-2 text-muted"}`}>
                <Tx k={r.enabled ? "routeOn" : "routeOff"} />
              </span>
            </p>
            <p className="text-sm text-muted">
              <Tx k="perSeat" />: <Som amount={r.seat_min} /> – <Som amount={r.seat_max} /> · <Tx k="wholeCar" />: <Som amount={r.car_min} /> –{" "}
              <Som amount={r.car_max} /> · {r.commission_percent}%
            </p>
          </div>
          <button type="button" disabled={busy} onClick={() => run(() => adminApi.saveFareRule({ ...r, enabled: !r.enabled }))} className={secondary}>
            <Tx k={r.enabled ? "turnOff" : "turnOn"} />
          </button>
          <button type="button" onClick={() => setRule(r)} className={secondary} aria-label="Edit">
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
      {c.assigned_phone && (
        <p className="text-xs text-muted">
          <Tx k="assignedTo" vars={{ phone: c.assigned_phone }} />
        </p>
      )}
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

// --- staff roles and the audit trail (backend: app/taxi/access.py) -------------------------------
const ROLE_LABEL: Record<StaffRole, string> = {
  super_admin: "Super administrator",
  platform_admin: "Platform administrator",
  regional_admin: "Regional administrator",
  district_operator: "District operator",
  verification_officer: "Driver verification officer",
  support_agent: "Customer support agent",
};

/** A reminder, on every screen, of the role and area the server is applying to these records. */
function WhoAmI({ access }: { access: MyAccess }) {
  if (!access.role) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      <Tx k="a.yourRole" />
      <span className="font-semibold text-ink">{ROLE_LABEL[access.role]}</span>
      <span aria-hidden>·</span>
      {access.everywhere ? (
        <Tx k="a.everywhere" />
      ) : (
        <span className="font-semibold text-ink">{access.scope.map(scopeLabel).join(", ")}</span>
      )}
    </p>
  );
}

/** "region:Surxondaryo viloyati" and "place:district-surxondaryo-denov" read as plain names. */
function scopeLabel(entry: string): string {
  if (entry.startsWith("region:")) return entry.slice(7);
  if (entry.startsWith("place:")) return entry.slice(6).replace(/^district-[^-]+-/, "").replace(/-/g, " ");
  return entry;
}

function StaffSection({ places }: { places: Place[] }) {
  const tx = useTx();
  const formId = useId();
  const [members, setMembers] = useState<StaffMember[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<StaffRole>("district_operator");
  const [scope, setScope] = useState<string[]>([]);
  const [note, setNote] = useState("");

  const regions = useMemo(() => [...new Set(places.map((p) => p.region))].sort(), [places]);
  const platformWide = PLATFORM_WIDE_ROLES.includes(role);

  const load = useCallback(() => {
    adminApi.staff().then(setMembers).catch(setError);
  }, []);
  useEffect(load, [load]);

  async function give(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminApi.grantRole({ phone: phone.trim(), role, scope: platformWide ? [] : scope, note: note.trim() || null });
      setPhone("");
      setNote("");
      setScope([]);
      load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function take(id: string) {
    setError(null);
    try {
      await adminApi.revokeRole(id);
      load();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <section className="space-y-4" aria-label={tx("a.staff")}>
      <form className={`${card} space-y-3`} onSubmit={give}>
        <h2 className="font-semibold">
          <Tx k="a.grantRole" />
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor={`${formId}-phone`}>
              <Tx k="a.rolePhone" />
            </label>
            <input
              id={`${formId}-phone`}
              className={input}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+998901234567"
              inputMode="tel"
              required
            />
          </div>
          <div>
            <label className={label} htmlFor={`${formId}-role`}>
              <Tx k="a.role" />
            </label>
            <select
              id={`${formId}-role`}
              className={input}
              value={role}
              onChange={(e) => {
                setRole(e.target.value as StaffRole);
                setScope([]);
              }}
            >
              {(Object.keys(ROLE_LABEL) as StaffRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className={label}>
            <Tx k="a.scope" />
          </legend>
          {platformWide ? (
            <p className="text-sm text-muted">
              <Tx k="a.rolePlatformWide" />
            </p>
          ) : (
            <>
              <p className="text-sm text-muted">
                <Tx k="a.roleNeedsArea" />
              </p>
              <div className="flex flex-wrap gap-2">
                {scope.map((entry) => (
                  <button
                    key={entry}
                    type="button"
                    onClick={() => setScope(scope.filter((x) => x !== entry))}
                    className="rounded-full bg-[var(--pill-news)] px-3 py-1 text-sm font-semibold text-news"
                  >
                    {scopeLabel(entry)} ✕
                  </button>
                ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  className={input}
                  value=""
                  aria-label={tx("a.addRegion")}
                  onChange={(e) => e.target.value && setScope([...new Set([...scope, `region:${e.target.value}`])])}
                >
                  <option value="">{tx("a.addRegion")}</option>
                  {regions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  className={input}
                  value=""
                  aria-label={tx("a.addDistrict")}
                  onChange={(e) => e.target.value && setScope([...new Set([...scope, `place:${e.target.value}`])])}
                >
                  <option value="">{tx("a.addDistrict")}</option>
                  {places.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </fieldset>

        <div>
          <label className={label} htmlFor={`${formId}-note`}>
            <Tx k="a.roleNote" />
          </label>
          <input id={`${formId}-note`} className={input} value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} />
        </div>
        <ErrorNote error={error} />
        <button type="submit" className={primary} disabled={busy || (!platformWide && scope.length === 0)}>
          <Tx k="a.grantRole" />
        </button>
      </form>

      {members === null ? (
        <div role="status" className="h-32 animate-pulse rounded-3xl bg-surface" />
      ) : members.length === 0 ? (
        <p className={card}>
          <Tx k="a.noStaff" />
        </p>
      ) : (
        <ul className="space-y-3">
          {members.map((member) => (
            <li key={member.id} className={`${card} space-y-2`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">{member.phone ?? member.display_name ?? member.user_id}</span>
                <span className="text-sm text-muted">{ROLE_LABEL[member.role]}</span>
              </div>
              <p className="text-sm">
                <Tx k="a.scope" />:{" "}
                {member.scope.length === 0 ? <Tx k="a.everywhere" /> : member.scope.map(scopeLabel).join(", ")}
              </p>
              <p className="text-xs text-muted">
                <Tx k="a.rolePermissions" />: {member.permissions.join(", ")}
              </p>
              {member.note && <p className="text-xs text-muted">{member.note}</p>}
              <button type="button" className={danger} onClick={() => take(member.id)}>
                <Tx k="a.revokeRole" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AuditSection() {
  const tx = useTx();
  const lang = useLang();
  const [rows, setRows] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    adminApi.audit().then(setRows).catch(setError);
  }, []);
  if (error) return <ErrorNote error={error} />;
  if (rows === null) return <div role="status" className="h-48 animate-pulse rounded-3xl bg-surface" />;
  if (rows.length === 0)
    return (
      <p className={card}>
        <Tx k="a.noAudit" />
      </p>
    );
  return (
    <section className="space-y-3" aria-label={tx("a.audit")}>
      {rows.map((row) => (
        <article key={row.id} className={`${card} space-y-1`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-semibold">{row.action}</span>
            <time className="text-xs text-muted" dateTime={row.at}>
              {tashkentDay(row.at, lang)} {tashkentTime(row.at)}
            </time>
          </div>
          <p className="text-sm">
            <Tx k="a.auditWho" />: {row.actor_phone ?? "—"}
            {row.actor_role ? ` (${row.actor_role})` : ""}
          </p>
          <p className="text-sm text-muted">
            <Tx k="a.auditWhat" />: {row.entity_type} {row.entity_id ?? ""}
          </p>
          {(row.old_value || row.new_value) && (
            <p className="break-words text-xs text-muted">
              <Tx k="a.auditChange" />: {JSON.stringify(row.old_value)} → {JSON.stringify(row.new_value)}
            </p>
          )}
          {row.reason && <p className="text-xs text-muted">{row.reason}</p>}
        </article>
      ))}
    </section>
  );
}
