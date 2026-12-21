import { router, usePathname, type Href } from "expo-router";
import { createElement, useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { LanguagePicker, ThemePicker } from "@/components/ui";
import { useApp } from "@/lib/state";
import { color } from "@/theme";
import { INTER } from "@/lib/typeface";

/**
 * Browser preview only: on a wide screen the app is shown inside a phone-shaped frame on a navy
 * page, with the preferences beside it for demos. Phones (and narrow browser windows) get the app
 * as is; there language and theme are chosen in Settings.
 *
 * The panel also states what this particular server does — how sign-in codes arrive, whether the
 * Telegram bot exists, which area the pilot covers — all read from `/config`, so a demo never has
 * to claim something the server is not actually doing.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { width, height } = useWindowDimensions();
  const { t, config, me, signOut } = useApp();
  // A second phone, for watching the driver's side of the same journey next to the passenger's.
  const [driverPhone, setDriverPhone] = useState(false);
  if (Platform.OS !== "web" || path === "/compare" || width < 520) return <>{children}</>;
  const side = width >= 650; // room for the panel beside the phone; otherwise above it
  const slim = side && width < 806;
  const twoPhones = driverPhone && width >= 1230; // both phones and the panel need the room
  const frameHeight = Math.min(868, height - (side ? 32 : 30));

  const codes = config?.sms_dev_code
    ? t("devFixedCode", { code: config.sms_dev_code })
    : config?.sms_development
      ? t("devCode")
      : t("demoSmsReal");

  const links: [string, Href, keyof typeof Ionicons.glyphMap][] = me ? [
    [t("tabHome"), "/", "home-outline"],
    [t("tabDriver"), "/driver", "car-sport-outline"],
    [t("myTrips"), "/trips", "receipt-outline"],
    [t("wallet"), "/payments", "wallet-outline"],
    [t("tabInbox"), "/inbox", "notifications-outline"],
    [t("myAccount"), "/account", "person-outline"],
  ] : [
    [t("passenger"), "/preview", "person-circle-outline"],
    [t("tabDriver"), "/preview-driver", "car-sport-outline"],
    [t("tabHome"), "/welcome", "home-outline"],
    [t("signIn"), "/login", "person-outline"],
  ];
  if (config?.features.includes("stays")) links.push([t("stayHotels"), "/stays", "bed-outline"]);
  links.push([t("help"), "/support", "headset-outline"]);
  links.push([t("compareRoles"), "/compare", "phone-portrait-outline"]);

  const panel = (
    // The width lives on this View, not on the ScrollView: react-native-web lets a ScrollView grow
    // to fill the row, which stretched the panel across the whole page.
    // Beside the phone it may run the phone's full height; stacked above it is kept short and
    // scrolls, so the phone is never pushed off the screen.
    <View
      style={[
        styles.panel,
        { width: Math.min(390, side ? width - (twoPhones ? 916 : 470) : width), maxHeight: side ? frameHeight : Math.min(122, height * 0.2) },
      ]}
    >
      <ScrollView
        contentContainerStyle={styles.panelInner}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ width: "100%", gap: 8, flexDirection: "row", flexWrap: "wrap" }}>
          {links.map(([label, href, icon]) => (
            <Pressable key={String(href)} accessibilityRole="button" accessibilityState={{ selected: path === href }}
              onPress={() => router.navigate(href)}
              style={({ pressed }) => ({ flexBasis: slim ? "100%" : "47%", flexGrow: 1, flexDirection: "row", alignItems: "center",
                minHeight: 45, gap: 8, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1, borderColor: "#FFFFFF33",
                backgroundColor: path === href ? "#1255EE" : "#0A205BAB", opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name={icon} size={18} color="white" />
              <Text style={{ color: "white", flexShrink: 1, fontSize: 13, fontFamily: INTER.bold }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <Category title={t("language")} icon="language-outline">
          <LanguagePicker compact />
        </Category>
        <Category title={t("theme")} icon="color-palette-outline">
          <ThemePicker compact />
        </Category>
        <Category title={t("secondPhone")} icon="phone-portrait-outline">
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: driverPhone }}
            onPress={() => setDriverPhone((on) => !on)}
            style={({ pressed }) => [styles.toggle, driverPhone && styles.toggleOn, pressed && { opacity: 0.75 }]}
          >
            <Ionicons
              name={driverPhone ? "checkmark-circle" : "ellipse-outline"}
              size={18}
              color={driverPhone ? "#1769D8" : "#8A94A6"}
            />
            <Text style={styles.toggleText}>{t("secondPhoneOn")}</Text>
          </Pressable>
          <Text style={styles.note}>{t("secondPhoneNote")}</Text>
        </Category>
        <Category title={t("demo")} icon="server-outline">
          <Fact icon="key-outline" text={codes} />
          <Fact
            icon="paper-plane-outline"
            text={
              config?.telegram_login
                ? t("demoTelegramOn")
                : t("demoTelegramOff")
            }
          />
          {config?.home_regions?.length ? (
            <Fact
              icon="map-outline"
              text={`${t("demoPilot")}: ${config.home_regions.join(", ")}`}
            />
          ) : null}
        </Category>
        <Category title={t("tabProfile")} icon="person-circle-outline">
          <Fact
            icon="person-outline"
            text={
              me
                ? t("demoSignedIn", { name: me.display_name ?? "—" })
                : t("demoSignedOut")
            }
          />
          {me && (
            <Pressable
              accessibilityRole="button"
              onPress={signOut}
              style={({ pressed }) => [
                styles.signOut,
                pressed && { opacity: 0.6 },
              ]}
            >
              <Text style={styles.signOutText}>{t("signOut")}</Text>
            </Pressable>
          )}
        </Category>
      </ScrollView>
    </View>
  );

  return (
    <View
      style={[
        styles.page,
        !side && { paddingVertical: 12 },
        { flexDirection: side ? "row" : "column", gap: slim ? 16 : side ? 32 : 16 },
      ]}
    >
      <LinearGradient pointerEvents="none" colors={["#020822", "#082563", "#041131"]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {!side && panel}
      <View style={[styles.phone, { height: frameHeight, flexShrink: side ? 0 : 1 }]}>
        <View style={[styles.screen, { backgroundColor: color.background }]}>
          {children}
        </View>
        <View style={styles.homeBar} pointerEvents="none" />
      </View>
      {twoPhones && (
        <View style={[styles.phone, { height: frameHeight, flexShrink: 0 }]}>
          <View style={[styles.screen, { backgroundColor: color.background }]}>
            {/* A second copy of the app in an iframe, so the driver's screens can be watched
                beside the passenger's. It keeps its own sign-in: everything a framed copy stores
                is scoped in src/lib/storage.ts, so this is a second account, not a second view of
                the same one. It opens on the driver tab and asks to sign in on its own. */}
            {createElement("iframe", {
              src: "/preview-driver",
              title: t("secondPhone"),
              style: { border: "none", width: "100%", height: "100%", background: color.background },
            })}
          </View>
          <View style={styles.homeBar} pointerEvents="none" />
        </View>
      )}
      {side && panel}
    </View>
  );
}

