/**
 * TBOR design tokens: frosted cards used sparingly, strong contrast for fares, buttons and safety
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

/** How the blur behind glass is tinted, per theme. */
export const BLUR_TINT: Record<ThemeName, "light" | "dark"> = { blue: "light", orange: "light", dark: "dark" };
/** Blur strength. Kept moderate on purpose: blur is the most expensive thing a cheap Android
 *  GPU can be asked to do every frame, and past about 30 it costs more than it shows. */
export const BLUR = 28;

const blue = {
  primary: "#1A5CF5",
  navy: "#0D1F4C",
  electric: "#3E8BFF",
  ice: "#E4EEFF",
  white: "#FFFFFF",
  surface: "#FFFFFF",
  background: "#E9F1FD",
  text: "#10224A",
  muted: "#5B6B86",
  success: "#0E7A4D",
  warning: "#8A5A12",
  error: "#C0233C",
  line: "#D6E3F5",
  glass: "rgba(255,255,255,0.78)",
  glassBorder: "rgba(255,255,255,0.9)",
  deep: "#0D1F4C",
  onDeep: "#E4EEFF",
  overlay: "rgba(13,31,76,0.35)",
  // The gradients the boards are built from. Every screen is a navy-to-blue header over a pale
  // blue page, with near-white cards and a bright pill button; `soft` pairs are the quiet chips
  // ("Fixed time", "15 min delay") that carry their own text colour.
  headerFrom: "#071436",
  headerTo: "#1763D8",
  pageFrom: "#F2F7FF",
  pageTo: "#DCE9FB",
  cardFrom: "#FFFFFF",
  cardTo: "#EAF2FD",
  btnFrom: "#2B6BFF",
  btnTo: "#1442D8",
  dangerFrom: "#D62E46",
  dangerTo: "#9E1430",
  star: "#F5A623",
  successSoft: "#D8F6E4",
  warnSoft: "#FDEBC8",
  // Glass: a blur behind every surface, a milky fill over it, a hairline edge and a lit top.
  // `glassFill` is what makes it read as frosted rather than merely see-through, and it is what
  // keeps text legible over a photo or a map.
  glassFill: "rgba(255,255,255,0.56)",
  glassDeep: "rgba(255,255,255,0.72)",
  glassEdge: "rgba(255,255,255,0.78)",
  glassSheen: "rgba(255,255,255,0.72)",
  // Seats a driver keeps for women: a colour of its own, so the seat map does not rely on
  // the rider reading a caption to tell them apart.
  women: "#C23E8F",
  womenSoft: "#FBE4F2",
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
  headerFrom: "#2A1405",
  headerTo: "#E8702A",
  pageFrom: "#FFF8F2",
  pageTo: "#FBE6D4",
  cardFrom: "#FFFFFF",
  cardTo: "#FFF2E6",
  btnFrom: "#FF8A3D",
  btnTo: "#E05E12",
  dangerFrom: "#D62E46",
  dangerTo: "#9E1430",
  star: "#E8920C",
  successSoft: "#DCF5E6",
  warnSoft: "#FBE4C4",
  glassFill: "rgba(255,252,248,0.58)",
  glassDeep: "rgba(255,252,248,0.74)",
  glassEdge: "rgba(255,255,255,0.8)",
  glassSheen: "rgba(255,255,255,0.75)",
  // Seats a driver keeps for women: a colour of its own, so the seat map does not rely on
  // the rider reading a caption to tell them apart.
  women: "#B33C85",
  womenSoft: "#FBE0F0",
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
  headerFrom: "#05070F",
  headerTo: "#15397A",
  pageFrom: "#0D1524",
  pageTo: "#0B1220",
  cardFrom: "#172034",
  cardTo: "#111A2B",
  btnFrom: "#3F86F5",
  btnTo: "#1E5ACB",
  dangerFrom: "#E05068",
  dangerTo: "#A3203A",
  star: "#F5B942",
  successSoft: "#12352A",
  warnSoft: "#3A2C12",
  glassFill: "rgba(18,27,45,0.58)",
  glassDeep: "rgba(18,27,45,0.76)",
  glassEdge: "rgba(120,150,200,0.24)",
  glassSheen: "rgba(255,255,255,0.10)",
  // Seats a driver keeps for women: a colour of its own, so the seat map does not rely on
  // the rider reading a caption to tell them apart.
  women: "#E86FC0",
  womenSoft: "#3A1230",
};

export const PALETTES: Record<ThemeName, typeof blue> = { blue, orange, dark };

/** The active palette (mutated in place by applyTheme, so existing imports see the change). */
export const color: typeof blue = { ...blue };

// `xl` is the big card corner the boards use; `lg` is the one inside it.
export const radius = { sm: 10, md: 16, lg: 24, xl: 28, pill: 999 } as const;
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
