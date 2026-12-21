/**
 * The sandbox checkout, where the test gateway's checkout URL leads.
 *
 * This stands in for a payment provider's own page. No money moves and no card is involved: the
 * gateway is the development sandbox, which `Settings` refuses in production, and the endpoint it
 * calls, POST /taxi/payments/test/{id}/complete, is not served there either. It exists so the
 * payment path can be exercised end to end -- start, confirm or fail, and the booking's payment
 * status moving with it -- instead of ending at a link to nowhere.
 *
 * It is not a model for a real gateway page. A live method (Click, Uzum Pay) sends the passenger
 * to that provider's own hosted page, and Yölçi never sees a card number.
 */
import { useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { BoardButton, BoardHeader, BoardNote, Sheet } from "@/components/boards";
import { Card, ErrorText, Money, Screen, Small, Title, goBack } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { taxi } from "@/lib/taxi";
import { color, font, space } from "@/theme";
import { INTER } from "@/lib/typeface";

export default function SandboxCheckout() {
  const { t } = useApp();
  const { id, amount } = useLocalSearchParams<{ id: string; amount?: string }>();
  const action = useAction();
  const [done, setDone] = useState<"paid" | "failed" | null>(null);

  const finish = async (paid: boolean) => {
    const booking = await action.run(() => taxi.completeTestPayment(id, paid));
    if (!booking) return;
    setDone(paid ? "paid" : "failed");
    if (paid) setTimeout(() => router.replace(`/booking/${booking.id}`), 900);
  };

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <BoardHeader title={t("sandboxTitle")} onBack={goBack} />
      <Sheet>
        <Title>{t("sandboxHead")}</Title>
        <BoardNote tone="warn" text={t("sandboxWhat")} />
        {amount ? (
          <Card style={{ alignItems: "center", gap: space.xs }}>
            <Small>{t("amount")}</Small>
            <Money amount={Number(amount)} style={{ fontFamily: INTER.regular, fontSize: 26 }} />
          </Card>
        ) : null}
        {done ? (
          <Card style={{ alignItems: "center", gap: space.xs }}>
            <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "800", color: done === "paid" ? color.success : color.error }]}>
              {t(done === "paid" ? "sandboxPaid" : "sandboxFailed")}
            </Text>
          </Card>
        ) : (
          <View style={{ gap: space.sm }}>
            <BoardButton label={t("sandboxConfirm")} icon="checkmark-circle" busy={action.busy} onPress={() => finish(true)} />
            <BoardButton tone="danger" label={t("sandboxFail")} icon="close-circle" busy={action.busy} onPress={() => finish(false)} />
            <BoardButton tone="ghost" label={t("close")} icon="arrow-back" onPress={goBack} />
          </View>
        )}
        <ErrorText error={action.error} />
      </Sheet>
    </Screen>
  );
}