function Category({
  title,
  icon,
  children,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const {width} = useWindowDimensions();
  return (
    <View style={[styles.category, (expanded || (width >= 650 && width < 806)) && { flexBasis: "100%" }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={({ pressed }) => [styles.header, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name={icon} size={18} color="#3A4253" />
        <Text style={styles.panelTitle}>{title}</Text>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={16}
          color="#5A6475"
        />
      </Pressable>
      {expanded && <View style={styles.options}>{children}</View>}
    </View>
  );
}

function Fact({
  icon,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}) {
  return (
    <View style={styles.fact}>
      <Ionicons
        name={icon}
        size={14}
        color="#5A6475"
        style={{ marginTop: 2 }}
      />
      <Text style={styles.factText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: "#041131",
    alignItems: "center",
    justifyContent: "center",
  },
  phone: {
    width: 409,
    borderRadius: 48,
    padding: 8,
    backgroundColor: "#03071B",
    boxShadow: "0 30px 80px rgba(0,0,0,0.25)",
  },
  screen: { flex: 1, borderRadius: 38, overflow: "hidden" },
  toggle: {
    flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40,
    borderRadius: 12, borderWidth: 1.5, borderColor: "#DEE3EB", paddingHorizontal: 10,
    backgroundColor: "#F1F4F8",
  },
  toggleOn: { borderColor: "#1769D8", backgroundColor: "#1769D80C" },
  toggleText: { fontFamily: INTER.bold, fontSize: 13, fontWeight: "700", color: "#182238" },
  note: { fontFamily: INTER.regular, fontSize: 11, color: "#5A6475", marginTop: 6, lineHeight: 15 },
  homeBar: {
    position: "absolute",
    bottom: 18,
    alignSelf: "center",
    width: 130,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(16,42,86,0.35)",
  },
  // The page behind the phone stays navy in every theme, so the panel keeps its own fixed colours.
  panel: {
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "rgba(210,232,255,0.15)",
    boxShadow: "0 12px 32px rgba(0,0,0,0.12)",
  },
  panelInner: { flexDirection: "row", flexWrap: "wrap", gap: 10, padding: 12, width: "100%" },
  category: {
    flexBasis: "47%",
    flexGrow: 1,
    borderRadius: 16,
    backgroundColor: "rgba(244,250,255,0.96)",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingHorizontal: 12,
    gap: 6,
  },
  panelTitle: { fontFamily: INTER.bold,
    flex: 1,
    fontSize: 15,
    fontWeight: "800",
    color: "#1B1F27",
  },
  options: {
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  fact: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  factText: { fontFamily: INTER.bold,
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: "#3A4253",
    fontWeight: "600",
  },
  signOut: {
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "rgba(27,31,39,0.08)",
  },
  signOutText: { fontFamily: INTER.bold, fontSize: 12, fontWeight: "800", color: "#1B1F27" },
});
