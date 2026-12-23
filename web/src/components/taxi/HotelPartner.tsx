"use client";

/**
 * The hotel partner's desk: what guests have asked of the houses this account runs, and what
 * the house has to answer.
 *
 * It wears the same frame as the operations panel and reads from /api/v1/stays/host/*, which
 * serves only the host of the room. Five sections, and they are the five the data can stand
 * behind: the design's housekeeping board, reviews and earnings are not here, because the
 * product has no room-cleaning state, no reviews, and handles none of the money -- see the
 * note in docs/yolci.md. A section drawn over nothing is worse than a section missing.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AdminShell } from "./AdminShell";
import { ErrorNote, SignedIn, Som, Status, Tx, card, danger, primary, useTx } from "./TaxiKit";
import { type IconName } from "../Icons";
import { T } from "../T";
import { type TxKey } from "@/lib/taxi-i18n";
import { staysApi, type HostProperty, type HostStay, type HostSummary } from "@/lib/stays";
import Image from "next/image";

type Section = "overview" | "requests" | "rooms" | "guests" | "property";

const NAV: { key: Section; icon: IconName; label: TxKey }[] = [
  { key: "overview", icon: "grid", label: "h.overview" },
  { key: "requests", icon: "ticket", label: "h.requests" },
  { key: "rooms", icon: "tag", label: "h.rooms" },
  { key: "guests", icon: "users", label: "h.guests" },
  { key: "property", icon: "pin", label: "h.property" },
];

/** The window the first screen measures, and the one it compares against. */
const DAYS = 14;

/**
 * "25.12". Day then month in all three languages, which is the order this product already
 * settled on; Intl is not asked, because uz-UZ has no month names in every browser and falls
 * back to printing "M12".
 */
function dayMonth(iso: string): string {
  const [, mm, dd] = iso.split("-");
  return `${dd}.${mm}`;
}

export function HotelPartner() {
  return (
    <SignedIn next="/partner">
      <Desk />
    </SignedIn>
  );
}

