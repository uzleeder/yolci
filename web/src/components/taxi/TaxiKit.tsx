"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "../LanguageSelect";
import { T } from "../T";
import { ApiError } from "@/lib/api";
import { fill, inLang } from "@/lib/i18n";
import { useMe } from "@/lib/session";
import { som, tashkentDate, taxiApi, type Place, type TaxiConfig } from "@/lib/taxi";
import { TX, type TxKey } from "@/lib/taxi-i18n";

export const input =
  "w-full rounded-xl border border-line bg-[var(--field)] px-3 py-2.5 text-ink placeholder:text-muted/60 focus:border-brand focus:ring-4 focus:ring-brand/10";
export const label = "mb-1 block text-sm text-muted";
// The design's button: linear-gradient(155deg,#ff9b4b,#ff702a), its own lit top edge inside.
export const primary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-linear-[155deg,#ff9b4b,#ff702a] shadow-[0_5px_13px_#eb4f0028,inset_0_2px_2px_#ffbb7780] px-5 py-2.5 text-sm font-semibold text-white hover:brightness-105 disabled:opacity-50";
export const secondary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm font-medium text-ink ring-1 ring-line hover:ring-brand/60 disabled:opacity-50";
export const danger =
  "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-danger ring-1 ring-danger/40 hover:bg-danger/10 disabled:opacity-50";
export const card = "pane rounded-3xl p-4 sm:p-5";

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

// The design's four pills, each a fill and an ink that both follow the theme: settled things
// are green, things still being waited on are amber, things moving are blue -- the one blue
// the design keeps, because "in transit" is information, not brand -- and live is the ember.
const OK = "bg-[var(--pill-ok)] text-[var(--pill-ok-ink)]";
const WAIT = "bg-[var(--pill-wait)] text-[var(--pill-wait-ink)]";
const NEWS = "bg-[var(--pill-news)] text-[var(--pill-news-ink)]";
const LIVE = "bg-[var(--pill-live)] text-[var(--pill-live-ink)]";

const TONE: Record<string, string> = {
  confirmed: OK,
  completed: OK,
  approved: OK,
  accepted: OK,
  published: NEWS,
  in_progress: LIVE,
  pending: WAIT,
  awaiting_payment: WAIT,
  boarding: LIVE,
  full: NEWS,
  submitted: WAIT,
  open: WAIT,
  // A room request waits on a person at the house, so it reads like everything else waiting.
  requested: WAIT,
  declined: "bg-danger/15 text-danger",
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

/** Children only for a signed-in account; otherwise a link to the SMS sign-in. */
export function SignedIn({ next, children }: { next: string; children: React.ReactNode }) {
  const [me] = useMe();
  if (me.status === "loading") return <div role="status" className="h-40 animate-pulse rounded-3xl bg-surface" />;
  if (me.status !== "ready") {
    return (
      <div className="pane mx-auto grid max-w-3xl overflow-hidden rounded-3xl sm:grid-cols-2">
        <div className="brand-sky flex items-end justify-center pt-5">
          <Image src="/guide.webp" alt="" width={244} height={236} className="h-48 w-auto sm:h-64" unoptimized />
        </div>
        <div className="flex flex-col items-center justify-center gap-5 px-6 py-9 text-center">
          <h2 className="text-xl font-bold tracking-tight text-ink"><Tx k="signInNeeded" /></h2>
          <Link href={`/login?next=${encodeURIComponent(next)}`} className={primary}>
            <Tx k="signIn" />
          </Link>
        </div>
      </div>
    );
  }
  return <>{children}</>;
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
