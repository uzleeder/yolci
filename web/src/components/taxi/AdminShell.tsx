"use client";

import Image from "next/image";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { LanguageSelect } from "../LanguageSelect";
import { T } from "../T";
import { Icon, type IconName } from "../Icons";
import { clientApi } from "@/lib/api";
import { I18N } from "@/lib/i18n";
import { notifySessionChanged, useMe } from "@/lib/session";
import { useRouter } from "next/navigation";

/**
 * The frame the admin work sits in: a rail down the left, a bar across the top.
 *
 * The design draws the sidebar full height with the wordmark in it, which is why this is a
 * shell rather than a page header -- the brand belongs to the rail, and the bar starts where
 * the rail ends. Both are chrome: they hold no data and make no decisions, so everything about
 * a booking or a driver stays in the sections this wraps.
 */
export function AdminShell({
  groups,
  current,
  onPick,
  label,
  badge,
  place,
  children,
}: {
  /** The nav, already filtered to what this person may open, in the design's two groups. */
  groups: { title: ReactNode; items: { key: string; icon: IconName; label: ReactNode }[] }[];
  current: string;
  onPick: (key: string) => void;
  /** The current section's name, for the page heading. */
  label: ReactNode;
  /** A count to put on a nav item, keyed by section. */
  badge?: Record<string, number>;
  /** Who this workspace belongs to, under the wordmark. */
  place: { name: string; note: ReactNode };
  children: ReactNode;
}) {
  const [me] = useMe();
  const router = useRouter();
  const [dark, setDark] = useDarkMode();
  const [open, setOpen] = useState(false);

  async function signOut() {
    try {
      await clientApi<void>("/api/v1/auth/logout", { method: "POST" });
    } finally {
      notifySessionChanged();
      router.replace("/login");
    }
  }

  return (
    <div className="flex min-h-screen">
      {/* The rail. Off-canvas on a phone, where an operations sidebar would eat the screen. */}
      <aside
        className={`rail fixed inset-y-0 left-0 z-40 flex w-[236px] shrink-0 flex-col overflow-hidden transition-transform lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-5 pt-5">
          <Image
            src={dark ? "/wordmark-dark.png" : "/wordmark.png"}
            alt="Yölçi"
            width={946}
            height={324}
            className="h-8 w-auto"
            priority
          />
        </div>
        <div className="mx-4 mt-5 flex items-center gap-3 rounded-2xl border border-line bg-[var(--field)] px-3 py-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-brand">
            <Icon name="pin" className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold">{place.name}</span>
            <span className="block truncate text-xs text-muted">{place.note}</span>
          </span>
        </div>

        <nav aria-label="Admin" className="mt-5 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {groups.map((group, gi) => (
            <div key={gi} className={gi ? "mt-6" : ""}>
              <p className="px-3 pb-2 text-[11px] font-bold tracking-[0.12em] text-muted uppercase">{group.title}</p>
              <div role="tablist" aria-orientation="vertical" className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const on = current === item.key;
                  const count = badge?.[item.key] ?? 0;
                  return (
                    <button
                      key={item.key}
                      role="tab"
                      aria-selected={on}
                      onClick={() => {
                        onPick(item.key);
                        setOpen(false);
                      }}
                      className={`flex items-center gap-3 rounded-[13px] px-3 py-2.5 text-left text-[15px] ${
                        on ? "rail-on font-bold" : "font-medium text-muted hover:bg-brand/8 hover:text-ink"
                      }`}
                    >
                      <Icon name={item.icon} className="h-[18px] w-[18px] shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {count > 0 && (
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                            on ? "bg-black/15 text-[#23130c]" : "bg-[var(--pill-live)] text-[var(--pill-live-ink)]"
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* The valley at the foot of the rail, as the design has it, and the one line that says
            out loud what this data is. */}
        <div className="relative h-32 shrink-0">
          <Image src="/scene.webp" alt="" fill sizes="236px" className="object-cover opacity-70" />
          <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full border border-line bg-[var(--chrome)] px-2.5 py-1.5 text-xs font-semibold backdrop-blur">
            <Icon name="info" className="h-3.5 w-3.5 text-brand" />
            <T tr={{ en: "Demo workspace", uz: "Demo ish maydoni", ru: "Демо-пространство" }} />
          </span>
        </div>
      </aside>

      {open && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="chrome sticky top-0 z-20 flex items-center gap-3 border-b border-line px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Menu"
            className="grid h-9 w-9 place-items-center rounded-xl border border-line lg:hidden"
          >
            <Icon name="grid" className="h-4 w-4" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-lg font-extrabold tracking-tight">{label}</h1>
          <div className="rounded-full border border-line">
            <LanguageSelect compact />
          </div>
          <button
            type="button"
            onClick={() => setDark(!dark)}
            aria-label={dark ? "Light" : "Dark"}
            aria-pressed={dark}
            className="grid h-9 w-9 place-items-center rounded-full border border-line hover:bg-brand/10"
          >
            <Icon name={dark ? "sun" : "moon"} className="h-4 w-4" />
          </button>
          {me.status === "ready" && (
            <>
              <span className="hidden min-w-0 text-right sm:block">
                <span className="block truncate text-sm font-bold">
                  {me.me.user.display_name ?? me.me.user.phone}
                </span>
                <span className="block truncate text-xs text-muted">{me.me.user.phone}</span>
              </span>
              <button
                type="button"
                onClick={signOut}
                className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold hover:bg-brand/10"
              >
                <T tr={I18N.signOut} />
              </button>
            </>
          )}
        </header>
        <main id="main" className="min-w-0 flex-1 p-4 sm:p-6">
          <div className="mx-auto w-full max-w-[1180px] space-y-5">{children}</div>
        </main>
      </div>
    </div>
  );
}

/**
 * Light or dark, remembered.
 *
 * A class on <html>, not `prefers-color-scheme`: this is used in a lit office in the morning and
 * a dark one at night, and that is the operator's call rather than their laptop's. The first
 * paint is set by a script in the layout, so the page never flashes the wrong one.
 */
function useDarkMode(): [boolean, (v: boolean) => void] {
  // The class on <html> is the truth, and it is set before React runs. Reading it through
  // useSyncExternalStore rather than copying it into state in an effect means the first
  // client render already has the right answer, instead of rendering light and correcting
  // itself a frame later.
  const dark = useSyncExternalStore(subscribeToTheme, isDark, () => false);
  return [
    dark,
    (v: boolean) => {
      document.documentElement.classList.toggle("dark", v);
      try {
        localStorage.setItem("yolci.theme", v ? "dark" : "light");
      } catch {
        /* a browser with storage turned off still gets the theme, just not next time */
      }
      themeChanged.forEach((fn) => fn());
    },
  ];
}

const themeChanged = new Set<() => void>();
const isDark = () => document.documentElement.classList.contains("dark");

function subscribeToTheme(onChange: () => void): () => void {
  themeChanged.add(onChange);
  return () => {
    themeChanged.delete(onChange);
  };
}
