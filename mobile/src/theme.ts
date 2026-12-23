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
/** Blur strength.
 *
 *  The design asks for `backdrop-filter: blur(17px) saturate(125%)`, and expo-blur on web turns
 *  an intensity into a pixel radius of intensity/5 -- so 85 is the design's 17px exactly. On a
 *  phone the same number is a strong frost, which is what a card this translucent needs: the
 *  fill no longer hides what is behind it, so the blur has to.
 *
 *  It is still the most expensive thing a cheap Android GPU is asked to draw, which is why blur
 *  goes on surfaces and never on the rows inside them.
 */
export const BLUR = 85;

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
  headerMid: "#FFDFBA",
  headerTo: "#FFA551",
  // The veil over the home scene, so the wordmark and the greeting keep their contrast wherever
  // the picture happens to be light -- or, after dark, wherever it happens to be bright.
  heroVeil: "#FFF9EDE6",
  heroVeilSoft: "#FFF4E3A6",
  // The design's inner page, which every screen with a title sits on directly:
  //   radial(at 110% 38%, #ffc07880, transparent 56%), radial(at 5% 84%, #ffae815c, transparent 57%),
  //   linear-gradient(154deg, #fff9f1, #ffeddb 45%, #fff8ef 97%)
  pageFrom: "#FFF9F1",
  pageMid: "#FFEDDB",
  pageTo: "#FFF8EF",
  // Glass, not white paper. The fill is low enough that the page, the photograph or the map
  // behind a card is visibly diffused through it; what keeps the card readable at that opacity
  // is the lit edge and the drop below it, not the fill.
  cardFrom: "rgba(255,255,255,0.72)",
  cardTo: "rgba(255,251,246,0.40)",
  btnFrom: "#FF8319",
  btnTo: "#CE3500",
  dangerFrom: "#D23051",
  dangerTo: "#A0082B",
  star: "#F5A623",
  successSoft: "#C7FAE9",
  warnInk: "#8A5A00",
  warnSoft: "#FFEEDA",
  glassFill: "rgba(255,252,248,0.54)",
  glassDeep: "rgba(255,252,248,0.88)",
  glassEdge: "rgba(255,255,255,0.86)",
  glassSheen: "rgba(255,255,255,0.92)",
  // A button is a smaller pane than a card and is read at a glance, so it is frosted thinner:
  // you can see the page move behind it, which is the whole point of the material. The rim is
  // near-white and does the work the fill no longer does.
  btnGlass: "rgba(255,253,250,0.42)",
  btnGlassTo: "rgba(255,248,240,0.24)",
  btnRim: "rgba(255,255,255,0.88)",
  // The bottom bar's own two: the hairline round it, and the ring that lifts the raised middle
  // button clear of it. Both were written as literals and so stayed the day's colours at night,
  // where a pure-white line round the bar and a cream ring round the button are the brightest
  // things on a charcoal screen.
  barRim: "rgba(255,255,255,0.92)",
  barRing: "#FFF0E2",
  sheetRim: "#FFFFFF",
  // The sunset ramp, as the palette card gives it: EA6113, F88F22, FBB931, FFE3B3. The filled
  // button uses the first three and stops there. The fourth is too pale to carry white text --
  // about 1.7:1, where 4.5 is the floor -- so it belongs on a bar or a wash, not under a label.
  sunset1: "#EA6113", sunset2: "#F88F22", sunset3: "#FBB931", sunset4: "#FFE3B3",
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

