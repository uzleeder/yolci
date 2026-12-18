import { router, Stack } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { PageBackground } from "@/components/Glass";
import { BoardHeader, BoardNote, BoardRow, Sheet } from "@/components/boards";
import { Button, Card, Empty, ErrorText, Loading, Money, Small, goBack } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { BRANDS } from "@/lib/cards";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { tashkentDay, taxi } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/**
 * Payments, from board 13: how the ride is paid for, then what has been paid.
 *
 * The methods come from the server (`config.payment_methods`), never from this file. Cash is
 * always there because cash is what the pilot actually runs on.
 *
 * Saved cards are preferences only. This screen does not process transactions.
 */
export default function Payments() {
  const { t, lang, config } = useApp();
  const { data, error } = useLoad(taxi.myBookings, 0);
  const cards = useLoad(taxi.cards, 0);
  const rows = (data ?? []).filter((b) => !["rejected", "expired"].includes(b.status));
  const online = config?.payment_methods ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageBackground />
      <BoardHeader title={t("payments")} onBack={goBack} />
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: 0, paddingBottom: 140, gap: space.lg }}>
        <Sheet>
          <Text style={font.h2} accessibilityRole="header">
            {t("howPay")}
          </Text>
          <View
            style={{ flexDirection: "row", alignItems: "center", gap: space.md, borderWidth: 2, borderColor: color.primary, borderRadius: radius.lg, padding: space.md }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: INTER.bold, fontSize: 16, fontWeight: "800", color: color.text }}>{t("payCashRow")}</Text>
              <Small>{t("payCashNote")}</Small>
            </View>
            <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color.primary, alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: color.primary }} />
            </View>
          </View>

          {online.length > 0 && (
            <Card style={{ paddingVertical: 0 }}>
              {online.map((m, i) => (
                <BoardRow key={m} icon="card-outline" label={t(`method.${m}` as TxKey)} last={i === online.length - 1} />
              ))}
            </Card>
          )}

          <Card style={{ paddingVertical: 0 }}>
            {cards.error ? (
              <View style={{ gap: space.sm, paddingVertical: space.md }}>
                <ErrorText error={cards.error} />
                <Button kind="secondary" label={t("retry")} onPress={cards.reload} busy={cards.busy} />
              </View>
            ) : !cards.data ? <Loading /> : null}
            {(cards.data ?? []).map((c) => (
              <BoardRow
                key={c.id}
                icon="card"
                label={`${c.brand === "other" ? "" : BRANDS[c.brand] + " "}•••• ${c.last4}`}
                onPress={() => router.push("/cards")}
                detail={`${String(c.expires_month).padStart(2, "0")}/${String(c.expires_year).slice(-2)}`}
                value={c.is_default ? <Small>{t("cardDefault")}</Small> : undefined}
              />
            ))}
            <BoardRow icon="add-circle-outline" label={t("addCard")} onPress={() => router.push("/cards?mode=add")} last />
          </Card>
          <BoardNote text={t("cardNoCharge")} />
        </Sheet>

        <Text style={font.h2} accessibilityRole="header">
          {t("payHistory")}
        </Text>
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
                  <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700" }]}>
                    {b.trip.origin_name} → {b.trip.destination_name}
                  </Text>
                  <Small>
                    {tashkentDay(b.trip.departs_at, lang)} · #{b.id.slice(0, 8).toUpperCase()}
                  </Small>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Money amount={b.total} style={{ fontFamily: INTER.regular, fontSize: 17 }} />
                  <Text style={{ fontFamily: INTER.bold, fontSize: 12, fontWeight: "700", color: b.payment_status === "paid" ? color.success : color.muted }}>
                    {t(`pay.${b.payment_status}` as TxKey)}
                  </Text>
                </View>
              </Card>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}
