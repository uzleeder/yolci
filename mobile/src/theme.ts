/**
 * Yölçi design tokens: frosted cards used sparingly, strong contrast for fares, buttons and safety
 * information. Two surfaces, which is all the design draws: day (default) and night. The
 * logo is the same in every theme. Chosen in Profile, and on the browser demo page beside the
 * phone frame. `color` always holds the active palette; AppProvider (lib/state.tsx) switches it
 * and redraws the app.
 *
 * Roles: `surface` = cards, fields and bars; `white` = text and icons on blue (the same in both
 * themes); `deep` and `onDeep` = the dark-blue highlight cards, also the same in both themes.
 */
import { Platform, StyleSheet } from "react-native";
import { INTER } from "@/lib/typeface";

/** The design draws two surfaces and no more: the day and the night. */
export type ThemeName = "day" | "night";

/** How the blur behind glass is tinted, per theme. */
export const BLUR_TINT: Record<ThemeName, "light" | "dark"> = {
  day: "light",
  night: "dark",
};
/** Blur strength. Kept moderate on purpose: blur is the most expensive thing a cheap Android
 *  GPU can be asked to do every frame, and past about 30 it costs more than it shows. */
export const BLUR = 28;

// Yölçi's own variables, copied from the design file rather than matched by eye:
//
//   --ink #29211d   --sub #5f4e48   --b #bb3d0b   --n #110e0c
//   --a #fdc28b     --g #007455     --line #7d63592c
//   --lift   0 10px 26px #84300f20, 0 2px 5px #7d280712,
//            inset 1.5px 2px 3px #ffffffee, inset -2px -3px 6px #fee1c652
//   --glass  linear-gradient(128deg,#ffffffef,#fffdfbbd 42%,#fff7f0a8 84%,#fff9)
//   --button linear-gradient(172deg,#fe6d1d -8%,#fc5d0e 38%,#c94009 89%,#b83d0c)
//
// and what its blocks measure: the page is a four-stop warm wash, a card is that glass at r26
// with a white hairline, an icon chip is a 140deg white-to-#ffe4cb circle inked #b63805, a pill
// is #ffeadb on #b43605, and a good pill keeps the mint it had, because green means yes whatever
// the brand is.
const day = {
  primary: "#BB3D0B",
  navy: "#110E0C",
  electric: "#FF9A50",
  ice: "#FFEADB",
  white: "#FFFFFF",
  surface: "#FFFFFF",
  background: "#FFF2E3",
  text: "#29211D",
  muted: "#5F4E48",
  success: "#007455",
  warning: "#8A4A06",
  error: "#B82C40",
  line: "rgba(125,99,89,0.17)",
  glass: "rgba(255,253,251,0.74)",
  glassBorder: "rgba(255,255,255,0.94)",
  deep: "#110E0C",
  onDeep: "#FFE4D2",
  overlay: "rgba(17,14,12,0.38)",
  // The home hero, measured: a warm wash with the brand burning through at the lower right,
  // where the illustration stands.
  headerFrom: "#FFF9ED",
  headerTo: "#FFA551",
  pageFrom: "#FFF9EF",
  pageTo: "#FFDECB",
  cardFrom: "rgba(255,255,255,0.93)",
  cardTo: "rgba(255,255,255,0.66)",
  btnFrom: "#FF8319",
  btnTo: "#CE3500",
  dangerFrom: "#D23051",
  dangerTo: "#A0082B",
  star: "#F5A623",
  successSoft: "#C7FAE9",
  warnSoft: "#FFEEDA",
  glassFill: "rgba(255,253,251,0.74)",
  glassDeep: "#FFFFFF",
  glassEdge: "rgba(255,255,255,0.94)",
  glassSheen: "rgba(255,255,255,0.95)",
  // `top*` is the sheet the content sits on: the design's `.content`, a 158deg wash with a warm
  // radial in its upper right and the faintest lift where it meets the header.
  topFrom: "#FFF9EF",
  topTo: "#FFF6E9",
  topInk: "#29211D",
  topRule: "rgba(66,52,46,0.125)",
  topWash: "rgba(255,255,255,0.55)",
  hubFill: "rgba(255,255,255,0.86)",
  hubEdge: "rgba(255,255,255,0.93)",
  hubInk: "#B63805",
  liveFrom: "#130F0D",
  liveTo: "#833314",
  liveEdge: "rgba(253,194,139,0.40)",
  liveInk: "#FFE4D2",
  liveAccent: "#FF9A50",
  liveMint: "#FF9A50",
  // Seats a driver keeps for women: a colour of its own, so the seat map does not rely on the
  // rider reading a caption to tell them apart. It stays pink rather than going warm with the
  // rest -- against an orange brand, a warm women's seat would stop being a distinct colour.
  women: "#C23E8F",
  womenSoft: "#FBE4F2",
};