// Night, as the Yölçi site has it -- the values are the site's own, not darkened day values:
//
//   page #141316   header/bar #201E20   card #292729   field #333034   pressed #503021
//   ink #FAF4EE    sub #C1B7AF          placeholder #B6ADA7
//   brand #FF9356  accent #FFA16B       button #FF9B4B -> #FF702A
//   good #83E8BD on #173E34   waiting #FFD07A on #483718
//   bad  #FFADB3 on #49272E   news    #A4CEFF on #223954   live #FFB080 on #503021
//
// Warm charcoal rather than brown: the greys carry a trace of red so the orange sits in them
// instead of on them, and the type is off-white (#FAF4EE), never pure white, which on a dark
// screen glares.
const night: typeof day = {
  ...day,
  primary: "#FF9356", navy: "#FAF4EE", electric: "#FFA16B", ice: "#503021",
  surface: "#292729", background: "#141316", text: "#FAF4EE", muted: "#C1B7AF",
  success: "#83E8BD", warning: "#FFD07A", error: "#FFADB3", line: "#3A373A",
  glass: "rgba(41,39,41,0.86)", glassBorder: "#413D41", deep: "#0E0D0F", onDeep: "#FAF4EE",
  overlay: "rgba(10,9,11,0.66)", headerFrom: "#201E20", headerMid: "#2A2325", headerTo: "#503021",
  heroVeil: "#201E20F2", heroVeilSoft: "#201E20B8",
  pageFrom: "#201E20", pageMid: "#1A181A", pageTo: "#141316",
  cardFrom: "rgba(50,47,50,0.70)", cardTo: "rgba(32,30,32,0.52)",
  btnFrom: "#FF9B4B", btnTo: "#FF702A",
  // Deleting an account has to look like deleting an account. The day pair goes muddy on
  // charcoal, so night keeps your error colours instead: #FFADB3 on #49272E.
  dangerFrom: "#8E2733", dangerTo: "#49272E",
  successSoft: "#173E34", warnSoft: "#483718",
  warnInk: "#FFD07A",
  glassFill: "rgba(41,39,41,0.58)", glassDeep: "rgba(41,39,41,0.90)",
  glassEdge: "rgba(255,228,210,0.20)", glassSheen: "rgba(255,228,210,0.16)",
  btnGlass: "rgba(62,58,62,0.52)", btnGlassTo: "rgba(41,39,41,0.34)",
  btnRim: "rgba(255,232,214,0.26)",
  barRim: "rgba(255,232,214,0.22)", barRing: "rgba(41,39,41,0.92)",
  sheetRim: "rgba(255,232,214,0.16)",
  sunset1: "#EA6113", sunset2: "#F88F22", sunset3: "#FBB931", sunset4: "#FFE3B3",
  topFrom: "#201E20", topTo: "#141316", topInk: "#FAF4EE", topRule: "rgba(250,244,238,0.12)",
  topWash: "rgba(255,255,255,0.05)",
  hubFill: "#333034", hubEdge: "#413D41", hubInk: "#FFA16B",
  liveFrom: "#141316", liveTo: "#503021", liveEdge: "rgba(255,176,128,0.40)",
  liveInk: "#FAF4EE", liveAccent: "#FFB080", liveMint: "#FFB080",
  women: "#FF8AC9", womenSoft: "#49202E",
};

/** The one grey that is neither card nor page: what you type into. */
export const NIGHT_FIELD = "#333034";
/** What a row looks like while your finger is on it. */
export const NIGHT_PRESSED = "#503021";
/** A piece of news, which the warm palette has no colour of its own for. */
export const NIGHT_NEWS = { ink: "#A4CEFF", fill: "#223954" };


export const PALETTES: Record<ThemeName, typeof day> = { day, night };

