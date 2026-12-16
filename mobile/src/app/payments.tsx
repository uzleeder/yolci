import { router, Stack } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Card, Empty, ErrorText, Loading, Money, Screen, Small, TopBar, goBack } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { tashkentDay, taxi } from "@/lib/taxi";
import { color, font, space } from "@/theme";

/** Payment history: every booking's amount and payment status, as the server records it. */
export default function Payments() {
  const { t, lang } = useApp();
  const { data, error } = useLoad(taxi.myBookings, 0);
  const rows = (data ?? []).filter((b) => !["rejected", "expired"].includes(b.status));
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title={t("payments")} onBack={goBack} />
      <Small>{t("payCash")}</Small>
      <ErrorText error={error} />
      {!data ? (
        !error && <Loading />
      ) : rows.length === 0 ? (
        <Empty text={t("nothingYet")} />
      ) : (
        rows.map((b) => (
          <Pressable key={b.id} accessibilityRole="button" onPress={() => router.push(`/booking/${b.id}`)}>
            <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
              <View style={{ flex: 1 }}>
                <Text style={[font.body, { fontWeight: "600" }]}>
                  {b.trip.origin_name} → {b.trip.destination_name}
                </Text>
                <Small>
                  {tashkentDay(b.trip.departs_at, lang)} · #{b.id.slice(0, 8).toUpperCase()}
                </Small>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Money amount={b.total} style={{ fontSize: 16 }} />
                <Text style={{ fontSize: 12, color: b.payment_status === "paid" ? color.success : color.muted }}>
                  {t(`pay.${b.payment_status}` as TxKey)}
                </Text>
              </View>
            </Card>
          </Pressable>
        ))
      )}
    </Screen>
  );
}
