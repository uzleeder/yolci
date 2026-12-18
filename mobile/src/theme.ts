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
  // The design file's own variables, copied rather than matched by eye:
  //
  //   --n #02071e   --ink #101b35   --sub #52627a   --b #0952e2
  //   --a #5ee6ff   --g #007455     --line #dfe6f0  --bg #f4f7fc
  //
  // and the values its blocks carry: a card is white with a #e2e9f3 hairline, an icon chip is
  // #eaf2ff, a pill is #e8f0ff on #104ac3, a quiet note is #e7f0ff on #19499a, and the sheet the
  // content sits on is a 128deg wash from #f9fcff to #c8e1ff.
  primary: "#0B39CC",
  navy: "#02071E",
  electric: "#71E6FF",
  ice: "#E5F1FF",
  white: "#FFFFFF",
  surface: "#FFFFFF",
  background: "#DDECFF",
  text: "#091C44",
  muted: "#3D5478",
  success: "#005744",
  warning: "#773506",
  error: "#B82C40",
  line: "rgba(70,107,163,0.17)",
  glass: "rgba(250,253,255,0.74)",
  glassBorder: "rgba(255,255,255,0.94)",
  deep: "#02071E",
  onDeep: "#C1CDE2",
  overlay: "rgba(2,7,30,0.38)",
  // The home hero: near-black at the top, the brand blue showing through where the photograph
  // behind it starts, transparent by 59% so the picture carries the rest.
  headerFrom: "#02071E",
  headerTo: "#011449",
  pageFrom: "#F9FCFF",
  pageTo: "#C8E1FF",
  // Cards are flat white in the design, not a gradient. The pair is kept so that a palette which
  // wants one can have it, but the blue palette says white twice on purpose.
  cardFrom: "rgba(255,255,255,0.94)",
  cardTo: "rgba(237,245,255,0.66)",
  btnFrom: "#297AFE",
  btnTo: "#0C35C9",
  dangerFrom: "#D23051",
  dangerTo: "#A0082B",
  star: "#F5A623",
  successSoft: "#CEFFED",
  warnSoft: "#FFF4DF",
  glassFill: "rgba(250,253,255,0.74)",
  glassDeep: "#FFFFFF",
  glassEdge: "rgba(255,255,255,0.94)",
  glassSheen: "rgba(255,255,255,0.95)",
  // `top*` is the sheet the content sits on, which is where the design puts its one piece of
  // glass: a 40px rounded top with a white hairline and an inset white glow.
  topFrom: "#F9FCFF",
  topTo: "#C8E1FF",
  topInk: "#091C44",
  topRule: "rgba(12,45,96,0.09)",
  topWash: "rgba(255,255,255,0.55)",
  hubFill: "rgba(255,255,255,0.86)",
  hubEdge: "rgba(255,255,255,0.93)",
  hubInk: "#0B39CC",
  liveFrom: "#011449",
  liveTo: "#0B39CC",
  liveEdge: "rgba(94,230,255,0.40)",
  liveInk: "#E8F0FF",
  liveAccent: "#71E6FF",
  liveMint: "#71E6FF",
  // Seats a driver keeps for women: a colour of its own, so the seat map does not rely on
  // the rider reading a caption to tell them apart.
  women: "#C23E8F",
  womenSoft: "#FBE4F2",
};