/**
 * The Sangardak stays screens, which the design file gives a system of their own.
 *
 * It is not the taxi system in another colour. Its card is a flat frosted panel rather than the
 * taxi's four-stop wash, its corner is 22 rather than 25, its shadow is one soft drop rather
 * than `--lift`'s four layers, and the page under it runs pale the whole way instead of starting
 * near-black. Its type is set a shade tighter again (-0.45).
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
  // Measured: the banner is a flat #301611 with the Sangardak photograph over it, and the card
  // and the result share one glass -- linear-gradient(142deg,#ffffffed,#ffffffa8) at r22 with
  // the lift's three layers.
  bannerFrom: "#301611", bannerTo: "#1C0D09",
  card: "rgba(255,255,255,0.93)", cardEdge: "#FFFFFF",
  cardShadow:
    "0 7px 18px rgba(143,64,13,0.09), inset 0 2px 2px #FFFFFF, inset 1px -2px 4px rgba(255,222,195,0.24)",
  resultFrom: "rgba(255,255,255,0.93)", resultMid: "rgba(255,255,255,0.79)", resultTo: "rgba(255,255,255,0.66)",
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
  // The four stops are the design's own, at its own positions: #ffbf84 12%, #ffbd88 27%,
  // #fff2e3 64%, #ffe4ce. The third one is nearly white, which is what keeps the page from
  // reading as a slab of orange behind everything.
  pageFrom: "#FFBF84", pageMid: "#FFBD88", pageVivid: "#FFF2E3", pageTo: "#FFE4CE",
  pageGlow: "rgba(255,103,0,0.30)",
  sheetFrom: "#FFF9EF", sheetMid: "#FFDECB", sheetTo: "#FFF6E9",
  ink: "#231711", sub: "#6A544A", link: "#B63805", divider: "rgba(66,52,46,0.125)",
  cardFrom: "rgba(255,255,255,0.74)", cardTo: "rgba(255,251,242,0.40)", cardEdge: "rgba(255,255,255,0.88)",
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

// Night, on the same charcoal as everything else: page #141316, the bar and the header #201E20,
// a card #292729, what you type into #333034, and #503021 under your finger. The driver's night
// is not a darker version of the driver's day -- both sides share one night, because at 5am the
// difference between the two sides is what the screen says, not what colour it is.
const driveNight: DriveSurface = {
  pageFrom: "#201E20", pageMid: "#1A181A", pageVivid: "#171517", pageTo: "#141316",
  pageGlow: "rgba(255,147,86,0.16)",
  sheetFrom: "#201E20", sheetMid: "#1A181A", sheetTo: "#141316",
  ink: "#FAF4EE", sub: "#C1B7AF", link: "#FFA16B", divider: "#3A373A",
  cardFrom: "rgba(50,47,50,0.70)", cardTo: "rgba(32,30,32,0.50)", cardEdge: "rgba(255,228,210,0.20)",
  cardShadow:
    "0 6px 20px rgba(0,0,0,0.45), inset 0 2px 3px rgba(250,244,238,0.06), " +
    "inset 0 -2px 4px rgba(0,0,0,0.30)",
  icFill: "#333034", icInk: "#FFA16B",
  btnFrom: "#FF9B4B", btnMid: "#FF8238", btnTo: "#FF702A", btnEdge: "#FFA16B",
  btnShadow:
    "inset 0 2px 4px rgba(255,209,172,0.45), inset 0 -3px 4px rgba(120,45,8,0.5), " +
    "0 6px 13px rgba(0,0,0,0.4)",
  note: "#333034",
  goodFill: "#173E34", goodInk: "#83E8BD", warnFill: "#483718", warnInk: "#FFD07A",
  barTrack: "#333034", barFrom: "#FF702A", barTo: "#FFA16B",
  darkFrom: "#141316", darkTo: "#503021", darkGlow: "#FF9356", darkEdge: "rgba(255,176,128,0.5)",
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
  sm: 10, md: 12, lg: 18, xl: 18, btn: 28, bar: 37, sheet: 40, pill: 999,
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
  "0 10px 26px rgba(132,48,15,0.16), 0 2px 5px rgba(125,40,7,0.09), " +
  "inset 1.5px 2px 3px rgba(255,255,255,0.93), inset -2px -3px 6px rgba(254,225,198,0.32)";

// The design's --buttonshadow: inset 0 1.6px 3px #fee3c9ba, inset 0 -2px 2px #7e240150,
// 0 6px 13px #f5550b3b, 0 1px 3px #b33f111c
export const BUTTON_SHADOW =
  "inset 0 1.6px 3px rgba(254,227,201,0.73), inset 0 -2px 2px rgba(126,36,1,0.31), " +
  "0 6px 13px rgba(245,85,11,0.23), 0 1px 3px rgba(179,63,17,0.11)";

/**
 * The glass button, as the reference sheets draw it.
 *
 * Three things make a pane of glass out of a rectangle, and only one of them is the fill:
 *
 *   the rim    a hairline of near-white all the way round, which is the lit edge of a piece
 *              with thickness. It is the single most important part: a translucent fill with
 *              no rim is a smudge, and a rim with no fill still reads as glass.
 *   the drop   a wide, soft shadow sitting below the button rather than around it, so the
 *              piece looks lifted off the page instead of printed on it.
 *   the inside a bright inset along the top and a faint dark one along the bottom. That pair
 *              is what curves the face; without it the button is a flat window.
 *
 * The fill itself is deliberately thin. These sit on gradients and photographs, and the point
 * of the material is that you can see what is behind it.
 */
