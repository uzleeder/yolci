import { Ionicons } from "@expo/vector-icons";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Card, Screen, TopBar } from "@/components/ui";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { color, font, space } from "@/theme";
import { INTER } from "@/lib/typeface";

const QUESTIONS: [TxKey, TxKey][] = [
  ["faq4q", "faq4a"],
  ["faq5q", "faq5a"],
  ["faq6q", "cancelRules"],
  ["faq1q", "faq1a"],
  ["faq2q", "faq2a"],
  ["faq3q", "faq3a"],
];

/** FAQ: each question opens its answer. */
export default function Faq() {
  const { t } = useApp();
  const [open, setOpen] = useState<TxKey | null>(null);
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title={t("faqs")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/support"))} />
      {QUESTIONS.map(([q, a]) => {
        const on = open === q;
        return (
          <Card key={q} style={{ padding: 0, gap: 0 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOpen(on ? null : q)} style={{ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, minHeight: 56 }}>
              <Text style={[font.body, { fontFamily: INTER.bold, flex: 1, fontWeight: "700" }]}>{t(q)}</Text>
              <Ionicons name={on ? "chevron-down" : "chevron-forward"} size={18} color={color.muted} />
            </Pressable>
            {on && (
              <View style={{ paddingHorizontal: space.lg, paddingBottom: space.lg }}>
                <Text style={[font.body, { color: color.muted }]}>{t(a)}</Text>
              </View>
            )}
          </Card>
        );
      })}
      <Pressable accessibilityRole="button" onPress={() => router.push("/support")} style={{ alignItems: "center", padding: space.md }}>
        <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700" }}>{t("contactSupport")}</Text>
      </Pressable>
    </Screen>
  );
}
