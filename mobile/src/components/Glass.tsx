import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { BLUR, BLUR_TINT, color, currentTheme, radius, shadow } from "@/theme";

/**
 * The frosted surface every card, bar and sheet in TBOR is made of.
 *
 * Four layers, bottom to top: a real blur of whatever is behind; a milky fill that makes it read
 * as frosted instead of merely see-through, and keeps text legible over a photo or a map; a lit
 * strip along the top edge, which is what gives glass its thickness; and the content.
 *
 * `tone` chooses how solid it is. `card` is the everyday surface. `deep` is for anything sitting
 * over a photo, a map or the header, where the fill has to carry more of the contrast. `bar` is
 * for the bottom bar and sticky footers, which sit over moving content and so lean on the blur.
 *
 * Cost: a blur is redrawn every frame it moves, and on the cheap Android phones this is aimed at
 * that is the most expensive thing on the screen. So blur goes on surfaces, never on long lists
 * of rows — a list puts its rows inside one Glass, not one Glass per row.
 */
export type Tone = "card" | "deep" | "bar";

export function Glass({
  children,
  style,
  tone = "card",
  corner = radius.xl,
  sheen = true,
  lift = true,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: Tone;
  corner?: number;
  /** The lit top edge. Off for surfaces that butt up against something above them. */
  sheen?: boolean;
  /** The drop shadow. Off for a surface flush against the screen edge. */
  lift?: boolean;
}) {
  const fill = tone === "card" ? color.glassFill : tone === "deep" ? color.glassDeep : color.glassFill;
  return (
    <View style={[{ borderRadius: corner, overflow: "hidden", borderWidth: 1, borderColor: color.glassEdge }, lift && shadow, style]}>
      <BlurView
        intensity={tone === "bar" ? BLUR + 12 : BLUR}
        tint={BLUR_TINT[currentTheme()]}
        // On web expo-blur is a backdrop-filter, which needs something behind it to filter; the
        // fill below is what it blends with, so the two together are the surface.
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} pointerEvents="none" />
      {sheen && (
        <LinearGradient
          colors={[color.glassSheen, "transparent"]}
          style={{ position: "absolute", left: 0, right: 0, top: 0, height: 1.5 }}
          pointerEvents="none"
        />
      )}
      {children}
    </View>
  );
}

/**
 * The same frosting as `Glass`, but as a backdrop laid behind content that is already laid out.
 *
 * It clips itself to `corner` rather than asking its parent to clip, so the parent keeps its drop
 * shadow — on iOS, `overflow: "hidden"` and a shadow on one view cancel each other out. Being
 * absolutely positioned, it stays out of the parent's flex flow, so a card that lays its children
 * out in a row still does.
 */
export function GlassLayers({ tone = "card", corner = radius.xl, sheen = true }: { tone?: Tone; corner?: number; sheen?: boolean }) {
  // The design's `--glass`, a 128deg wash rather than one flat fill:
  //   linear-gradient(128deg, #ffffffef 0%, #fafdffbd 42%, #edf5ffa8 84%, #fff9)
  // and behind it `backdrop-filter: blur(17px) saturate(125%)`. The wash is what gives the pane
  // a direction -- bright where the light falls, cooler as it turns away -- which a single
  // translucent fill cannot do however carefully it is tuned.
  const deep = tone === "deep";
  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: corner, overflow: "hidden" }]} pointerEvents="none">
      <BlurView intensity={tone === "bar" ? BLUR + 12 : BLUR} tint={BLUR_TINT[currentTheme()]} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={deep ? [color.glassDeep, color.glassDeep] : [color.cardFrom, color.glassFill, color.cardTo, color.glassSheen]}
        locations={deep ? [0, 1] : [0, 0.42, 0.84, 1]}
        start={{ x: 0.12, y: 0 }}
        end={{ x: 0.88, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {sheen && (
        <LinearGradient colors={[color.glassSheen, "transparent"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: 1.5 }} />
      )}
    </View>
  );
}

/**
 * The sheet every inner screen's content sits in.
 *
 * The design does not put content straight on the page. The page is a colour -- a blue gradient
 * on the driver's side, a pale wash on the passenger's -- and over it sits `.sheet`:
 *
 *   background: var(--base); border-top: 1px solid var(--border);
 *   box-shadow: inset 0 2px 4px #ffffff45, 0 -8px 30px #102f9614;
 *   border-radius: 36px 36px 0 0; padding: 22px 18px 0;
 *
 * It runs from under the header to the bottom of the screen, and its two rounded top corners
 * are the single most recognisable thing about these screens: they are what makes the header
 * read as sky and the content as a card drawn up over it.
 */
export function Sheet({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flex: 1, borderTopLeftRadius: 36, borderTopRightRadius: 36, overflow: "hidden", borderTopWidth: 1, borderTopColor: color.glassEdge, boxShadow: "inset 0 2px 4px rgba(255,255,255,0.27), 0 -8px 30px rgba(16,47,150,0.08)" }, style]}>
      <LinearGradient
        // `--base: linear-gradient(149deg,#e6f2fff5,#f7fbfff5 33%,#d2e6fff5 75%,#f7fcff)` -- a
        // sheet that is almost white, tinted just enough to tell it from the cards on it.
        colors={[color.ice, color.white, color.ice, color.white]}
        locations={[0, 0.33, 0.75, 1]}
        start={{ x: 0.12, y: 0 }}
        end={{ x: 0.88, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

/**
 * The page behind the glass, as the design builds it: a flat `--bg` with one wash at the top.
 *
 * The design does not tint the whole page. `main` is a flat `#f4f7fc`, and the only gradient is
 * `.content:before` -- a 222px sheet with 40px top corners, a white hairline along its top edge
 * and an inset white glow, washed 128deg from `#f9fcff` to `#c8e1ff`. That sheet is what makes
 * the content read as lifted off the page, and running the gradient the whole way down instead
 * (which is what this used to do) loses the lift and tints every screen far bluer than the
 * design ever does.
 */
export function PageBackground({ sheet = true }: { sheet?: boolean }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* The page itself is a colour in the design, not a tint:
            radial-gradient(ellipse at 93% 22%, #16c6ff, transparent 38%),
            linear-gradient(145deg, #010925, #092bae 32%, #124bff 50%, #a3ceff)
          It shows above the sheet and along the edges, which is what gives these screens their
          sky. A flat background there loses the depth the sheet is cut out of. */}
      <LinearGradient
        colors={[color.headerFrom, color.headerTo, color.btnFrom, color.pageTo]}
        locations={[0, 0.32, 0.5, 1]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {sheet && (
        <View style={{ position: "absolute", left: 0, right: 0, top: -10, height: 222, borderTopLeftRadius: radius.sheet, borderTopRightRadius: 44, overflow: "hidden", borderTopWidth: 1, borderTopColor: color.white }}>
          <LinearGradient
            colors={[color.pageFrom, color.pageTo]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.62, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
      )}
    </View>
  );
}

/** The navy-to-blue wash the boards put behind every header. */
export function HeaderBackground({ height }: { height?: number }) {
  return (
    <LinearGradient
      colors={[color.headerFrom, color.headerTo]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ position: "absolute", left: 0, right: 0, top: 0 }, height ? { height } : StyleSheet.absoluteFill]}
      pointerEvents="none"
    />
  );
}

/**
 * Whether real blur is doing anything here. Android below 12 renders expo-blur as a plain
 * translucent view, so the fill is all there is: callers that put glass over a photo should use
 * `deep` there rather than trust the blur.
 */
export const blurIsReal = Platform.OS !== "android" || (Platform.Version as number) >= 31;
