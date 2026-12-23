import { LinearGradient } from "expo-linear-gradient";
import { Platform, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassLayers } from "@/components/Glass";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { color, lift, radius, themedStyles } from "@/theme";
import { INTER } from "@/lib/typeface";

type Glyph = keyof typeof Ionicons.glyphMap;
const passenger = [
  ["trips", "tabTrips", "ticket-outline"],
  ["saved", "navSaved", "bookmark-outline"],
  ["index", "navSearch", "search"],
  ["inbox", "navAlerts", "notifications-outline"],
  ["profile", "tabProfile", "person-outline"],
] as const satisfies readonly (readonly [string, TxKey, Glyph])[];

const driver = [
  ["driver", "navHome", "home-outline"],
  ["rides", "navRides", "car-outline"],
  ["publish", "navPublish", "add"],
  ["earnings", "navEarnings", "wallet-outline"],
  ["driver-profile", "tabProfile", "person-outline"],
] as const satisfies readonly (readonly [string, TxKey, Glyph])[];

export type TabName = (typeof passenger | typeof driver)[number][0];

export function BottomBar({ selected, onSelect, onLongPress }: {
  selected: string;
  onSelect: (name: TabName) => void;
  onLongPress?: (name: TabName) => void;
}) {
  const { t, unread } = useApp();
  const insets = useSafeAreaInsets();
  const tabs = driver.some(([name]) => name === selected) ? driver : passenger;
  return (
    <View style={{
      backgroundColor: color.background, paddingTop: 15,
      paddingLeft: 10 + insets.left, paddingRight: 10 + insets.right,
      paddingBottom: Math.max(insets.bottom, Platform.OS === "web" ? 24 : 10),
    }}>
      <View accessibilityRole="tablist" accessibilityLabel={t("navBar")} style={styles.bar}>
        <GlassLayers tone="bar" corner={35} />
        {tabs.map(([name, key, icon], i) => {
          const center = i === 2;
          const active = selected === name;
          const badge = name === "inbox" && unread > 0;
          const ink = active || center ? color.primary : color.muted;
          return (
            <Pressable key={name} accessibilityRole={name === "publish" ? "button" : "tab"}
              accessibilityLabel={badge ? t(key) + ", " + unread : t(key)}
              accessibilityState={name === "publish" ? undefined : { selected: active }}
              onPress={() => onSelect(name)}
              onLongPress={onLongPress && name !== "publish" ? () => onLongPress(name) : undefined}
              style={({ pressed }) => [styles.tab, center && styles.routeTab, pressed && { opacity: 0.74 }]}>
              <View style={[styles.slot, center && { height: 82, justifyContent: "flex-end" },
                active && !center && { backgroundColor: color.ice }]}>
                {center ? (
                  <LinearGradient colors={[color.sunset1, color.sunset2]}
                    locations={[0, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.route}>
                    <View style={styles.routeGloss} pointerEvents="none" />
                    <Ionicons name={icon} size={name === "publish" ? 32 : 26} color="white" />
                  </LinearGradient>
                ) : <Ionicons name={icon} size={22} color={ink} />}
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.label, { color: ink }]}>{t(key)}</Text>
                {badge && <View style={styles.badge}><Text style={styles.count}>{unread > 9 ? "9+" : unread}</Text></View>}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  // Bar B of the design, to its glass layer's numbers:
  //   nav { height:69; margin:auto 13px 23px; padding:5px 6px; border-radius:37;
  //         border:1.4px solid white; box-shadow: var(--lift), 0 4px 22px #2555ab29 }
  bar: {
    width: "100%", maxWidth: 460, alignSelf: "center",
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    height: 70, paddingHorizontal: 5, paddingVertical: 5, borderRadius: radius.bar,
    backgroundColor: "transparent",
    borderWidth: 1.4, borderColor: color.barRim,
    boxShadow: lift() + ", 0 4px 22px rgba(115,39,4,0.16)",
  },
  tab: { flexBasis: 0, flexGrow: 1, minWidth: 0, alignItems: "stretch", justifyContent: "center" },
  /** The middle one is the action: wider, and lifted clear of the bar. */
  routeTab: { flexBasis: 73, flexGrow: 0, marginTop: -16 },
  /** A tab's box: `nav div { height:56 }`, with the design's 29 corner for the selected pill. */
  slot: { minWidth: 0, height: 55, borderRadius: 26, alignItems: "center", justifyContent: "center", gap: 3 },
  label: { fontFamily: INTER.bold, fontSize: 11, fontWeight: "700", letterSpacing: -0.22, maxWidth: "100%" },
  route: {
    width: 61, height: 61, borderRadius: 31,
    alignItems: "center", justifyContent: "center", overflow: "hidden",
    borderWidth: 2, borderColor: color.sunset3,
    boxShadow:
      "inset 1px 3px 5px rgba(255,215,155,0.85), inset 0 -3px 8px rgba(154,49,5,0.75), " +
      `0 5px 13px rgba(230,81,0,0.27), 0 0 0 4px ${color.barRing}`,
  },
  routeGloss: {
    position: "absolute", top: 0, left: 0, right: 0, height: 30, borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30, backgroundColor: "rgba(255,255,255,0.17)",
  },
  badge: {
    position: "absolute", top: 2, right: 8, minWidth: 16, height: 16,
    alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: "#C92B45",
  },
  count: { fontFamily: INTER.bold, color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
}));
