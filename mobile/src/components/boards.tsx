import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Platform, Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassLayers } from "@/components/Glass";
import { BrandMark, DistrictMark, Hub, goBack, type IconName } from "@/components/ui";
import { color, radius, shadow, space } from "@/theme";
import { HeaderWash } from "@/components/HeaderWash";
import { INTER } from "@/lib/typeface";

/**
 * The pieces every screen in the TGo 3.0 boards is built from.
 *
 * The boards repeat a small vocabulary: a navy-to-blue header with the back button on the left and
 * the logo on the right; one big frosted sheet holding the content; soft status chips; the route
 * timeline; and a gradient pill button pinned to the bottom over a frosted footer. Building those
 * once here is what makes forty-two screens look like one app, and it is why converting a screen
 * is mostly deleting its old chrome.
 */

/**
 * The header every screen but Home wears, built from option A of the headers board: a pale sky
 * instead of a navy band, dark ink, and controls made of white glass. The hairline under the tool
 * row is what separates it from the page, so the header does not need a colour to be a header.
 *
 * At night it stays dark -- the palette decides -- because a pale header would be a lamp in a
 * dark room, and the design's own night palette does the same.
 */
export function BoardHeader({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top, overflow: "hidden" }}>
      <HeaderWash />
      <View
        style={{
          flexDirection: "row", alignItems: "center", height: 72, paddingHorizontal: 18, paddingBottom: 10, gap: 9,
          backgroundColor: color.topWash, borderBottomWidth: 1, borderBottomColor: color.topRule,
        }}
      >
        <Hub icon="arrow-back" onPress={onBack ?? goBack} accessibilityLabel="Back" />
        <DistrictMark width={62} />
        <Text numberOfLines={1} accessibilityRole="header" style={{ fontFamily: INTER.bold, flex: 1, textAlign: "center", color: color.topInk, fontSize: 19, fontWeight: "800", letterSpacing: -0.6 }}>
          {title}
        </Text>
        <View style={{ minWidth: 44, alignItems: "flex-end" }}>{right}</View>
      </View>
    </View>
  );
}

/**
 * The live-trip card option C puts in the header: what is happening right now, said once, where
 * the eye lands first.
 *
 * It stays deep blue whatever the header behind it is. A trip in progress is the one thing on the
 * screen that should not be quiet, and on the pale header of option A the contrast is the point.
 * The dot beside the status glows, which is the only thing on these screens that says "now".
 */
export function TripStatus({
  tag,
  title,
  detail,
  icon = "navigate",
  onPress,
}: {
  tag: string;
  title: string;
  detail?: string;
  icon?: IconName;
  onPress?: () => void;
}) {
  const body = (
    <LinearGradient
      colors={[color.liveFrom, color.liveTo]}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 0.9, y: 1 }}
      style={{
        flexDirection: "row", alignItems: "center", gap: 11, minHeight: 100, padding: 15,
        marginHorizontal: 16, marginVertical: 6, borderRadius: 26,
        borderWidth: 1, borderColor: color.liveEdge,
        boxShadow: "inset 0 2px 3px rgba(255,255,255,0.31), 0 4px 13px rgba(3,16,59,0.18)",
      }}
    >
      <View
        style={{
          width: 45, height: 45, borderRadius: 23, alignItems: "center", justifyContent: "center",
          borderWidth: 1, borderColor: "rgba(42,218,249,0.61)", backgroundColor: "rgba(6,39,94,0.54)",
        }}
      >
        <Ionicons name={icon} size={20} color={color.liveAccent} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color.liveMint, boxShadow: `0 0 9px ${color.liveMint}` }} />
          <Text numberOfLines={1} style={{ fontFamily: INTER.bold, fontSize: 10.5, fontWeight: "700", letterSpacing: 1.1, color: "#9CFEF3", textTransform: "uppercase" }}>
            {tag}
          </Text>
        </View>
        <Text numberOfLines={1} style={{ fontFamily: INTER.bold, fontSize: 19, fontWeight: "700", letterSpacing: -0.7, color: "#FFFFFF", marginTop: 4, marginBottom: 2 }}>
          {title}
        </Text>
        {detail ? (
          <Text numberOfLines={1} style={{ fontFamily: INTER.regular, fontSize: 13, letterSpacing: -0.2, color: color.liveInk }}>
            {detail}
          </Text>
        ) : null}
      </View>
      {onPress ? (
        <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "#D8F8FF" }}>
          <Ionicons name="chevron-forward" size={19} color="#063080" />
        </View>
      ) : null}
    </LinearGradient>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`${tag}: ${title}`} onPress={onPress}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