// The design's `.night`: page radial(ellipse at top right,#833314,#130f0d 50%), sheet
// linear-gradient(145deg,#352a25f5,#171210fa 80%), nav #2b211df0 on #715649 with #ad3c03 for the
// tab in hand. Warm all the way down -- it is the same product after dark, not a different one.
const night: typeof day = {
  ...day,
  primary: "#FF9A50", navy: "#FFFFFF", electric: "#FFB877", ice: "#3D302B",
  surface: "#241C19", background: "#130F0D", text: "#FFF5EB", muted: "#C7B0A4",
  success: "#7FE3C2", warning: "#FFCC88", error: "#FF9BAD", line: "#50403A",
  glass: "rgba(36,28,25,0.86)", glassBorder: "#6B544A", deep: "#0B0908", onDeep: "#FFE4D2",
  overlay: "rgba(11,9,8,0.66)", headerFrom: "#130F0D", headerTo: "#833314",
  pageFrom: "#201916", pageTo: "#130F0D",
  cardFrom: "rgba(53,42,37,0.96)", cardTo: "rgba(23,18,16,0.98)",
  btnFrom: "#FF8319", btnTo: "#AD3C03",
  successSoft: "#0B3D37", warnSoft: "#392815",
  glassFill: "rgba(43,33,29,0.94)", glassDeep: "#241C19", glassEdge: "#715649",
  glassSheen: "#3D302B",
  topFrom: "#352A25", topTo: "#171210", topInk: "#FFF5EB", topRule: "rgba(255,228,210,0.14)",
  topWash: "rgba(255,255,255,0.06)",
  hubFill: "rgba(255,255,255,0.14)", hubEdge: "rgba(255,255,255,0.28)", hubInk: "#FFFFFF",
  liveFrom: "#130F0D", liveTo: "#833314", women: "#FF8AC9", womenSoft: "#49204B",
};


export const PALETTES: Record<ThemeName, typeof day> = { day, night };

/**
 * The Sangardak stays screens, which the design file gives a system of their own.
 *
 * It is not the taxi system in another colour. Its card is a flat frosted panel rather than the
 * taxi's four-stop wash, its corner is 22 rather than 25, its shadow is one soft drop rather
 * than `--lift`'s four layers, and the page under it runs pale the whole way instead of starting
 * near-black. Its type is set a shade tighter again (-0.45). Measured from the file, not matched
 * by eye:
 *
 *   main            linear-gradient(138deg,#f4fcff,#cee2ff 52%,#eff9ff)   ink #071b45
 *   .stBanner       linear-gradient(115deg,#01113e,#004bd2)   padding 52px 20px 10px
 *   .stCard         #f7fbffed  r22  border 1px #fff  0 7px 15px #13499...  inset 0 2px 4px #fff
 *   .stResult       linear-gradient(133deg,#fffffffa,#ffffff96 62%,#e7f6ffc9)  r22
 *   .stRoomBody     linear-gradient(143deg,#fff,#d4e8ff 53%,#eef8ff)  r34 top  0 -3px 18px
 *   .stCircle       #ffffff28  border #ffffff77  inset 0 1px 5px #ffffff4a  blur 14  39px
 *   .stLike         linear-gradient(130deg,#fff,#d6eeffed)  ink #0e45ce
 *   .stAmenities>div linear-gradient(142deg,#fff,#edf6ff)  r15  0 4px 9px #1047a61c
 *   .stOption       r19  border 2px  picked #115cff  tick #0f50ef 23px
 *   .stGreen        #c4f7e7 on #006347  r17
 */
