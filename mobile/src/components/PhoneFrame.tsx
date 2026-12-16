import type { ReactNode } from "react";
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { ThemePicker } from "@/components/ui";
import { useApp } from "@/lib/state";
import { color } from "@/theme";

/**
 * Browser preview only: on a wide screen the app is shown inside a phone-shaped frame on a grey
 * page, with the theme switch beside it for demos. Phones (and narrow browser windows) get the app
 * as is; there the theme is chosen in Profile.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const { t } = useApp();
  if (Platform.OS !== "web" || width < 520) return <>{children}</>;
  const side = width >= 820; // room for the panel beside the phone; otherwise above it
  const frameHeight = Math.min(844, height - (side ? 48 : 190));
  const panel = (
    <View style={[styles.panel, { width: side ? 230 : 390 }]} accessibilityLabel={t("theme")}>
      <Text style={styles.panelTitle}>{t("theme")}</Text>
      <ThemePicker column={side} />
    </View>
  );
  return (
    <View style={[styles.page, { flexDirection: side ? "row" : "column", gap: side ? 32 : 16 }]}>
      {!side && panel}
      <View style={[styles.phone, { height: frameHeight }]}>
        <View style={[styles.screen, { backgroundColor: color.background }]}>{children}</View>
        <View style={styles.homeBar} pointerEvents="none" />
      </View>
      {side && panel}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#C4C4C4", alignItems: "center", justifyContent: "center" },
  phone: {
    width: 390,
    borderRadius: 48,
    padding: 10,
    backgroundColor: "#1B1F27",
    boxShadow: "0 30px 80px rgba(0,0,0,0.25)",
  },
  screen: { flex: 1, borderRadius: 38, overflow: "hidden" },
  homeBar: { position: "absolute", bottom: 18, alignSelf: "center", width: 130, height: 5, borderRadius: 3, backgroundColor: "rgba(16,42,86,0.35)" },
  panel: { gap: 12, padding: 16, borderRadius: 24, backgroundColor: "rgba(255,255,255,0.55)", boxShadow: "0 12px 32px rgba(0,0,0,0.12)" },
  panelTitle: { fontSize: 15, fontWeight: "800", color: "#1B1F27" },
});
