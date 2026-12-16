"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "../Icons";
import { useLang } from "../LanguageSelect";
import { T } from "../T";
import { ApiError } from "@/lib/api";
import { fill, inLang } from "@/lib/i18n";
import { useMe } from "@/lib/session";
import { som, tashkentDate, taxiApi, type Place, type TaxiConfig } from "@/lib/taxi";
import { TX, type TxKey } from "@/lib/taxi-i18n";

export const input =
  "w-full rounded-xl border border-line bg-card px-3 py-2.5 text-ink placeholder:text-muted/60 focus:border-blue";
export const label = "mb-1 block text-sm text-muted";
export const primary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-hover disabled:opacity-50";
export const secondary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm font-medium text-ink ring-1 ring-line hover:ring-blue/60 disabled:opacity-50";
export const danger =
  "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-danger ring-1 ring-danger/40 hover:bg-danger/10 disabled:opacity-50";
export const card = "rounded-3xl bg-surface p-4 shadow-soft sm:p-5";

/** Text in the current language, for attributes and <option>s (visible text uses <Tx>). */
export function useTx() {
  const lang = useLang();
  return (k: TxKey, vars?: Record<string, string | number>) => fill(inLang(TX[k], lang), vars);
}

export function Tx({ k, vars }: { k: TxKey; vars?: Record<string, string | number> }) {
  return <T tr={TX[k]} vars={vars} />;
}

export function Som({ amount }: { amount: number }) {
  return (
    <span className="whitespace-nowrap tabular-nums">
      {som(amount)} <T tr={{ en: "soʻm", uz: "soʻm", ru: "сум" }} />
    </span>
  );
}

const TONE: Record<string, string> = {
  confirmed: "bg-success/15 text-success",
  completed: "bg-success/15 text-success",
  approved: "bg-success/15 text-success",
  accepted: "bg-success/15 text-success",
  published: "bg-blue/15 text-blue",
  in_progress: "bg-blue/15 text-blue",
  pending: "bg-gold/20 text-ink",
  awaiting_payment: "bg-gold/20 text-ink",
  submitted: "bg-gold/20 text-ink",
  open: "bg-gold/20 text-ink",
};

export function Status({ status }: { status: string }) {
  const key = `status.${status}` as TxKey;
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[status] ?? "bg-surface-2 text-muted"}`}>
      {key in TX ? <Tx k={key} /> : status}
    </span>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof ApiError ? error.message : null;
  const fields = error instanceof ApiError ? error.details.filter((d) => d.field).map((d) => d.message) : [];
  return (
    <p role="alert" className="rounded-xl border border-danger/40 px-3 py-2 text-sm text-danger">
      {message ?? <Tx k="error" />}
      {fields.length > 0 && <span className="block text-xs opacity-80">{fields.join(" · ")}</span>}
    </p>
  );
}

/**
 * The client's clock, read after mount (reading it while rendering would freeze the prerendered
 * value). `day(n)` is the Tashkent date n days from now; empty until mounted.
 */
export function useClock() {
  const [now, setNow] = useState<number | undefined>(undefined);
  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- client clock, read once */
    setNow(Date.now());
  }, []);
  return {
    now,
    day: (days = 0) => (now === undefined ? "" : tashkentDate(days, new Date(now))),
  };
}

export function useTaxiData() {
  const [config, setConfig] = useState<TaxiConfig | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => {
    taxiApi.config().then(setConfig).catch(() => setConfig(null));
    taxiApi.places().then(setPlaces).catch(() => setPlaces([]));
  }, []);
  return { config, places };
}

export function PlaceSelect({
  id,
  value,
  onChange,
  places,
  required = true,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  places: Place[];
  required?: boolean;
}) {
  const tx = useTx();
  const home = places.filter((p) => p.home);
  const other = places.filter((p) => !p.home);
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} required={required} className={input}>
      <option value="">{tx("choose")}</option>
      <optgroup label={tx("homeGroup")}>
        {home.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </optgroup>
      <optgroup label={tx("otherGroup")}>
        {other.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} · {p.region}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

/** Children only for a signed-in account; otherwise a link to the Telegram sign-in. */
export function SignedIn({ next, children }: { next: string; children: React.ReactNode }) {
  const [me] = useMe();
  if (me.status === "loading") return <div role="status" className="h-40 animate-pulse rounded-3xl bg-surface" />;
  if (me.status !== "ready") {
    return (
      <div className={`${card} text-center`}>
        <h2 className="text-lg font-semibold">
          <Tx k="signInNeeded" />
        </h2>
        <Link href={`/taxi/login?next=${encodeURIComponent(next)}`} className={`${primary} mt-4`}>
          <Icon name="send" className="h-4 w-4" /> <Tx k="signInTitle" />
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}

export function TaxiTabs({ active }: { active: "home" | "my" | "driver" | "admin" }) {
  const [me] = useMe();
  const items = [
    { id: "home", href: "/taxi", k: "nav" as TxKey },
    { id: "my", href: "/taxi/my", k: "myTrips" as TxKey },
    { id: "driver", href: "/taxi/driver", k: "becomeDriver" as TxKey },
    ...(me.status === "ready" && me.me.user.is_admin ? [{ id: "admin", href: "/taxi/admin", k: "admin" as TxKey }] : []),
  ];
  return (
    <nav aria-label="Taxi" className="flex gap-1 overflow-x-auto rounded-full bg-surface p-1 shadow-soft [scrollbar-width:none]">
      {items.map((i) => (
        <Link
          key={i.id}
          href={i.href}
          aria-current={active === i.id ? "page" : undefined}
          className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${
            active === i.id ? "bg-blue text-white" : "text-ink/80 hover:bg-surface-2"
          }`}
        >
          <Tx k={i.k} />
        </Link>
      ))}
    </nav>
  );
}

export function Stars({ rating, count }: { rating: number | null; count: number }) {
  if (rating === null) {
    return (
      <span className="text-xs text-muted">
        <Tx k="newRating" />
      </span>
    );
  }
  return (
    <span className="text-xs text-muted">
      ★ {rating.toFixed(1)} ({count})
    </span>
  );
}
