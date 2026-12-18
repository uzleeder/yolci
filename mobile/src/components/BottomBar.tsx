import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { GlassLayers } from "@/components/Glass";
import { barStyles, useApp, type BarStyle } from "@/lib/state";

type Glyph = keyof typeof Ionicons.glyphMap;
const tabs = [
  ["index", "tabHome", "home", "home-outline"],
  ["trips", "tabTrips", "receipt", "receipt-outline"],
  ["route", "navRoute", "location", "location-outline"],
  ["driver", "tabDriver", "car-sport", "car-sport-outline"],
  ["inbox", "tabInbox", "notifications", "notifications-outline"],
  ["profile", "tabProfile", "person", "person-outline"],
] as const satisfies readonly (readonly [string, string, Glyph | null, Glyph | null])[];

type TabName = (typeof tabs)[number][0];
const titles = { glass: "barGlass", dock: "barDock", rise: "barRise", tiles: "barTiles", line: "barLine" } as const;

export function BottomBarPreview() {
  const [selected, select] = useState<TabName>("index");
  const { t, barStyle, setBarStyle, theme } = useApp();
  const accent = theme === "orange" ? "#C4530D" : "#1769D8";
  return (
    <>
      <BottomBar selected={selected} onSelect={select} />
      <View accessibilityRole="radiogroup" accessibilityLabel={t("navBar")} style={styles.grid}>
        {barStyles.map((style) => {
          const checked = barStyle === style;
          return (
            <Pressable
              key={style}
              accessibilityRole="radio"
              accessibilityLabel={t(titles[style])}
              aria-checked={checked}
              onPress={() => setBarStyle(style)}
              style={({ pressed }) => [
                styles.choice,
                checked && { borderColor: accent, backgroundColor: accent + "0C" },
                pressed && { opacity: 0.75 },
              ]}
            >
              <Bar selected="index" miniature variant={style} />
              <View style={styles.caption}>
                <Text style={styles.title}>{t(titles[style])}</Text>
                <Ionicons name={checked ? "checkmark-circle" : "ellipse-outline"} size={16} color={checked ? accent : "#A2ACBB"} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

type BarProps = {
  selected: string;
  onSelect: (name: TabName) => void;
  onLongPress?: (name: TabName) => void;
};

export function BottomBar(props: BarProps) {
  const { barStyle } = useApp();
  return <Bar {...props} variant={barStyle} />;
}

type RenderProps = { variant: BarStyle } & (
  | (BarProps & { miniature?: false })
  | { miniature: true; selected: TabName }
);

function Bar(props: RenderProps) {
  const { variant, miniature: mini, selected } = props;
  const { t, driverStatus, unread, theme } = useApp();
  const dock = variant === "dock";
  const tiles = variant === "tiles";
  const rise = variant === "rise";
  const glass = variant === "glass";
  const light = rise || variant === "line" || glass;
  const accent = theme === "orange" ? "#FFBD73" : "#9CCBFF";
  const ink = theme === "orange" ? "#B64708" : "#155BCC";
  // The route button is never "where you are": it opens the picker and leaves the tab alone.
  const current = selected === "driver" && !driverStatus ? "index" : selected;
  const compact = !!driverStatus;

  const renderTab = ([name, key, filled, outline]: (typeof tabs)[number]) => {
    if (name === "driver" && !driverStatus) return null;
    const ai = name === "route";
    const label = t(key);
    const focused = !ai && name === current;
    const badge = !mini && name === "inbox" && unread > 0;
    const tint = light ? (focused ? ink : "#536177") : (focused ? "#101827" : "#D5DEEB");
    const itemStyle = [
      styles.tab,
      dock && !compact && {
        flexDirection: "row" as const, gap: mini ? 2 : 4,
        flexGrow: focused ? 9 : 1, flexBasis: mini ? 14 : 44,
      },
      ai && { flexBasis: mini ? 24 : 54, flexGrow: 0 },
      tiles && styles.tile,
      focused && !light && !ai && { backgroundColor: accent },
      mini && styles.miniTab,
      mini && tiles && { borderRadius: 7 },
    ];
    const content = (
      <>
        <View style={[ai && [styles.ai, mini && styles.miniAI, focused && { borderColor: accent }], !ai && rise && focused && [
          styles.raised,
          mini && styles.miniRaised,
          { backgroundColor: ink },
        ]]}>
          {ai ? (
            <Ionicons name="location" size={mini ? 14 : 26} color="#FFFFFF" />
          ) : (
            <Ionicons name={focused ? filled : outline} size={mini ? 12 : 22} color={rise && focused ? "#FFFFFF" : tint} />
          )}
          {badge && (
            <View style={styles.badge}>
              <Text style={styles.count}>{unread > 9 ? "9+" : unread}</Text>
            </View>
          )}
        </View>
        {dock && !ai && focused && !compact && (mini
          ? <View style={styles.dash} />
          : <Text numberOfLines={1} adjustsFontSizeToFit style={styles.label}>{label}</Text>
        )}
        {!ai && !mini && (light || (compact && dock && focused)) && (
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.captionText, { color: tint, fontWeight: focused ? "800" : "600" }]}>{label}</Text>
        )}
        {!ai && variant === "line" && focused && (
          <View style={[styles.line, { backgroundColor: ink }, mini && styles.miniLine]} />
        )}
      </>
    );
    if (props.miniature) return <View key={name} style={itemStyle}>{content}</View>;
    return (
      <Pressable
        key={name}
        accessibilityRole="tab"
        accessibilityLabel={badge ? t(key) + ", " + unread : t(key)}
        aria-selected={focused}
        onPress={() => props.onSelect(name)}
        onLongPress={props.onLongPress && (() => props.onLongPress?.(name))}
        style={({ pressed }) => [...itemStyle, pressed && { opacity: 0.76 }]}
      >
        {content}
      </Pressable>
    );
  };

  // Equal side widths keep the mark centered even when a label expands or Driver is visible.
  const side = [styles.side, tiles && { gap: mini ? 2 : 4 }];
  return (
    <View
      accessibilityRole={mini ? undefined : "tablist"}
      accessibilityLabel={mini ? undefined : t("navBar")}
      style={[
        styles.bar,
        light && styles.light,
        glass && styles.glass,
        rise && { marginTop: mini ? 4 : 10 },
        tiles && styles.tiles,
        mini && styles.mini,
      ]}
    >
      {glass && !mini && <GlassLayers tone="bar" corner={34} />}
      <View style={side}>{tabs.slice(0, 2).map(renderTab)}</View>
      {renderTab(tabs[2])}
      <View style={side}>{tabs.slice(3).map(renderTab)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  choice: {
    flexGrow: 1, flexBasis: "47%", minHeight: 78, justifyContent: "space-between",
    borderRadius: 15, borderWidth: 1.5, borderColor: "#DEE3EB",
    backgroundColor: "#F1F4F8", padding: 9,
  },
  caption: { flexDirection: "row", alignItems: "center", gap: 4 },
  title: { flex: 1, fontSize: 13, color: "#182238", fontWeight: "700" },
  bar: {
    width: "100%", maxWidth: 460, alignSelf: "center",
    flexDirection: "row", justifyContent: "space-between",
    padding: 6, borderRadius: 36, backgroundColor: "#111A2A",
    borderWidth: 1, borderColor: "#2B374B",
    boxShadow: "0 5px 12px rgba(8,17,34,0.16)",
  },
  light: { backgroundColor: "#FFFFFF", borderColor: "#DDE4EE", borderRadius: 19 },
  // Frosted: the page shows through the bar, so it floats rather than cuts the screen off.
  glass: { backgroundColor: "transparent", borderColor: "rgba(255,255,255,0.55)", borderRadius: 34, overflow: "hidden" },
  tiles: { gap: 4, backgroundColor: "transparent", borderWidth: 0, padding: 0, boxShadow: "none" },
  mini: { padding: 2, gap: 2, boxShadow: "none", height: 29 },
  side: { flex: 1, minWidth: 0, flexDirection: "row" },
  tab: { flexBasis: 0, flexGrow: 1, minHeight: 48, borderRadius: 26, alignItems: "center", justifyContent: "center", gap: 3 },
  tile: { backgroundColor: "#111A2A", borderRadius: 18, minHeight: 56 },
  miniTab: { minHeight: 0, gap: 2 },
  raised: {
    width: 44, height: 44, marginTop: -17, borderRadius: 22, borderWidth: 3,
    borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center",
    boxShadow: "0 2px 5px rgba(15,32,56,0.2)",
  },
  miniRaised: { width: 22, height: 22, marginTop: -9, borderRadius: 11, borderWidth: 1 },
  label: { color: "#101827", fontSize: 13, fontWeight: "800", flexShrink: 1 },
  dash: { width: 12, height: 3, borderRadius: 2, backgroundColor: "#101827" },
  captionText: { fontSize: 11, maxWidth: "100%" },
  line: { position: "absolute", bottom: -3, width: 24, height: 3, borderRadius: 2 },
  miniLine: { bottom: 0, width: 11, height: 2 },
  ai: {
    width: 50, height: 50, borderRadius: 25, backgroundColor: "#1769D8",
    borderWidth: 2, borderColor: "#FFFFFF", justifyContent: "center", alignItems: "center",
    boxShadow: "0 4px 10px rgba(14,47,110,0.35)",
  },
  miniAI: { width: 23, height: 23, borderRadius: 12, borderWidth: 1 },
  badge: {
    position: "absolute", top: -6, right: -7, minWidth: 16, height: 16,
    alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: "#C92B45",
  },
  count: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
});