export interface StaySurface {
  pageFrom: string; pageMid: string; pageTo: string;
  ink: string; sub: string; link: string;
  bannerFrom: string; bannerTo: string;
  card: string; cardEdge: string; cardShadow: string;
  resultFrom: string; resultMid: string; resultTo: string;
  bodyFrom: string; bodyMid: string; bodyTo: string;
  circle: string; circleEdge: string;
  likeFrom: string; likeTo: string; likeInk: string;
  amenityFrom: string; amenityTo: string;
  picked: string; tick: string;
  greenFill: string; greenInk: string;
  divider: string;
}

// The Sangardak screens in the Yölçi system. The banner goes to the design's night pair, which
// is the one place the warm palette goes properly dark, and the mint of "free cancellation"
// stays mint: it has to read as "yes" next to an orange brand, not as more of the brand.
const stayDay: StaySurface = {
  pageFrom: "#FFF9EF", pageMid: "#FFDECB", pageTo: "#FFF6E9",
  ink: "#29211D", sub: "#5F4E48", link: "#BB3D0B",
  bannerFrom: "#130F0D", bannerTo: "#833314",
  card: "rgba(255,253,251,0.93)", cardEdge: "#FFFFFF",
  cardShadow: "0 7px 18px rgba(143,64,13,0.09), inset 0 2px 2px #FFFFFF",
  resultFrom: "rgba(255,255,255,0.98)", resultMid: "rgba(255,255,255,0.62)", resultTo: "rgba(255,240,226,0.79)",
  bodyFrom: "#FFFFFF", bodyMid: "#FFE4CE", bodyTo: "#FFF6E9",
  circle: "rgba(255,255,255,0.157)", circleEdge: "rgba(255,255,255,0.467)",
  likeFrom: "#FFFFFF", likeTo: "rgba(255,228,203,0.93)", likeInk: "#B63805",
  amenityFrom: "#FFFFFF", amenityTo: "#FFF2E7",
  picked: "#EC4B00", tick: "#CE3500",
  greenFill: "#C7FAE9", greenInk: "#006347",
  divider: "rgba(66,52,46,0.125)",
};

// Night. The sheet stops being a bright panel and becomes a lifted dark one, so the page behind
// it has to go darker still or the two merge into one slab.
const stayNight: StaySurface = {
  ...stayDay, pageFrom: night.pageFrom, pageMid: night.surface, pageTo: night.pageTo,
  ink: night.text, sub: night.muted, link: night.primary, card: night.surface,
  cardEdge: night.line, cardShadow: "0 7px 15px #00000030",
  resultFrom: night.cardFrom, resultMid: night.surface, resultTo: night.cardTo,
  bodyFrom: night.pageFrom, bodyMid: night.surface, bodyTo: night.pageTo,
  amenityFrom: night.cardFrom, amenityTo: night.cardTo, picked: night.primary,
  greenFill: night.successSoft, greenInk: night.success, divider: night.line,
};


const STAYS: Record<ThemeName, StaySurface> = { day: stayDay, night: stayNight };

/** The stays palette, mutated in place alongside `color` so imports stay live. */
export const stay: StaySurface = { ...stayDay };

