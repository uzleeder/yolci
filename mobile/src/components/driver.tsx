/**
 * The driver system, the second of the three the design file carries.
 *
 * It is not the passenger system recoloured, and the differences are not cosmetic. A driver
 * reads this at arm's length on a cradle, with the engine running, so the file sets its type a
 * size smaller and fits more on screen: a row title is 15.5 against the passenger's 16, a
 * caption 13 against 14, a list row 64 tall against 63 but with a 38 icon rather than 42. The
 * card sits on a lighter shadow (three layers, not four) so that a screen of eight cards does
 * not turn to soup, and the page behind it is a deep colour the sheet is lifted off.
 *
 * Measured from the design with getComputedStyle. The values live in `drive` in src/theme.ts.
 */
import type { ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { INTER } from "@/lib/typeface";
import { drive, themedStyles } from "@/theme";

/** The deep page a driver screen sits on, with the design's one bright corner. */
export function DrivePage() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={[drive.pageFrom, drive.pageMid, drive.pageVivid, drive.pageTo]}
        locations={[0.12, 0.27, 0.64, 1]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* The design's one lit corner, kept translucent: at full strength the brand orange stops
          being a highlight on the page and becomes a second page on top of it. */}
      <LinearGradient
        colors={[drive.pageGlow, "transparent"]}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.35, y: 0.55 }}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

/** `.sheet`: the light panel the driver's content lives in, lifted off the page by 36 corners. */
export function DriveSheet({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.sheet, style]}>
      <LinearGradient
        colors={[drive.sheetFrom, drive.sheetMid, drive.sheetTo, drive.sheetMid]}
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
 * `.card`, `.line`, `.btn` and `.note` are not here. They are the shared components in ui.tsx,
 * which switch to the driver's values when they are inside a `<Surface kind="drive">`, so that
 * there is one of each rather than two that drift apart. What remains below is the part of the
 * driver system that has no passenger counterpart.
 */

/** `.card.dark`: the one card per screen that carries a total, lit from its top-right corner. */
export function DriveDark({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.dark, style]}>
      <LinearGradient
        colors={[drive.darkFrom, drive.darkTo]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.95, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <LinearGradient
        colors={[drive.darkGlow, "transparent"]}
        start={{ x: 1.1, y: 0 }}
        end={{ x: 0.3, y: 0.7 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

/** `.tag`: a solid chip, mint for good news and amber for a caution. Never both on one row. */
export function DriveTag({ label, tone = "good" }: { label: string; tone?: "good" | "warn" }) {
  const good = tone === "good";
  return (
    <View style={[s.tag, { backgroundColor: good ? drive.goodFill : drive.warnFill }]}>
      <Text style={[s.tagText, { color: good ? drive.goodInk : drive.warnInk }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/** `.label`: the small uppercase heading above a group. */
export function DriveLabel({ children }: { children: ReactNode }) {
  return <Text style={s.label}>{children}</Text>;
}

/** `.bar`: 9 tall, filled left to right with the design's cyan-tipped ramp. */
export function DriveBar({ value, of }: { value: number; of: number }) {
  const share = of > 0 ? Math.max(0, Math.min(1, value / of)) : 0;
  return (
    <View style={s.bar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: of, now: value }}>
      <LinearGradient
        colors={[drive.barFrom, drive.barTo]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ width: `${share * 100}%`, height: "100%", borderRadius: 8 }}
      />
    </View>
  );
}

/** `.amount`: the one big number on a driver screen, with its unit kept small beside it. */
export function DriveAmount({ value, unit, tone = "ink" }: { value: string; unit?: string; tone?: "ink" | "onDark" }) {
  const col = tone === "onDark" ? "#FFFFFF" : drive.ink;
  return (
    <Text style={[s.amount, { color: col }]}>
      {value}
      {unit ? <Text style={[s.amountUnit, { color: col }]}>{` ${unit}`}</Text> : null}
    </Text>
  );
}

/** `.rule`: the hairline between two halves of a card. */
export function DriveRule() {
  return <View style={{ height: 1, backgroundColor: drive.divider }} />;
}

const s = themedStyles(() => ({
  sheet: {
    flex: 1,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    borderTopWidth: 1,
    borderTopColor: "#FFFFFF",
    overflow: "hidden",
    boxShadow: "inset 0 2px 4px rgba(255,255,255,0.27), 0 -8px 30px rgba(143,64,13,0.08)",
  },
  dark: { borderRadius: 18, borderWidth: 1, borderColor: drive.darkEdge, overflow: "hidden", padding: 17, gap: 6, boxShadow: "inset 1px 2px 4px rgba(255,215,155,0.38), 0 8px 22px rgba(126,36,1,0.19)" },
  tag: { borderRadius: 24, paddingHorizontal: 10, paddingVertical: 6, alignSelf: "flex-start" },
  tagText: { fontFamily: INTER.bold, fontSize: 13, fontWeight: "700", letterSpacing: -0.2, lineHeight: 16 },
  label: { fontFamily: INTER.bold, fontSize: 12, fontWeight: "700", color: drive.sub, letterSpacing: 1.4, lineHeight: 16, textTransform: "uppercase", paddingHorizontal: 3, paddingTop: 3 },
  bar: { height: 9, borderRadius: 9, backgroundColor: drive.barTrack, overflow: "hidden" },
  amount: { fontFamily: INTER.bold, fontSize: 29, fontWeight: "700", letterSpacing: -1.3, lineHeight: 32 },
  amountUnit: { fontFamily: INTER.bold, fontSize: 16, fontWeight: "700", letterSpacing: -0.2 },
}));
