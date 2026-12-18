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
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { GlassLayers } from "@/components/Glass";
import { useApp } from "@/lib/state";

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
  // The route button opens the picker; it is an action, not a place, so it is never "where you are"
  // and never takes the lozenge.
  const current = selected === "driver" && !driverStatus ? "index" : selected;

  const renderTab = ([name, key, filled, outline]: (typeof tabs)[number]) => {
    if (name === "driver" && !driverStatus) return null;
    const route = name === "route";
    const focused = !route && name === current;
    const badge = name === "inbox" && unread > 0;
    return (
      <Pressable
        key={name}
        accessibilityRole="tab"
        accessibilityLabel={badge ? `${t(key)}, ${unread}` : t(key)}
        aria-selected={focused}
        onPress={() => onSelect(name)}
        onLongPress={onLongPress && (() => onLongPress(name))}
        style={({ pressed }) => [
          styles.tab,
          route && styles.routeTab,
          pressed && { opacity: 0.76 },
        ]}
      >
        <View
          style={[
            route ? [styles.route, { backgroundColor: accent }] : styles.slot,
            focused && [styles.lozenge, { backgroundColor: accent }],
          ]}
        >
          <Ionicons
            name={route ? "location" : focused ? filled : outline}
            size={route ? 26 : 22}
            color={route || focused ? "#FFFFFF" : "#6C7A90"}
          />
          {badge && (
            <View style={styles.badge}>
              <Text style={styles.count}>{unread > 9 ? "9+" : unread}</Text>
            </View>
          )}
        </View>
      </Pressable>
    );
  };

  // Equal side widths keep the route button centred whether or not the driver tab is showing.
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t("navBar")} style={styles.bar}>
      <GlassLayers tone="bar" corner={34} />
      <View style={styles.side}>{tabs.slice(0, 2).map(renderTab)}</View>
      {renderTab(tabs[2])}
      <View style={styles.side}>{tabs.slice(3).map(renderTab)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    width: "100%", maxWidth: 460, alignSelf: "center",
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: 7, borderRadius: 34, overflow: "hidden",
    backgroundColor: "transparent",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.55)",
    boxShadow: "0 5px 12px rgba(8,17,34,0.16)",
  },
  side: { flex: 1, minWidth: 0, flexDirection: "row" },
  tab: { flexBasis: 0, flexGrow: 1, minHeight: 48, alignItems: "center", justifyContent: "center" },
  routeTab: { flexBasis: 54, flexGrow: 0 },
  /** The resting size of an icon's box, so nothing shifts when the lozenge appears around it. */
  slot: { minWidth: 52, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  lozenge: { boxShadow: "0 2px 6px rgba(14,47,110,0.28)" },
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
  count: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
});
