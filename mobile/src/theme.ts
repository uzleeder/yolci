/**
 * TGO design tokens: frosted cards used sparingly, strong contrast for fares, buttons and safety
 * information. Three themes from the design mockups: blue (default), orange (warm) and dark. The
 * logo is the same in every theme. Chosen in Profile, and on the browser demo page beside the
 * phone frame. `color` always holds the active palette; AppProvider (lib/state.tsx) switches it
 * and redraws the app.
 *
 * Roles: `surface` = cards, fields and bars; `white` = text and icons on blue (the same in both
 * themes); `deep` and `onDeep` = the dark-blue highlight cards, also the same in both themes.
 */
import { Platform, StyleSheet } from "react-native";

export type ThemeName = "blue" | "orange" | "dark";

const blue = {
  primary: "#1769E8",
  navy: "#102A56",
  electric: "#318BFF",
  ice: "#EAF3FF",
  white: "#FFFFFF",
  surface: "#FFFFFF",
  background: "#F5F8FC",
  text: "#172033",
  muted: "#718096",
  success: "#16A36A",
  warning: "#F0A12B",
  error: "#D94B4B",
  line: "#DCE6F3",
  glass: "rgba(255,255,255,0.78)",
  glassBorder: "rgba(255,255,255,0.9)",
  deep: "#102A56",
  onDeep: "#EAF3FF",
  overlay: "rgba(16,42,86,0.35)",
};

const orange: typeof blue = {
  primary: "#F26B1D",
  navy: "#3A2414",
  electric: "#FF9F43",
  ice: "#FFEBD9",
  white: "#FFFFFF",
  surface: "#FFFDFB",
  background: "#FFF6EE",
  text: "#2A1A10",
  muted: "#8A715E",
  success: "#16A36A",
  warning: "#E08A12",
  error: "#D94B4B",
  line: "#F3DFCC",
  glass: "rgba(255,250,245,0.8)",
  glassBorder: "rgba(255,255,255,0.9)",
  deep: "#2E2A2B",
  onDeep: "#FFE9D6",
  overlay: "rgba(58,36,20,0.35)",
};

const dark: typeof blue = {
  primary: "#2F7BF0",
  navy: "#DCE8FF",
  electric: "#4C9BFF",
  ice: "#18294A",
  white: "#FFFFFF",
  surface: "#131C2E",
  background: "#0B1220",
  text: "#E8EEF8",
  muted: "#97A6BD",
  success: "#2BBF82",
  warning: "#F3B04A",
  error: "#F07373",
  line: "#26344D",
  glass: "rgba(19,28,46,0.85)",
  glassBorder: "rgba(60,80,120,0.5)",
  deep: "#102A56",
  onDeep: "#EAF3FF",
  overlay: "rgba(0,0,0,0.55)",
};

export const PALETTES: Record<ThemeName, typeof blue> = { blue, orange, dark };

/** The active palette (mutated in place by applyTheme, so existing imports see the change). */
export const color: typeof blue = { ...blue };

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

const makeFont = () => ({
  title: { fontSize: 28, fontWeight: "800" as const, color: color.text, letterSpacing: -0.4 },
  h2: { fontSize: 20, fontWeight: "700" as const, color: color.text },
  body: { fontSize: 16, color: color.text },
  small: { fontSize: 13, color: color.muted },
  money: { fontSize: 20, fontWeight: "800" as const, color: color.navy },
});

export const font = makeFont();

let current: ThemeName = "blue";
let version = 0;

export function currentTheme(): ThemeName {
  return current;
}

/** Switch the palette. Callers redraw the app afterwards (AppProvider does). */
export function applyTheme(name: ThemeName) {
  if (name === current) return;
  current = name;
  version += 1;
  Object.assign(color, PALETTES[name]);
  const f = makeFont();
  for (const k of Object.keys(f) as (keyof typeof f)[]) Object.assign(font[k], f[k]);
}

/**
 * Module-level styles that follow the theme: `const styles = themedStyles(() => ({ … }))` is used
 * like StyleSheet.create, and is rebuilt from the active palette after each switch.
 */
type Styles = Parameters<typeof StyleSheet.create>[0];

export function themedStyles<T extends Styles>(make: () => T & Styles): Readonly<T> {
  let built = StyleSheet.create(make());
  let builtFor = version;
  return new Proxy({} as Readonly<T>, {
    get(_, key) {
      if (builtFor !== version) {
        built = StyleSheet.create(make());
        builtFor = version;
      }
      return built[key as keyof T];
    },
  });
}

/** Soft elevation for cards (neumorphic hint without hurting contrast). */
export const shadow = Platform.select({
  ios: { shadowColor: "#102A56", shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  android: { elevation: 4 },
  default: { boxShadow: "0 8px 24px rgba(16,42,86,0.10)" },
}) as object;

/** Minimum touch target (accessibility). */
export const touch = 48;
