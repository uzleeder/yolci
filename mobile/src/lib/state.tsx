/**
 * App-wide state: interface language (Uzbek by default), the colour theme and the signed-in account.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { applyTheme, type ThemeName } from "@/theme";
import { loadToken, onTokenChange, saveToken } from "./api";
import { getItem, setItem } from "./storage";
import { TX, type Lang, type TxKey } from "./strings";
import { taxi, type Me, type Place, type TaxiConfig } from "./taxi";
import { uzOut } from "./uz";

const LANG_KEY = "tbor.lang";
const BAR_KEY = "tbor.bottomBar";
export const barStyles = ["glass", "dock", "rise", "tiles", "line"] as const;
export type BarStyle = (typeof barStyles)[number];

const THEME_KEY = "tbor.theme";

/** "system" follows the phone: blue when it is light, dark when it is dark. */
export type ThemePref = "system" | ThemeName;

interface AppState {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (k: TxKey, vars?: Record<string, string | number>) => string;
  barStyle: BarStyle;
  setBarStyle: (style: BarStyle) => void;
  themePref: ThemePref;
  setThemePref: (p: ThemePref) => void;
  /** The theme in use now. */
  theme: ThemeName;
  /** undefined while loading, null when signed out. */
  me: Me["user"] | null | undefined;
  config: TaxiConfig | null;
  places: Place[];
  /** The account's driver profile status, null when it has none (Driver tab only for drivers). */
  driverStatus: string | null;
  refreshDriver: () => void;
  unread: number;
  refreshUnread: () => void;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (body: Parameters<typeof taxi.updateProfile>[0]) => Promise<void>;
  refreshMe: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function translate(lang: Lang, k: TxKey, vars?: Record<string, string | number>): string {
  const raw = TX[k][lang] ?? TX[k].en;
  const filled = vars ? raw.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m)) : raw;
  return lang === "uz" ? uzOut(filled) : filled;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("uz");
  const [barStyle, setBarStyleState] = useState<BarStyle>("glass");
  const [themePref, setThemePrefState] = useState<ThemePref>("system");
  const system = useColorScheme();
  const theme: ThemeName = themePref === "system" ? (system === "dark" ? "dark" : "blue") : themePref;
  applyTheme(theme); // before the children render, so they read the right palette
  const [me, setMe] = useState<Me["user"] | null | undefined>(undefined);
  const [config, setConfig] = useState<TaxiConfig | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [unread, setUnread] = useState(0);
  const [driverStatus, setDriverStatus] = useState<string | null>(null);

  const refreshDriver = useCallback(() => {
    taxi.driverProfile().then((d) => setDriverStatus(d?.status ?? null)).catch(() => undefined);
  }, []);

  const refreshUnread = useCallback(() => {
    taxi.notifications().then((n) => setUnread(n.unread)).catch(() => undefined);
  }, []);

  const refreshMe = useCallback(async () => {
    const token = await loadToken();
    if (!token) {
      setMe(null);
      return;
    }
    try {
      setMe((await taxi.me()).user);
    } catch {
      // Offline: keep the previous account; a 401 already cleared the token.
      if (!(await loadToken())) setMe(null);
    }
  }, []);

  useEffect(() => {
    getItem(LANG_KEY).then((l) => {
      if (l === "uz" || l === "ru" || l === "en") setLangState(l);
    });
    getItem(BAR_KEY).then((value) => {
      const saved = barStyles.find((style) => style === value);
      if (saved) setBarStyleState(saved);
    });
    getItem(THEME_KEY).then((v) => {
      if (v === "system" || v === "blue" || v === "orange" || v === "dark") setThemePrefState(v);
    });
    refreshMe();
    taxi.config().then(setConfig).catch(() => setConfig(null));
    taxi.places().then(setPlaces).catch(() => setPlaces([]));
    return onTokenChange(() => {
      refreshMe();
    });
  }, [refreshMe]);

  useEffect(() => {
    if (!me) return;
    refreshDriver();
    refreshUnread();
    const timer = setInterval(refreshUnread, 60_000);
    return () => clearInterval(timer);
  }, [me, refreshUnread, refreshDriver]);

  const value = useMemo<AppState>(
    () => ({
      lang,
      setLang: (l) => {
        setLangState(l);
        setItem(LANG_KEY, l);
      },
      t: (k, vars) => translate(lang, k, vars),
      barStyle,
      setBarStyle: (style) => {
        setBarStyleState(style);
        setItem(BAR_KEY, style);
      },
      themePref,
      setThemePref: (p) => {
        setThemePrefState(p);
        setItem(THEME_KEY, p);
      },
      theme,
      me,
      config,
      places,
      driverStatus,
      refreshDriver,
      unread,
      refreshUnread,
      updateProfile: async (body) => {
        const saved = await taxi.updateProfile(body);
        setMe((current) => current?.id === saved.id ? saved : current);
      },
      signIn: async (token) => {
        await saveToken(token);
        await refreshMe();
      },
      signOut: async () => {
        try {
          await taxi.logout();
        } catch {
          // already signed out on the server, or offline: forget the token anyway
        }
        await saveToken(null);
      },
      refreshMe,
    }),
    [lang, themePref, theme, barStyle, me, config, places, driverStatus, refreshDriver, unread, refreshUnread, refreshMe],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp outside AppProvider");
  return ctx;
}