/**
 * The driver side, which the design file gives a system of its own -- the second of its three.
 *
 * It is not the passenger system recoloured. Its card is a two-stop wash on a lighter shadow
 * (`--edge`, three layers) where the passenger's is four stops on `--lift` (four layers); its
 * corner is 24 against 25; its button is a 166deg ramp at radius 30 and 55 tall against a
 * 172deg ramp at 28 and 56; its type runs a size smaller throughout (b 15.5 not 16, small 13
 * not 14) because a driver reads this at arm's length on a cradle, with more on screen at once.
 * Measured from the file with getComputedStyle, not matched by eye:
 *
 *   main     radial(ellipse 93% 22%, #16c6ff, transparent 38%)
 *            + linear(145deg,#010925,#092bae 32%,#124bff 50%,#a3ceff)
 *   .sheet   linear(149deg,#e6f2fff5,#f7fbfff5 33%,#d2e6fff5 75%,#f7fcff)  r36 top
 *   .card    linear(123deg,#ffffffee,#ffffff83)  r24  #fff
 *            0 6px 20px #274d9712, inset 0 2px 3px #fff, inset 0 -2px 4px #89c0ff29
 *   .line    min-height 64  gap 11  pad 11 0   divider #173a6420
 *   .ic      38  r14  #e2efff on #0847db
 *   .btn     linear(166deg,#398aff,#154ffb 50%,#082dc0)  r30  h55  border #4999ff
 *   .note    #f8fcff81  r17  #fff  ink #425a7c
 *   .tag     good #c7fae9/#00654d   warn #ffe9c6/#794109   r24  13/700/-0.2
 *   .label   12/700/+1.4 uppercase #425a7c
 *   .bar     h9 r9 #e2efff   fill linear(90deg,#184bfd,#00d2fa)
 *   .amount  29/700/-1.3   em 16/700/-0.2
 *   .dark    radial(at 115% 25%,#00a3ed,transparent 54%) + linear(154deg,#031342,#114fff)
 */
export interface DriveSurface {
  pageFrom: string; pageMid: string; pageVivid: string; pageTo: string; pageGlow: string;
  sheetFrom: string; sheetMid: string; sheetTo: string;
  ink: string; sub: string; link: string; divider: string;
  cardFrom: string; cardTo: string; cardEdge: string; cardShadow: string;
  icFill: string; icInk: string;
  btnFrom: string; btnMid: string; btnTo: string; btnEdge: string; btnShadow: string;
  note: string;
  goodFill: string; goodInk: string; warnFill: string; warnInk: string;
  barTrack: string; barFrom: string; barTo: string;
  darkFrom: string; darkTo: string; darkGlow: string; darkEdge: string;
}

// In Yölçi the driver is not a second colour system. The old design gave the driver a deep
// cobalt page against the passenger's white; this one puts both on the same warm wash and
// separates them by density instead -- the driver's card is tighter (r24, 15 padding, -0.4
// tracking against the passenger's r26, 19, -0.35) and its chips are squared rather than round.
// A driver glancing at a phone on a dashboard needs rows close together, not a different hue.
//
// Measured:
//   page   linear-gradient(#ffbf84 12%,#ffbd88 27%,#fff2e3 64%,#ffe4ce)   ink #231711
//   sheet  radial(at 109% 35%,#ffc78566,transparent 68%),
//          linear-gradient(158deg,#fff9ef 6%,#ffdecb 70%,#fff6e9)   padding 15px 18px 0
//   .ic    38x38 r14 linear-gradient(140deg,#fff,#ffe4cb) ink #b63805
//   .tag   #ffeadb on #b43605 r24 13/700/-0.2   .good #c7fae9 on #00654d
//   .line  min-height 64, gap 11, padding 11px 0   .rule 1px rgba(66,52,46,.125)
const driveDay: DriveSurface = {
  pageFrom: "#FFBF84", pageMid: "#FFBD88", pageVivid: "#FFA551", pageTo: "#FFE4CE", pageGlow: "#FF6700",
  sheetFrom: "#FFF9EF", sheetMid: "#FFDECB", sheetTo: "#FFF6E9",
  ink: "#231711", sub: "#6A544A", link: "#B63805", divider: "rgba(66,52,46,0.125)",
  cardFrom: "#FFFFFF", cardTo: "rgba(255,251,242,0.65)", cardEdge: "#FFFFFF",
  cardShadow:
    "0 7px 18px rgba(143,64,13,0.09), inset 0 2px 2px #FFFFFF, inset 1px -2px 4px rgba(255,222,195,0.24)",
  icFill: "#FFE4CB", icInk: "#B63805",
  btnFrom: "#FF8319", btnMid: "#EC4B00", btnTo: "#CE3500", btnEdge: "#FA681E",
  btnShadow:
    "inset 0 2px 3px rgba(255,215,155,0.61), inset 0 -2px 3px rgba(154,49,5,0.18), " +
    "0 6px 14px rgba(230,81,0,0.17)",
  note: "rgba(255,251,246,0.506)",
  goodFill: "#C7FAE9", goodInk: "#00654D", warnFill: "#FFE9C6", warnInk: "#794109",
  barTrack: "#FFE4CB", barFrom: "#EC4B00", barTo: "#FFA551",
  darkFrom: "#130F0D", darkTo: "#833314", darkGlow: "#FF6700", darkEdge: "rgba(253,194,139,0.5)",
};