function Desk() {
  const [section, setSection] = useState<Section>("overview");
  const [summary, setSummary] = useState<HostSummary | null>(null);
  const [properties, setProperties] = useState<HostProperty[] | null>(null);
  const [stays, setStays] = useState<HostStay[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const reload = useCallback(() => {
    Promise.all([staysApi.summary(DAYS), staysApi.properties(), staysApi.requests()])
      .then(([s, p, r]) => {
        setSummary(s);
        setProperties(p);
        setStays(r);
        setError(null);
      })
      .catch(setError);
  }, []);
  useEffect(reload, [reload]);

  const house = properties?.[0] ?? null;
  const groups = [
    {
      title: <Tx k="h.title" />,
      items: NAV.map((n) => ({ key: n.key, icon: n.icon, label: <Tx k={n.label} /> })),
    },
  ];

  // Houses with nothing in their name have no desk to show, and saying so plainly beats five
  // empty sections that look broken.
  const nothing = properties !== null && properties.length === 0;

  return (
    <AdminShell
      groups={groups}
      current={section}
      onPick={(k) => setSection(k as Section)}
      label={<Tx k={`h.${section}` as TxKey} />}
      badge={{ requests: summary?.awaiting ?? 0 }}
      place={{
        name: house?.name ?? "Yölçi",
        note: house ? (house.area ?? house.region) : <Tx k="h.title" />,
      }}
    >
      {error ? <ErrorNote error={error} /> : null}
      {nothing ? (
        <p className={`${card} text-muted`}>
          <Tx k="h.noDesk" />
        </p>
      ) : (
        <>
          {section === "overview" && <Overview summary={summary} stays={stays} onOpen={setSection} />}
          {section === "requests" && <Requests stays={stays} onDone={reload} />}
          {section === "rooms" && <Rooms properties={properties} />}
          {section === "guests" && <Guests stays={stays} />}
          {section === "property" && <PropertyCard properties={properties} />}
        </>
      )}
    </AdminShell>
  );
}

/* -------------------------------------------------------------------------- overview */

function Overview({
  summary,
  stays,
  onOpen,
}: {
  summary: HostSummary | null;
  stays: HostStay[] | null;
  onOpen: (s: Section) => void;
}) {
  if (!summary) return <Skeleton />;
  // `wide` marks the figure that is a sum rather than a count: seven digits do not fit beside
  // a drawn object at the size a two-digit count wants.
  const cards: [TxKey, ReactNode, string, Section, ReactNode, boolean][] = [
    ["h.received", summary.requests, "/calendar.webp", "requests", <Change key="r" now={summary.requests} before={summary.requests_before} />, false],
    ["h.awaiting", summary.awaiting, "/wheel.webp", "requests", null, false],
    ["h.arrivals", summary.arrivals_today, "/car.webp", "requests", null, false],
    ["h.value", <Som key="v" amount={summary.confirmed_value} />, "/wallet.webp", "guests", <Change key="v2" now={summary.confirmed_value} before={summary.confirmed_value_before} />, true],
  ];
  return (
    <section className="space-y-4" aria-label="Overview">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([k, value, art, target, change, wide]) => (
          <button key={k} type="button" onClick={() => onOpen(target)} className={`${card} flex items-center gap-3 text-left hover:ring-1 hover:ring-brand/40`}>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted">
                <Tx k={k} />
              </span>
              <span className={`block font-extrabold tracking-tight tabular-nums ${wide ? "text-xl" : "text-3xl"}`}>{value}</span>
              {change}
            </span>
            <Image src={art} alt="" width={120} height={120} className={`shrink-0 object-contain ${wide ? "h-11 w-11" : "h-14 w-14"}`} unoptimized />
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">
        <Tx k="h.valueNote" />
      </p>
      <div className="grid gap-4 xl:grid-cols-[1fr_20rem]">
        <div className={card}>
          <h2 className="mb-3 font-semibold">
            <Tx k="h.activity" vars={{ n: DAYS }} />
          </h2>
          <Activity days={summary.daily} />
        </div>
        <div className={`${card} space-y-3`}>
          <h2 className="font-semibold">
            <Tx k="h.tonight" />
          </h2>
          <Tonight let={summary.rooms_let_tonight} all={summary.rooms_tonight} />
        </div>
      </div>
      <div className={`${card} space-y-3`}>
        <h2 className="font-semibold">
          <Tx k="h.recent" />
        </h2>
        <StayTable stays={stays?.slice(0, 6) ?? null} />
      </div>
      <p className="text-xs text-muted">
        <Tx k="h.counted" />
      </p>
    </section>
  );
}

/** Up or down against the window before, or nothing at all when there is nothing to compare. */
function Change({ now, before }: { now: number; before: number }) {
  if (before === 0) return null;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return null;
  return (
    <span className={`text-xs font-semibold ${pct > 0 ? "text-success" : "text-danger"}`}>
      {pct > 0 ? "+" : ""}
      {pct}% <span className="font-normal text-muted"><Tx k="h.vsBefore" vars={{ n: DAYS }} /></span>
    </span>
  );
}

function Activity({ days }: { days: { day: string; count: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const w = 560;
  const h = 150;
  const x = (i: number) => (days.length < 2 ? w / 2 : (i * w) / (days.length - 1));
  const y = (n: number) => h - (n / max) * (h - 24) - 12;
  const line = days.map((d, i) => `${x(i)},${y(d.count)}`).join(" ");
  const area = `0,${h} ${line} ${w},${h}`;
  const label = dayMonth;
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label={String(days.reduce((a, d) => a + d.count, 0))}>
        <defs>
          <linearGradient id="yolci-host-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#EC4B00" stopOpacity="0.30" />
            <stop offset="100%" stopColor="#EC4B00" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[...new Set([0, Math.round(max / 2), max])].map((v) => (
          <g key={v}>
            <line x1="0" x2={w} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity="0.12" />
            <text x="0" y={y(v) - 4} className="fill-muted text-[10px]">
              {v}
            </text>
          </g>
        ))}
        <polygon points={area} fill="url(#yolci-host-area)" />
        <polyline points={line} fill="none" stroke="#EC4B00" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {days.map((d, i) => (
          <circle key={d.day} cx={x(i)} cy={y(d.count)} r="3.5" fill="var(--color-surface)" stroke="#EC4B00" strokeWidth="2">
            <title>{`${label(d.day)}: ${d.count}`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="mt-1 flex justify-between text-[10px] text-muted">
        <span>{days.length ? label(days[0].day) : ""}</span>
        <span>{days.length ? label(days[days.length - 1].day) : ""}</span>
      </figcaption>
    </figure>
  );
}

function Tonight({ let: taken, all }: { let: number; all: number }) {
  const pct = all === 0 ? 0 : Math.round((taken / all) * 100);
  return (
    <div className="space-y-2">
      <p className="text-4xl font-extrabold tabular-nums">{pct}%</p>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-linear-[155deg,#ff9b4b,#ff702a]" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-sm text-muted">
        <Tx k="h.ofRooms" vars={{ let: taken, all }} />
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- requests */

function Requests({ stays, onDone }: { stays: HostStay[] | null; onDone: () => void }) {
  return (
    <section className={`${card} space-y-3`} aria-label="Requests">
      <StayTable stays={stays} onDone={onDone} />
    </section>
  );
}

function StayTable({ stays, onDone }: { stays: HostStay[] | null; onDone?: () => void }) {
  if (stays === null) return <Skeleton />;
  if (stays.length === 0)
    return (
      <p className="text-muted">
        <Tx k="nothingYet" />
      </p>
    );
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Requests">
      <table className="w-full min-w-[46rem] text-left text-sm">
        <thead className="text-xs uppercase text-muted">
          <tr>
            <th scope="col" className="p-2 font-semibold"><Tx k="h.guest" /></th>
            <th scope="col" className="p-2 font-semibold"><Tx k="h.room" /></th>
            <th scope="col" className="p-2 font-semibold"><Tx k="h.stay" /></th>
            <th scope="col" className="p-2 text-right font-semibold"><Tx k="total" /></th>
            <th scope="col" className="p-2 font-semibold"><T tr={{ en: "Status", uz: "Holati", ru: "Статус" }} /></th>
            {onDone && <th scope="col" className="p-2 font-semibold"><Tx k="actions" /></th>}
          </tr>
        </thead>
        <tbody>
          {stays.map((s) => (
            <tr key={s.id} className="border-t border-ink/10 align-top">
              <td className="p-2">
                <span className="block font-semibold">{s.guest_name ?? "—"}</span>
                {/* The host needs the number to receive the guest; nobody else is served it. */}
                <a href={`tel:${s.guest_phone}`} className="text-xs text-muted hover:text-brand">
                  {s.guest_phone}
                </a>
              </td>
              <td className="p-2">
                <span className="block">{s.room_name}</span>
                <span className="text-xs text-muted">{s.property_name}</span>
              </td>
              <td className="whitespace-nowrap p-2">
                <span className="block">
                  {dayMonth(s.from_date)} – {dayMonth(s.to_date)}
                </span>
                <span className="text-xs text-muted">
                  <Tx k={s.nights === 1 ? "h.night" : "h.nights"} vars={{ n: s.nights }} /> · {s.guests}{" "}
                  <T tr={{ en: "guests", uz: "mehmon", ru: "гостей" }} />
                </span>
              </td>
              <td className="whitespace-nowrap p-2 text-right font-semibold">
                <Som amount={s.total} />
              </td>
              <td className="p-2">
                <Status status={s.status} />
              </td>
              {onDone && (
                <td className="p-2">
                  <Answer stay={s} onDone={onDone} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Confirm or decline. Only a request still waiting has either, because the rest are answered. */
function Answer({ stay, onDone }: { stay: HostStay; onDone: () => void }) {
  const [busy, setBusy] = useState<"confirm" | "decline" | null>(null);
  const [error, setError] = useState<unknown>(null);
  if (stay.status !== "requested") return <span className="text-xs text-muted">—</span>;

  async function answer(how: "confirm" | "decline") {
    setBusy(how);
    setError(null);
    try {
      await (how === "confirm" ? staysApi.confirm(stay.id) : staysApi.decline(stay.id));
      onDone();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <button type="button" disabled={!!busy} className={`${primary} px-3 py-1.5 text-xs`} onClick={() => answer("confirm")}>
          <Tx k="h.confirm" />
        </button>
        <button type="button" disabled={!!busy} className={`${danger} px-3 py-1.5 text-xs`} onClick={() => answer("decline")}>
          <Tx k="h.decline" />
        </button>
      </div>
      <ErrorNote error={error} />
    </div>
  );
}

/* -------------------------------------------------------------------------- rooms */

function Rooms({ properties }: { properties: HostProperty[] | null }) {
  if (properties === null) return <Skeleton />;
  return (
    <div className="space-y-4">
      {properties.map((p) => (
        <section key={p.id} className={`${card} space-y-3`} aria-label={p.name}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">{p.name}</h2>
            {!p.is_active && (
              <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">
                <Tx k="h.off" />
              </span>
            )}
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {p.rooms.map((r) => (
              <li key={r.id} className="rounded-2xl bg-[var(--field)] p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">{r.name}</span>
                  <span className="whitespace-nowrap text-sm">
                    <Som amount={r.price} />{" "}
                    <span className="text-xs text-muted">
                      <Tx k="h.perNight" />
                    </span>
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  <Tx k="h.ofThese" vars={{ n: r.count }} /> · <Tx k="h.capacity" vars={{ n: r.capacity }} /> ·{" "}
                  <Tx k="h.freeTonight" vars={{ n: r.free_tonight }} />
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- guests */

function Guests({ stays }: { stays: HostStay[] | null }) {
  const rows = useMemo(() => {
    if (!stays) return null;
    // One line per guest, built from their requests: how many they made, what the house owes
    // itself for the ones it confirmed, and when they last asked.
    const by = new Map<string, { name: string | null; phone: string; stays: number; owed: number; latest: string }>();
    for (const s of stays) {
      const row = by.get(s.guest_phone) ?? { name: s.guest_name, phone: s.guest_phone, stays: 0, owed: 0, latest: s.asked_at };
      row.stays += 1;
      if (s.status === "confirmed" || s.status === "completed") row.owed += s.total;
      if (s.asked_at > row.latest) row.latest = s.asked_at;
      row.name = row.name ?? s.guest_name;
      by.set(s.guest_phone, row);
    }
    return [...by.values()].sort((a, b) => b.stays - a.stays);
  }, [stays]);
  if (rows === null) return <Skeleton />;
  if (rows.length === 0)
    return (
      <p className={`${card} text-muted`}>
        <Tx k="nothingYet" />
      </p>
    );
  return (
    <section className={`${card} space-y-3`} aria-label="Guests">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Guests">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-xs uppercase text-muted">
            <tr>
              <th scope="col" className="p-2 font-semibold"><Tx k="h.guest" /></th>
              <th scope="col" className="p-2 text-right font-semibold"><Tx k="h.stays" /></th>
              <th scope="col" className="p-2 text-right font-semibold"><Tx k="h.owes" /></th>
              <th scope="col" className="p-2 font-semibold"><Tx k="h.latest" /></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.phone} className="border-t border-ink/10">
                <td className="p-2">
                  <span className="block font-semibold">{r.name ?? "—"}</span>
                  <a href={`tel:${r.phone}`} className="text-xs text-muted hover:text-brand">
                    {r.phone}
                  </a>
                </td>
                <td className="p-2 text-right tabular-nums">{r.stays}</td>
                <td className="whitespace-nowrap p-2 text-right font-semibold">
                  <Som amount={r.owed} />
                </td>
                <td className="whitespace-nowrap p-2 text-muted">{dayMonth(r.latest.slice(0, 10))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- property */

function PropertyCard({ properties }: { properties: HostProperty[] | null }) {
  const tx = useTx();
  if (properties === null) return <Skeleton />;
  return (
    <div className="space-y-4">
      {properties.map((p) => (
        <section key={p.id} className={`${card} space-y-3`} aria-label={p.name}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{p.name}</h2>
            {!p.is_active && (
              <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">
                <Tx k="h.off" />
              </span>
            )}
            {p.note && <span className="rounded-full bg-[var(--pill-wait)] px-2.5 py-0.5 text-xs text-[var(--pill-wait-ink)]">{p.note}</span>}
          </div>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <Row label={tx("h.checkIn")} value={p.check_in_from} />
            <Row label={tx("h.checkOut")} value={p.check_out_by} />
            <Row
              label={tx("h.freeCancel")}
              value={p.free_cancel_days === null ? null : tx("h.freeCancelDays", { n: p.free_cancel_days })}
            />
            <Row label={tx("phone")} value={p.phone} />
            <Row label={tx("h.region")} value={p.area ? `${p.area}, ${p.region}` : p.region} />
          </dl>
        </section>
      ))}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-ink/10 py-1.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`text-sm ${value ? "font-semibold" : "text-muted"}`}>
        {value ?? <Tx k="h.notSet" />}
      </dd>
    </div>
  );
}

function Skeleton() {
  return <div role="status" className="h-40 animate-pulse rounded-3xl bg-surface" />;
}
