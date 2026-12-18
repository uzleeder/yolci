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
import { BUTTON_SHADOW, LIFT, color, radius } from "@/theme";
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
        {/* `nav .blue`: the tab you are on is a filled pill carrying the button's own shadow,
            not a pale tint behind the icon. It is the clearest single difference between the
            design's bar and an ordinary one, and it is what makes the bar read as a control. */}
        <View style={[styles.slot, route && { height: 82, justifyContent: "flex-end", gap: 3 }]}>
          {focused && !route && (
            <LinearGradient
              colors={[color.btnFrom, color.btnTo]}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={[StyleSheet.absoluteFill, { borderRadius: 29, boxShadow: BUTTON_SHADOW }]}
            />
          )}
          {route ? (
            <LinearGradient
              colors={[color.electric, color.btnFrom, color.btnTo]}
              locations={[0, 0.53, 1]}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={styles.route}
            >
              {/* The gloss on the raised button: a lit ellipse near its top, as the design draws it. */}
              <View style={styles.routeGloss} pointerEvents="none" />
              <Ionicons name={driving ? "add" : "location"} size={26} color="#FFFFFF" />
            </LinearGradient>
          ) : (
            <Ionicons name={focused ? filled : outline} size={21} color={focused ? "#FFFFFF" : color.muted} />
          )}
          <Text numberOfLines={1} style={[styles.label, { color: focused && !route ? "#FFFFFF" : focused ? color.primary : color.muted }]}>
            {route ? t(driving ? "publishTrip" : "navRoute") : name === "driver" && driving ? t("tabMain") : t(key)}
          </Text>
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
    ? selected === "index"
      ? ["driver", "index", "route", "inbox", "profile"]
      : ["driver", "trips", "route", "inbox", "profile"]
    : ["index", "trips", "route", "driver", "inbox", "profile"];
  const shown = order.map((name) => tabs.find((tab) => tab[0] === name)!);
  const middle = shown.findIndex((tab) => tab[0] === "route");
  return (
    <View accessibilityRole="tablist" accessibilityLabel={t("navBar")} style={styles.bar}>
      <GlassLayers tone="bar" corner={35} />
      <View style={styles.side}>{shown.slice(0, middle).map(renderTab)}</View>
      {renderTab(shown[middle])}
      <View style={styles.side}>{shown.slice(middle + 1).map(renderTab)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Bar B of the design, to its glass layer's numbers:
  //   nav { height:69; margin:auto 13px 23px; padding:5px 6px; border-radius:37;
  //         border:1.4px solid white; box-shadow: var(--lift), 0 4px 22px #2555ab29 }
  bar: {
    width: "100%", maxWidth: 460, alignSelf: "center",
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    height: 69, paddingHorizontal: 6, paddingVertical: 5, borderRadius: radius.bar,
    backgroundColor: "transparent",
    borderWidth: 1.4, borderColor: "#FFFFFF",
    boxShadow: LIFT + ", 0 4px 22px rgba(37,85,171,0.16)",
  },
  side: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center" },
  tab: { flexBasis: 0, flexGrow: 1, minWidth: 0, alignItems: "stretch", justifyContent: "center" },
  /** The middle one is the action: wider, and lifted clear of the bar. */
  routeTab: { flexBasis: 73, flexGrow: 0, marginTop: -11 },
  /** A tab's box: `nav div { height:56 }`, with the design's 29 corner for the selected pill. */
  slot: { flex: 1, minWidth: 0, height: 56, borderRadius: 29, alignItems: "center", justifyContent: "center", gap: 3 },
  label: { fontFamily: INTER.bold, fontSize: 11.5, fontWeight: "700", letterSpacing: -0.22, maxWidth: "100%" },
  route: {
    width: 61, height: 61, borderRadius: 31,
    alignItems: "center", justifyContent: "center", overflow: "hidden",
    borderWidth: 2, borderColor: "#EFF7FF",
    boxShadow: "inset 1px 3px 5px #72D9FF, inset 0 -3px 8px #07249D, 0 5px 13px rgba(13,81,228,0.27), 0 0 0 4px #ECF6FF",
  },
  routeGloss: {
    position: "absolute", top: 3, left: 12, width: 32, height: 14, borderRadius: 7,
    backgroundColor: "rgba(255,255,255,0.27)",
  },
  badge: {
    position: "absolute", top: 2, right: 8, minWidth: 16, height: 16,
    alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: "#C92B45",
  },
  count: { fontFamily: INTER.bold, color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
});
