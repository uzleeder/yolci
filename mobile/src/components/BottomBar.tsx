/**
 * The bottom bar: one glass pill floating over the page, with the tab you are on marked by a
 * filled lozenge behind its icon.
 *
 * There used to be five of these to choose from in the preview. Choosing between them was a
 * decision nobody using the app would ever make, and five variants meant five layouts to keep
 * working, so the glass one stayed and the rest went with their setting.
 *
 * The icons carry no written labels, as in the design this follows. Every tab still names itself
 * to a screen reader through accessibilityLabel, and the lozenge says which one you are on without
 * relying on colour alone.
 */
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { GlassLayers } from "@/components/Glass";
import { useApp } from "@/lib/state";
import { color } from "@/theme";
import { INTER } from "@/lib/typeface";

type Glyph = keyof typeof Ionicons.glyphMap;
const tabs = [
  ["index", "tabHome", "home", "home-outline"],
  ["trips", "tabTrips", "receipt", "receipt-outline"],
  ["route", "navRoute", "location", "location-outline"],
  ["driver", "tabDriver", "car-sport", "car-sport-outline"],
  ["inbox", "tabInbox", "notifications", "notifications-outline"],
  ["profile", "tabProfile", "person", "person-outline"],
] as const satisfies readonly (readonly [string, string, Glyph, Glyph])[];

export type TabName = (typeof tabs)[number][0];

export function BottomBar({
  selected,
  onSelect,
  onLongPress,
}: {
  selected: string;
  onSelect: (name: TabName) => void;
  onLongPress?: (name: TabName) => void;
}) {
  const { t, driverStatus, unread, theme } = useApp();
  const accent = theme === "orange" ? "#C4530D" : "#1769D8";
  // An approved driver gets the driver's bar: their own home, their trips, and publishing in the
  // middle, which is the thing a driver opens the app to do. The passenger home steps out of the
  // bar for them -- six icons in a 393pt row is a thicket -- and is reached from the driver home,
  // so a driver can still book a seat like anyone else.
  const driving = driverStatus === "approved";
  // The route button opens the picker; it is an action, not a place, so it is never "where you are"
  // and never takes the lozenge.
  const current = selected === "driver" && !driverStatus ? "index" : selected;

  const renderTab = ([name, key, filled, outline]: (typeof tabs)[number]) => {
    if (name === "driver" && !driverStatus) return null;
    if (name === "index" && driving) return null;
    const route = name === "route";
    const focused = !route && name === current;
    const badge = name === "inbox" && unread > 0;
    return (
      <Pressable
        key={name}
        accessibilityRole="tab"
        accessibilityLabel={route && driving ? t("publishTrip") : badge ? `${t(key)}, ${unread}` : t(key)}
        aria-selected={focused}
        onPress={() => onSelect(name)}
        onLongPress={onLongPress && (() => onLongPress(name))}
        style={({ pressed }) => [
          styles.tab,
          route && styles.routeTab,
          pressed && { opacity: 0.76 },
        ]}
      >
        <View style={[route ? [styles.route, { backgroundColor: accent }] : styles.slot, focused && styles.onTab]}>
          {focused && !route && (
            <LinearGradient
              colors={[color.btnFrom, color.btnTo]}
              start={{ x: 0.18, y: 0 }}
              end={{ x: 0.82, y: 1 }}
              style={[StyleSheet.absoluteFill, { borderRadius: 18 }]}
            />
          )}
          <Ionicons
            name={route ? (driving ? "add" : "location") : focused ? filled : outline}
            size={route ? 26 : 21}
            color={route || focused ? "#FFFFFF" : color.muted}
          />
          {!route && (
            <Text numberOfLines={1} style={[styles.label, { color: focused ? "#FFFFFF" : color.muted }]}>
              {name === "driver" && driving ? t("tabMain") : t(key)}
            </Text>
          )}
          {badge && (
            <View style={styles.badge}>
              <Text style={styles.count}>{unread > 9 ? "9+" : unread}</Text>
            </View>
          )}
        </View>
      </Pressable>
    );
  };

  // A driver's own screen leads, because it is their home; a passenger's home leads for everyone
  // else. The action sits in the middle either way, with equal numbers of tabs on each side.
  const order: readonly TabName[] = driving
    ? ["driver", "trips", "route", "inbox", "profile"]
    : ["index", "trips", "route", "driver", "inbox", "profile"];
  const shown = order.map((name) => tabs.find((tab) => tab[0] === name)!);
  const middle = shown.findIndex((tab) => tab[0] === "route");
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t("navBar")} style={styles.bar}>
      <GlassLayers tone="bar" corner={30} />
      <View style={styles.side}>{shown.slice(0, middle).map(renderTab)}</View>
      {renderTab(shown[middle])}
      <View style={styles.side}>{shown.slice(middle + 1).map(renderTab)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    width: "100%", maxWidth: 460, alignSelf: "center",
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: 6, borderRadius: 30, overflow: "hidden",
    backgroundColor: "transparent",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.55)",
    boxShadow: "0 5px 12px rgba(8,17,34,0.16)",
  },
  side: { flex: 1, minWidth: 0, flexDirection: "row" },
  tab: { flexBasis: 0, flexGrow: 1, minHeight: 54, alignItems: "stretch", justifyContent: "center" },
  routeTab: { flexBasis: 54, flexGrow: 0 },
  /** The resting size of an icon's box, so nothing shifts when the lozenge appears around it. */
  /** A tab's box, sized as in the design: 54 tall, the icon over its name. */
  slot: { flex: 1, minWidth: 0, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center", gap: 3, overflow: "hidden" },
  onTab: { boxShadow: "0 4px 10px rgba(12,67,201,0.26)" },
  label: { fontFamily: INTER.bold, fontSize: 11, fontWeight: "700", letterSpacing: -0.3, maxWidth: "100%" },
  route: {
    width: 50, height: 50, borderRadius: 25,
    alignItems: "center", justifyContent: "center",
    borderWidth: 2, borderColor: "rgba(255,255,255,0.85)",
    boxShadow: "0 4px 10px rgba(14,47,110,0.35)",
  },
  badge: {
    position: "absolute", top: 2, right: 8, minWidth: 16, height: 16,
    alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: "#C92B45",
  },
  count: { fontFamily: INTER.bold, color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
});