/** The big frosted sheet the boards hang content on, tucked up under the header. */
export function Sheet({ children, style, tone = "card" }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: "card" | "deep" }) {
  return (
    <View style={[{ borderTopLeftRadius: 30, borderTopRightRadius: 30, borderRadius: radius.xl, padding: space.lg, gap: space.lg, marginTop: -18, borderWidth: 1, borderColor: color.glassEdge, overflow: "visible" }, style]}>
      <GlassLayers tone={tone} corner={radius.xl} />
      {children}
    </View>
  );
}

/** The gradient pill the boards use for the one action a screen is for. */
export function BoardButton({
  label,
  onPress,
  icon,
  tone = "primary",
  disabled,
  busy,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  tone?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  busy?: boolean;
}) {
  const ghost = tone === "ghost";
  const colors: [string, string] =
    tone === "danger" ? [color.dangerFrom, color.dangerTo] : [color.btnFrom, color.btnTo];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [{ borderRadius: radius.pill, overflow: "hidden", opacity: disabled ? 0.45 : pressed ? 0.9 : 1 }, !ghost && shadow]}
    >
      {ghost ? (
        <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius.pill, borderWidth: 1, borderColor: color.glassEdge, overflow: "hidden" }}>
          <GlassLayers corner={radius.pill} sheen={false} />
        </View>
      ) : (
        <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
      )}
      <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, paddingHorizontal: space.xl }}>
        {icon && <Ionicons name={icon} size={18} color={ghost ? color.primary : "#FFFFFF"} />}
        <Text style={{ fontFamily: INTER.bold, color: ghost ? color.primary : "#FFFFFF", fontSize: 17, fontWeight: "800" }}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** The frosted tray the boards pin the main action into, at the foot of the screen. */
export function StickyFooter({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, borderColor: color.glassEdge, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: Math.max(insets.bottom, Platform.OS === "web" ? 18 : 10) + space.sm, gap: space.sm }}>
      <GlassLayers tone="bar" corner={30} />
      {children}
    </View>
  );
}

export type ChipTone = "good" | "warn" | "quiet";

/** The soft status pills: "Fixed time", "When full", "15 min delay", "2 seats". */
export function BoardChip({ label, icon, tone = "quiet" }: { label: string; icon?: IconName; tone?: ChipTone }) {
  const bg = tone === "good" ? color.successSoft : tone === "warn" ? color.warnSoft : color.ice;
  const ink = tone === "good" ? color.success : tone === "warn" ? color.warning : color.primary;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 7 }}>
      {icon && <Ionicons name={icon} size={13} color={ink} />}
      <Text style={{ fontFamily: INTER.bold, color: ink, fontSize: 13, fontWeight: "700" }}>{label}</Text>
    </View>
  );
}

/**
 * The route block the boards repeat on eight screens: departure time and place above, arrival
 * below, joined by a line with a ring at the top and a square at the bottom.
 */
export function RouteTimeline({
  fromTime,
  fromPlace,
  fromDetail,
  toTime,
  toPlace,
  toDetail,
}: {
  fromTime: string;
  fromPlace: string;
  fromDetail?: string;
  toTime: string;
  toPlace: string;
  toDetail?: string;
}) {
  const Row = ({ time, place, detail, end }: { time: string; place: string; detail?: string; end?: boolean }) => (
    <View style={{ flexDirection: "row", gap: space.md }}>
      <Text style={{ fontFamily: INTER.bold, width: 52, fontSize: 17, fontWeight: "800", color: color.text }}>{time}</Text>
      <View style={{ alignItems: "center", width: 18 }}>
        {end ? (
          <View style={{ width: 16, height: 16, borderRadius: 5, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: color.navy }} />
          </View>
        ) : (
          <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.primary }} />
          </View>
        )}
        {!end && <View style={{ flex: 1, width: 2, backgroundColor: color.line, marginTop: 2 }} />}
      </View>
      <View style={{ flex: 1, gap: 2, paddingBottom: end ? 0 : space.lg }}>
        <Text style={{ fontFamily: INTER.bold, fontSize: 17, fontWeight: "800", color: color.text }}>{place}</Text>
        {detail ? <Text style={{ fontFamily: INTER.regular, fontSize: 13, color: color.muted }}>{detail}</Text> : null}
      </View>
    </View>
  );
  return (
    <View>
      <Row time={fromTime} place={fromPlace} detail={fromDetail} />
      <Row time={toTime} place={toPlace} detail={toDetail} end />
    </View>
  );
}

