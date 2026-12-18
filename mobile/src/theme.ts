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
import { INTER } from "@/lib/typeface";

export type ThemeName = "green" | "blue" | "orange" | "dark";

/** How the blur behind glass is tinted, per theme. */
export const BLUR_TINT: Record<ThemeName, "light" | "dark"> = {
  green: "light",
  blue: "light",
  orange: "light",
  dark: "dark",
};
/** Blur strength. Kept moderate on purpose: blur is the most expensive thing a cheap Android
 *  GPU can be asked to do every frame, and past about 30 it costs more than it shows. */
export const BLUR = 28;

const blue = {
  // Taken from the design file's day palette: --ink, --blue, --sub, --soft, --rule and the
  // gradients it builds its header, sheet and buttons from.
  primary: "#0847DB",
  navy: "#07173C",
  electric: "#398AFF",
  ice: "#E2EFFF",
  white: "#FFFFFF",
  surface: "#FFFFFF",
  background: "#E6F2FF",
  text: "#07173C",
  muted: "#425A7C",
  success: "#00654D",
  warning: "#794109",
  error: "#B50E32",
  line: "rgba(23,58,100,0.13)",
  glass: "rgba(255,255,255,0.84)",
  glassBorder: "#FFFFFF",
  deep: "#031342",
  onDeep: "#E0F2FF",
  overlay: "rgba(7,23,60,0.38)",
  // The gradients the boards are built from. Every screen is a navy-to-blue header over a pale
  // blue page, with near-white cards and a bright pill button; `soft` pairs are the quiet chips
  // ("Fixed time", "15 min delay") that carry their own text colour.
  headerFrom: "#010925",
  headerTo: "#124BFF",
  pageFrom: "#E6F2FF",
  pageTo: "#D2E6FF",
  cardFrom: "#FFFFFF",
  cardTo: "rgba(255,255,255,0.51)",
  btnFrom: "#398AFF",
  btnTo: "#082DC0",
  dangerFrom: "#EF4357",
  dangerTo: "#B30D30",
  star: "#F5A623",
  successSoft: "#C7FAE9",
  warnSoft: "#FFE9C6",
  // Glass: a blur behind every surface, a milky fill over it, a hairline edge and a lit top.
  // `glassFill` is what makes it read as frosted rather than merely see-through, and it is what
  // keeps text legible over a photo or a map.
  glassFill: "rgba(255,255,255,0.80)",
  glassDeep: "rgba(255,255,255,0.90)",
  glassEdge: "#FFFFFF",
  glassSheen: "rgba(255,255,255,0.95)",
  // The header, as option A of the headers board draws it: a pale sky rather than a navy band,
  // with dark ink and controls made of white glass. `topRule` is the hairline under the tool row.
  topFrom: "#F8FBFF",
  topTo: "#C5E0FF",
  topInk: "#081B43",
  topRule: "rgba(25,83,174,0.10)",
  topWash: "rgba(255,255,255,0.25)",
  hubFill: "rgba(255,255,255,0.92)",
  hubEdge: "#FFFFFF",
  hubInk: "#142D66",
  // The live-trip card option C puts in the header: deep blue whatever the header behind it is,
  // because a trip in progress is the one thing on the screen that should not be quiet.
  liveFrom: "#1A4779",
  liveTo: "#167CFF",
  liveEdge: "rgba(133,198,255,0.45)",
  liveInk: "#E0F2FF",
  liveAccent: "#7DFFFF",
  liveMint: "#44F9D0",
  // Seats a driver keeps for women: a colour of its own, so the seat map does not rely on
  // the rider reading a caption to tell them apart.
  women: "#C23E8F",
  womenSoft: "#FBE4F2",
};

const green: typeof blue = {
  // The "Papirotnik" ramp: #12240A, #234512, #3B6E1D, #57A02B, #86C65C, #BCE29F, #E8F6DC.
  //
  // The two brightest greens are the ones everybody reaches for and the two that cannot carry
  // white text -- #57A02B gives about 3:1 -- so they are kept for gradients, chips and icons,
  // and anything with words on it uses #3B6E1D or darker. Red stays red and amber stays amber:
  // a warning that has gone green is no longer a warning.
  primary: "#3B6E1D",
  navy: "#12240A",
  electric: "#57A02B",
  ice: "#E8F6DC",
  white: "#FFFFFF",
  surface: "#FFFFFF",
  background: "#EDF7E2",
  text: "#12240A",
  muted: "#4C6B39",
  success: "#234512",
  warning: "#794109",
  error: "#B50E32",
  line: "rgba(35,69,18,0.14)",
  glass: "rgba(255,255,255,0.84)",
  glassBorder: "#FFFFFF",
  deep: "#12240A",
  onDeep: "#E8F6DC",
  overlay: "rgba(18,36,10,0.38)",
  headerFrom: "#12240A",
  headerTo: "#3B6E1D",
  pageFrom: "#EDF7E2",
  pageTo: "#D7EEC2",
  cardFrom: "#FFFFFF",
  cardTo: "rgba(255,255,255,0.51)",
  btnFrom: "#57A02B",
  btnTo: "#234512",
  dangerFrom: "#EF4357",
  dangerTo: "#B30D30",
  star: "#F5A623",
  successSoft: "#D8F0BD",
  warnSoft: "#FFE9C6",
  glassFill: "rgba(255,255,255,0.80)",
  glassDeep: "rgba(255,255,255,0.90)",
  glassEdge: "#FFFFFF",
  glassSheen: "rgba(255,255,255,0.95)",
  topFrom: "#F6FBEE",
  topTo: "#CDE8AF",
  topInk: "#12240A",
  topRule: "rgba(35,69,18,0.12)",
  topWash: "rgba(255,255,255,0.25)",
  hubFill: "rgba(255,255,255,0.92)",
  hubEdge: "#FFFFFF",
  hubInk: "#234512",
  liveFrom: "#234512",
  liveTo: "#57A02B",
  liveEdge: "rgba(188,226,159,0.48)",
  liveInk: "#E8F6DC",
  liveAccent: "#DFF6C4",
  liveMint: "#86C65C",
  // Still its own colour, and still not a green: the seat map must be readable at a glance by
  // someone who is not reading the caption.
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
  topFrom: "#FFFBF6",
  topTo: "#FFE0C2",
  topInk: "#3A1B05",
  topRule: "rgba(174,99,25,0.12)",
  topWash: "rgba(255,255,255,0.28)",
  hubFill: "rgba(255,255,255,0.92)",
  hubEdge: "#FFFFFF",
  hubInk: "#6A3407",
  liveFrom: "#7A3B10",
  liveTo: "#F2891F",
  liveEdge: "rgba(255,206,154,0.45)",
  liveInk: "#FFF0E0",
  liveAccent: "#FFD9A3",
  liveMint: "#44F9D0",
  // Seats a driver keeps for women: a colour of its own, so the seat map does not rely on
  // the rider reading a caption to tell them apart.
  women: "#B33C85",
  womenSoft: "#FBE0F0",
};