const green: typeof blue = {
  // The "Papirotnik" ramp in the design's own structure: every token below answers the same
  // question its blue twin answers, so the geometry, the hairlines and the washes stay where
  // the design put them and only the hue moves.
  //
  // The two brightest greens cannot carry white text -- #57A02B gives about 3:1 -- so they are
  // kept for gradients, chips and icons, and anything with words on it uses #3B6E1D or darker.
  // Success stays a teal-leaning green rather than the brand green, because "paid" and "the
  // brand" must not be the same colour, and amber and red are untouched.
  primary: "#2F6315",
  navy: "#08150A",
  electric: "#A8F07A",
  ice: "#E9F6DC",
  white: "#FFFFFF",
  surface: "#FFFFFF",
  background: "#DDF0C9",
  text: "#0F2606",
  muted: "#3F5B2E",
  success: "#005744",
  warning: "#773506",
  error: "#B82C40",
  line: "rgba(85,120,60,0.19)",
  glass: "rgba(252,255,249,0.74)",
  glassBorder: "rgba(255,255,255,0.94)",
  deep: "#08150A",
  onDeep: "#CBE2B4",
  overlay: "rgba(11,23,5,0.38)",
  headerFrom: "#08150A",
  headerTo: "#1E4210",
  pageFrom: "#FBFEF7",
  pageTo: "#D2EDB8",
  cardFrom: "rgba(255,255,255,0.94)",
  cardTo: "rgba(243,251,235,0.66)",
  btnFrom: "#5FAE2C",
  btnTo: "#2C5A12",
  dangerFrom: "#D23051",
  dangerTo: "#A0082B",
  star: "#F5A623",
  successSoft: "#CEFFED",
  warnSoft: "#FFF4DF",
  glassFill: "rgba(252,255,249,0.74)",
  glassDeep: "#FFFFFF",
  glassEdge: "rgba(255,255,255,0.94)",
  glassSheen: "rgba(255,255,255,0.95)",
  topFrom: "#FBFEF7",
  topTo: "#D2EDB8",
  topInk: "#0F2606",
  topRule: "rgba(21,38,12,0.09)",
  topWash: "rgba(255,255,255,0.55)",
  hubFill: "rgba(255,255,255,0.86)",
  hubEdge: "rgba(255,255,255,0.94)",
  hubInk: "#2F6315",
  liveFrom: "#1E4210",
  liveTo: "#4D9124",
  liveEdge: "rgba(188,226,159,0.48)",
  liveInk: "#E8F6DC",
  liveAccent: "#BCE29F",
  liveMint: "#A8F07A",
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
// Every radius the design names, from its glass layer: an icon chip is 14, a quiet note 16, a
// card 25, a button 28, the floating tab bar 37, the sheet under the content 40, a pill round.
// They are deliberately all different -- the button being rounder than the card is what makes it
// sit forward of the card, and flattening them to one number is the fastest way to lose the look.
export const radius = {
  sm: 14, md: 16, lg: 25, xl: 25, btn: 28, bar: 37, sheet: 40, pill: 999,
} as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

// The design file's type scale, taken from its stylesheet rather than approximated:
//
//   :host  font: 16px/1.36 Inter; letter-spacing: -.35px
//   h1     30px, line-height 1.17, letter-spacing -1.05px
//   h2     23px, letter-spacing -.85px
//   h3     18px, letter-spacing -.55px
//   small  14px, line-height 1.45, letter-spacing -.15px
//   b      700, letter-spacing -.45px
//
// It sets letters tighter the bigger the type, which is most of why its screens read as one
// family. The numbers are copied, not rounded: a heading one point off is the sort of thing that
// makes a port look almost right.
const makeFont = () => ({
  title: { fontFamily: INTER.bold, fontSize: 30, fontWeight: "700" as const, color: color.text, letterSpacing: -1.05, lineHeight: 35 },
  h2: { fontFamily: INTER.bold, fontSize: 23, fontWeight: "700" as const, color: color.text, letterSpacing: -0.85, lineHeight: 27 },
  h3: { fontFamily: INTER.bold, fontSize: 18, fontWeight: "700" as const, color: color.text, letterSpacing: -0.55, lineHeight: 21 },
  body: { fontFamily: INTER.regular, fontSize: 16, color: color.text, letterSpacing: -0.35, lineHeight: 22 },
  small: { fontFamily: INTER.regular, fontSize: 14, color: color.muted, letterSpacing: -0.15, lineHeight: 20 },
  money: { fontFamily: INTER.bold, fontSize: 20, fontWeight: "700" as const, color: color.navy, letterSpacing: -0.5 },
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
// The design's `--lift`, which is what every card, the tab bar and the footer carry:
//
//   0 10px 26px #103d9020, 0 2px 5px #07328812,
//   inset 1.5px 2px 3px #ffffffee, inset -2px -3px 6px #b9d6ff52
//
// The two inset halves are the whole trick: a bright edge along the top-left and a cool one along
// the bottom-right make a flat rectangle read as a curved piece of glass. Native iOS and Android
// shadows cannot do insets, so there they keep the outer pair and the edge is drawn by the
// border instead.
export const LIFT =
  "0 10px 26px rgba(16,61,144,0.125), 0 2px 5px rgba(7,50,136,0.07), " +
  "inset 1.5px 2px 3px rgba(255,255,255,0.93), inset -2px -3px 6px rgba(185,214,255,0.32)";

export const BUTTON_SHADOW =
  "inset 0 1.6px 3px rgba(189,239,255,0.73), inset 0 -2px 2px rgba(0,30,138,0.31), " +
  "0 6px 13px rgba(21,83,245,0.23), 0 1px 3px rgba(18,57,195,0.11)";

export const shadow = Platform.select({
  ios: { shadowColor: "#103D90", shadowOpacity: 0.13, shadowRadius: 26, shadowOffset: { width: 0, height: 10 } },
  android: { elevation: 4 },
  default: { boxShadow: LIFT },
}) as object;

/** Minimum touch target (accessibility). */
export const touch = 48;
