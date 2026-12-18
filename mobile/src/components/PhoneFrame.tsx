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
import { Ionicons } from "@expo/vector-icons";
import { LanguagePicker, ThemePicker } from "@/components/ui";
import { BottomBarPreview } from "@/components/BottomBar";
import { useApp } from "@/lib/state";
import { color } from "@/theme";

/**
 * Browser preview only: on a wide screen the app is shown inside a phone-shaped frame on a grey
 * page, with the preferences beside it for demos. Phones (and narrow browser windows) get the app
 * as is; there language and theme are chosen in Settings.
 *
 * The panel also states what this particular server does — how sign-in codes arrive, whether the
 * Telegram bot exists, which area the pilot covers — all read from `/config`, so a demo never has
 * to claim something the server is not actually doing.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const { t, config, me, signOut } = useApp();
  // A second phone, for watching the driver's side of the same journey next to the passenger's.
  const [driverPhone, setDriverPhone] = useState(false);
  if (Platform.OS !== "web" || width < 520) return <>{children}</>;
  const side = width >= 820; // room for the panel beside the phone; otherwise above it
  const twoPhones = driverPhone && width >= 1180; // both phones and the panel need the room
  const frameHeight = Math.min(844, height - (side ? 48 : 40));

  const codes = config?.sms_dev_code
    ? t("devFixedCode", { code: config.sms_dev_code })
    : config?.sms_development
      ? t("devCode")
      : t("demoSmsReal");

  const panel = (
    // The width lives on this View, not on the ScrollView: react-native-web lets a ScrollView grow
    // to fill the row, which stretched the panel across the whole page.
    // Beside the phone it may run the phone's full height; stacked above it is kept short and
    // scrolls, so the phone is never pushed off the screen.
    <View
      style={[
        styles.panel,
        { width: Math.min(390, side ? width - (twoPhones ? 886 : 454) : width), maxHeight: side ? frameHeight : Math.min(442, height * 0.53) },
      ]}
    >
      <ScrollView
        contentContainerStyle={styles.panelInner}
        showsVerticalScrollIndicator={false}
      >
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
        <Category title={t("navBar")} icon="tablet-landscape-outline">
          <BottomBarPreview />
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
        { flexDirection: side ? "row" : "column", gap: side ? 32 : 16 },
      ]}
    >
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
              src: "/driver",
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
  // Every section starts open: the panel is a control board, and a board whose controls are
  // all hidden behind chevrons makes you hunt for the one you want. The chevron still
  // collapses a section you are done with.
  const [expanded, setExpanded] = useState(true);
  return (
    <View style={[styles.category, expanded && { flexBasis: "100%" }]}>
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
    backgroundColor: "#C4C4C4",
    alignItems: "center",
    justifyContent: "center",
  },
  phone: {
    width: 390,
    borderRadius: 48,
    padding: 10,
    backgroundColor: "#1B1F27",
    boxShadow: "0 30px 80px rgba(0,0,0,0.25)",
  },
  screen: { flex: 1, borderRadius: 38, overflow: "hidden" },
  toggle: {
    flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40,
    borderRadius: 12, borderWidth: 1.5, borderColor: "#DEE3EB", paddingHorizontal: 10,
    backgroundColor: "#F1F4F8",
  },
  toggleOn: { borderColor: "#1769D8", backgroundColor: "#1769D80C" },
  toggleText: { fontSize: 13, fontWeight: "700", color: "#182238" },
  note: { fontSize: 11, color: "#5A6475", marginTop: 6, lineHeight: 15 },
  homeBar: {
    position: "absolute",
    bottom: 18,
    alignSelf: "center",
    width: 130,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(16,42,86,0.35)",
  },
  // The page behind the phone stays grey in every theme, so the panel keeps its own fixed colours.
  panel: {
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.55)",
    boxShadow: "0 12px 32px rgba(0,0,0,0.12)",
  },
  panelInner: { flexDirection: "row", flexWrap: "wrap", gap: 10, padding: 12, width: "100%" },
  category: {
    flexBasis: "47%",
    flexGrow: 1,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.75)",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingHorizontal: 12,
    gap: 6,
  },
  panelTitle: {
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
  factText: {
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
  signOutText: { fontSize: 12, fontWeight: "800", color: "#1B1F27" },
});
