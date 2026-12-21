import { createElement } from "react";
import { Platform, Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect } from "expo-router";
import { Wordmark } from "@/components/ui";
import { INTER } from "@/lib/typeface";
import { useApp } from "@/lib/state";

const phones = [
  { role: "passenger", url: "/preview" },
  { role: "tabDriver", url: "/preview-driver" },
] as const;

/** Each frame runs the real app with an independent session. Scaling keeps the same phone layout. */
export default function Compare() {
  const { width, height } = useWindowDimensions();
  const { t } = useApp();
  if (Platform.OS !== "web") return <Redirect href="/(tabs)" />;
  const gap = width < 720 ? 14 : 30;
  const scale = Math.max(0.1, Math.min((width - 3 * gap) / 818, (height - 118) / 868, 1));
  return (
    <LinearGradient colors={["#030A22", "#102E70", "#041131"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }}
      style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 17 }}>
      <Wordmark size={30} tint="white" />
      <View style={{ flexDirection: "row", gap }}>
        {phones.map(({ role, url }) => (
          <View key={role} style={{ alignItems: "center", gap: 10 }}>
            <Text accessibilityRole="header" style={{ fontFamily: INTER.bold, fontSize: 17, color: "white" }}>{t(role)}</Text>
            <View style={{ width: scale * 409, height: scale * 868 }}>
              <View style={{ width: 409, height: 868, transformOrigin: "top left", transform: [{ scale }],
                padding: 8, borderRadius: 48, backgroundColor: "#030719", boxShadow: "0 0 0 2px #90A6CE88, 0 14px 40px #0006" }}>
                {createElement("iframe", {
                  src: url, title: t(role), name: role === "passenger" ? "tbor-passenger" : "tbor-driver",
                  style: { display: "block", width: 393, height: 852, border: 0, borderRadius: 40, background: "#E7F1FF" },
                })}
                <View pointerEvents="none" style={{ position: "absolute", bottom: 16, height: 5, width: 116, borderRadius: 4, alignSelf: "center", backgroundColor: "#14295099" }} />
              </View>
            </View>
          </View>
        ))}
      </View>
    </LinearGradient>
  );
}