// Night, from the design's own block: page radial(ellipse at top right,#833314,#130f0d 50%),
// sheet linear-gradient(145deg,#352a25f5,#171210fa 80%). The sheet drops below the page so the
// two do not read as one slab.
const driveNight: DriveSurface = {
  pageFrom: "#130F0D", pageMid: "#1E1512", pageVivid: "#833314", pageTo: "#241C19", pageGlow: "#C25413",
  sheetFrom: "#352A25", sheetMid: "#2A211D", sheetTo: "#171210",
  ink: "#FFF5EB", sub: "#C7B0A4", link: "#FF9A50", divider: "rgba(255,228,210,0.16)",
  cardFrom: "rgba(61,48,43,0.88)", cardTo: "rgba(32,25,22,0.72)", cardEdge: "rgba(255,228,210,0.18)",
  cardShadow:
    "0 6px 20px rgba(0,0,0,0.45), inset 0 2px 3px rgba(255,228,210,0.10), " +
    "inset 0 -2px 4px rgba(0,0,0,0.30)",
  icFill: "rgba(255,154,80,0.16)", icInk: "#FF9A50",
  btnFrom: "#FF8319", btnMid: "#EC4B00", btnTo: "#AD3C03", btnEdge: "#FA681E",
  btnShadow:
    "inset 0 2px 4px rgba(255,215,155,0.5), inset 0 -3px 4px rgba(90,28,2,0.6), 0 6px 13px rgba(0,0,0,0.4)",
  note: "rgba(43,33,29,0.6)",
  goodFill: "#0B3D37", goodInk: "#7FE3C2", warnFill: "#392815", warnInk: "#FFCC88",
  barTrack: "rgba(255,154,80,0.18)", barFrom: "#EC4B00", barTo: "#FF9A50",
  darkFrom: "#0B0908", darkTo: "#833314", darkGlow: "#C25413", darkEdge: "rgba(253,194,139,0.5)",
};


const DRIVES: Record<ThemeName, DriveSurface> = { day: driveDay, night: driveNight };

/** The driver palette, mutated in place alongside `color` so imports stay live. */
export const drive: DriveSurface = { ...driveDay };


/** The active palette (mutated in place by applyTheme, so existing imports see the change). */
export const color: typeof day = { ...day };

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

let current: ThemeName = "day";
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
  Object.assign(stay, STAYS[name]);
  Object.assign(drive, DRIVES[name]);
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
// The design's --lift, copied: 0 10px 26px #84300f20, 0 2px 5px #7d280712,
// inset 1.5px 2px 3px #ffffffee, inset -2px -3px 6px #fee1c652
export const LIFT =
  "0 10px 26px rgba(132,48,15,0.125), 0 2px 5px rgba(125,40,7,0.07), " +
  "inset 1.5px 2px 3px rgba(255,255,255,0.93), inset -2px -3px 6px rgba(254,225,198,0.32)";

// The design's --buttonshadow: inset 0 1.6px 3px #fee3c9ba, inset 0 -2px 2px #7e240150,
// 0 6px 13px #f5550b3b, 0 1px 3px #b33f111c
export const BUTTON_SHADOW =
  "inset 0 1.6px 3px rgba(254,227,201,0.73), inset 0 -2px 2px rgba(126,36,1,0.31), " +
  "0 6px 13px rgba(245,85,11,0.23), 0 1px 3px rgba(179,63,17,0.11)";

export const shadow = Platform.select({
  ios: { shadowColor: "#103D90", shadowOpacity: 0.13, shadowRadius: 26, shadowOffset: { width: 0, height: 10 } },
  android: { elevation: 4 },
  default: { boxShadow: LIFT },
}) as object;

/** Minimum touch target (accessibility). */
export const touch = 48;