const dark: typeof blue = {
  // The design file's night palette, carried over to the Papirotnik ramp: the same screens with
  // --ink white, the accent a leaf green instead of a cyan, and the glass turned to a deep
  // forest. A phone set to dark would otherwise never show the house colour at all, since this
  // is what "follow the phone" lands on; the blue palette is still in the list for anyone who
  // wants it. Warning amber and error rose are untouched -- a warning that has gone green has
  // stopped being a warning.
  primary: "#A8E07C",
  navy: "#FFFFFF",
  electric: "#86C65C",
  ice: "#1E3A14",
  white: "#FFFFFF",
  surface: "#1B3312",
  background: "#0A1606",
  text: "#FFFFFF",
  muted: "#CBE2B4",
  success: "#A8F07A",
  warning: "#FFC978",
  error: "#FF8DA3",
  line: "rgba(232,246,220,0.14)",
  glass: "rgba(40,76,26,0.78)",
  glassBorder: "rgba(188,226,159,0.26)",
  deep: "#12240A",
  onDeep: "#E8F6DC",
  overlay: "rgba(6,16,3,0.62)",
  headerFrom: "#081403",
  headerTo: "#2E5A16",
  pageFrom: "#132A0B",
  pageTo: "#0A1606",
  cardFrom: "#26491A",
  cardTo: "#14280C",
  btnFrom: "#6FBB38",
  btnTo: "#2C5A12",
  dangerFrom: "#EF4357",
  dangerTo: "#B30D30",
  star: "#F5B942",
  successSoft: "#1C3F12",
  warnSoft: "#3A2C12",
  glassFill: "rgba(30,58,20,0.74)",
  glassDeep: "rgba(20,40,12,0.86)",
  glassEdge: "rgba(188,226,159,0.26)",
  glassSheen: "rgba(206,236,180,0.26)",
  // Night keeps a dark header: a pale one would be a lamp in a dark room, and the design's own
  // night palette does the same. It is a dark green now rather than a dark blue.
  topFrom: "#0D1D06",
  topTo: "#1F4210",
  topInk: "#FFFFFF",
  topRule: "rgba(232,246,220,0.14)",
  topWash: "rgba(255,255,255,0.05)",
  hubFill: "rgba(255,255,255,0.12)",
  hubEdge: "rgba(255,255,255,0.28)",
  hubInk: "#FFFFFF",
  liveFrom: "#1C3F12",
  liveTo: "#4D9124",
  liveEdge: "rgba(188,226,159,0.40)",
  liveInk: "#E8F6DC",
  liveAccent: "#C8F09A",
  liveMint: "#86C65C",
  // Seats a driver keeps for women: a colour of its own, so the seat map does not rely on
  // the rider reading a caption to tell them apart.
  women: "#E86FC0",
  womenSoft: "#3A1230",
};

export const PALETTES: Record<ThemeName, typeof blue> = { green, blue, orange, dark };

/** The active palette (mutated in place by applyTheme, so existing imports see the change). */
export const color: typeof blue = { ...green };

// `xl` is the big card corner the boards use; `lg` is the one inside it.
// The design's corners: 14 on the little icon tiles inside a row, 17 on notes, 24 on cards,
// 36 where the sheet meets the header, and a pill on buttons and chips.
export const radius = { sm: 14, md: 17, lg: 24, xl: 24, sheet: 36, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

// The design's type scale. It sets letters tight -- the bigger the type, the tighter -- which is
// most of why its screens read as one family.
const makeFont = () => ({
  title: { fontFamily: INTER.bold, fontSize: 32, fontWeight: "800" as const, color: color.text, letterSpacing: -1.5, lineHeight: 36 },
  h2: { fontFamily: INTER.bold, fontSize: 23, fontWeight: "700" as const, color: color.text, letterSpacing: -1 },
  h3: { fontFamily: INTER.bold, fontSize: 18, fontWeight: "700" as const, color: color.text, letterSpacing: -0.65 },
  body: { fontFamily: INTER.regular, fontSize: 16, color: color.text, letterSpacing: -0.4 },
  small: { fontFamily: INTER.regular, fontSize: 14, color: color.muted, letterSpacing: -0.22 },
  money: { fontFamily: INTER.bold, fontSize: 20, fontWeight: "800" as const, color: color.navy, letterSpacing: -0.5 },
});

export const font = makeFont();

let current: ThemeName = "green";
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