/** A row of the boards' list cards: rounded icon tile, label, optional value, chevron. */
export function BoardRow({
  icon,
  label,
  detail,
  value,
  onPress,
  last,
}: {
  icon: IconName;
  label: string;
  detail?: string;
  value?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  const body = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 64, paddingVertical: 11, borderBottomWidth: last ? 0 : 1, borderBottomColor: color.line }}>
      <View style={{ width: 38, height: 38, borderRadius: radius.sm, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={19} color={color.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: INTER.bold, fontSize: 15.5, fontWeight: "700", color: color.text }}>{label}</Text>
        {detail ? <Text style={{ fontFamily: INTER.regular, fontSize: 13, color: color.muted }}>{detail}</Text> : null}
      </View>
      {value}
      {onPress && <Ionicons name="chevron-forward" size={18} color={color.muted} />}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

/**
 * How full a car is, as a bar. The design puts one under every trip summary, and it says at a
 * glance what "4 / 4" takes a moment to read.
 */
export function BoardMeter({ filled, of }: { filled: number; of: number }) {
  const share = of > 0 ? Math.max(0, Math.min(1, filled / of)) : 0;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: of, now: filled }}
      style={{ height: 9, borderRadius: 9, backgroundColor: color.ice, overflow: "hidden" }}
    >
      <LinearGradient
        colors={[color.primary, color.electric]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ height: "100%", width: `${share * 100}%`, borderRadius: 9 }}
      />
    </View>
  );
}

/** A row you pick one of: payment method, pickup point, reason for a delay. */
export function BoardChoice({
  label,
  detail,
  selected,
  onPress,
  icon,
}: {
  label: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: space.md, borderRadius: radius.lg, borderWidth: 2, borderColor: selected ? color.primary : color.line, padding: space.md, minHeight: 64 }}
    >
      {icon && (
        <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name={icon} size={19} color={color.primary} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: INTER.bold, fontSize: 16, fontWeight: "800", color: color.text }}>{label}</Text>
        {detail ? <Text style={{ fontFamily: INTER.regular, fontSize: 13, color: color.muted }}>{detail}</Text> : null}
      </View>
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: selected ? color.primary : color.line, alignItems: "center", justifyContent: "center" }}>
        {selected && <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: color.primary }} />}
      </View>
    </Pressable>
  );
}

/** The boards' note strips: an info line in blue, a caution line in amber. */
export function BoardNote({ text, tone = "info" }: { text: string; tone?: "info" | "warn" }) {
  const warn = tone === "warn";
  return (
    <View
      style={{
        flexDirection: "row", gap: 9, alignItems: "flex-start", padding: 13, borderRadius: radius.md,
        backgroundColor: warn ? color.warnSoft : color.glassFill, borderWidth: 1, borderColor: color.glassEdge,
      }}
    >
      <Ionicons name={warn ? "alert-circle-outline" : "information-circle-outline"} size={18} color={warn ? color.warning : color.primary} />
      <Text style={{ fontFamily: INTER.regular, flex: 1, fontSize: 14, lineHeight: 20, letterSpacing: -0.22, color: warn ? color.warning : color.muted }}>{text}</Text>
    </View>
  );
}

/** The blue pill segmented control: Upcoming / History, Today / Week / Month. */
export function BoardSegmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: "row", borderRadius: radius.pill, padding: 5, borderWidth: 1, borderColor: color.glassEdge, overflow: "hidden" }}>
      <GlassLayers corner={radius.pill} sheen={false} />
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, borderRadius: radius.pill, overflow: "hidden", minHeight: 44, alignItems: "center", justifyContent: "center" }}
          >
            {on && <LinearGradient colors={[color.btnFrom, color.btnTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />}
            <Text numberOfLines={1} style={{ fontFamily: INTER.bold, fontSize: 15, fontWeight: "700", color: on ? "#FFFFFF" : color.text }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