export const GLASS_BUTTON_SHADOW =
  "inset 0 1.5px 2px rgba(255,255,255,0.95), inset 0 -1.5px 2px rgba(120,72,40,0.10), " +
  "0 8px 18px rgba(96,54,24,0.13), 0 2px 5px rgba(96,54,24,0.09)";

/**
 * The glass button's shadow for the palette in force.
 *
 * The first version of this picked between day and night by asking which surface the button was
 * on -- the driver's side got the night pair, the passenger's the day pair. That is the wrong
 * question: the passenger's side has a night palette too, and on it every glass button carried
 * a 0.95 white inset. Ask the palette, not the surface.
 */
export function glassButtonShadow(): string {
  return current === "night" ? GLASS_BUTTON_SHADOW_NIGHT : GLASS_BUTTON_SHADOW;
}

export const GLASS_BUTTON_SHADOW_NIGHT =
  "inset 0 1.5px 2px rgba(255,235,215,0.22), inset 0 -1.5px 2px rgba(0,0,0,0.30), " +
  "0 8px 18px rgba(0,0,0,0.38), 0 2px 5px rgba(0,0,0,0.26)";

// The night lift.
//
// The day lift ends in `inset 1.5px 2px 3px rgba(255,255,255,0.93)` -- a near-opaque white glow
// inside the top-left corner, which is right on paper and wrong on charcoal, where it is a pale
// smear in the corner of every card. Night keeps the same geometry and swaps what the light is
// made of: a thin warm inset instead of a white one, and black drops instead of brown.
export const LIFT_NIGHT =
  "0 10px 26px rgba(0,0,0,0.42), 0 2px 5px rgba(0,0,0,0.30), " +
  "inset 1.5px 2px 3px rgba(255,235,215,0.13), inset -2px -3px 6px rgba(0,0,0,0.22)";

/**
 * The lit inset that makes a surface look like it has a face.
 *
 * On paper it is white; on charcoal white is wrong, and not only because it is too bright. A
 * warm inset on a dark ground also reads far stronger per unit of alpha than the same figure
 * does on a light one, so night takes roughly a third of the strength asked for, in the
 * palette's own warm tint rather than in white.
 *
 * `strength` is the day figure, which is how these were all written before: a call site asking
 * for 0.31 still means "what 0.31 looked like in daylight".
 */
export function sheen(strength: number): string {
  return current === "night"
    ? `rgba(255,235,215,${(strength * 0.34).toFixed(3)})`
    : `rgba(255,255,255,${strength})`;
}

/**
 * A drop shadow's colour. The day palette drops a warm brown, which on charcoal is invisible at
 * best and a muddy halo at worst; night drops black, and harder, because a dark surface needs
 * more of it before the shape lifts at all.
 */
export function drop(strength: number): string {
  return current === "night"
    ? `rgba(0,0,0,${Math.min(1, strength * 2.2).toFixed(3)})`
    : `rgba(143,64,13,${strength})`;
}

/**
 * The lift for the palette in force.
 *
 * It is a function and not a constant on purpose: a constant is read once, at module load, and
 * every card in the app then carries the day's shadow for the rest of the session however many
 * times the theme is switched. Called from inside a `themedStyles` factory, this is rebuilt
 * with the rest of the sheet.
 */
export function lift(): string {
  return current === "night" ? LIFT_NIGHT : LIFT;
}

export function shadowOf(): object {
  return Platform.select({
    ios: {
      shadowColor: current === "night" ? "#000000" : "#84300F",
      shadowOpacity: current === "night" ? 0.42 : 0.13,
      shadowRadius: 26,
      shadowOffset: { width: 0, height: 10 },
    },
    android: { elevation: 4 },
    default: { boxShadow: lift() },
  }) as object;
}

/** @deprecated Frozen at the day palette; use `shadowOf()` inside a themed style factory. */
export const shadow = Platform.select({
  ios: { shadowColor: "#84300F", shadowOpacity: 0.13, shadowRadius: 26, shadowOffset: { width: 0, height: 10 } },
  android: { elevation: 4 },
  default: { boxShadow: LIFT },
}) as object;

/** Minimum touch target (accessibility). */
export const touch = 48;
