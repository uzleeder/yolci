import { useState } from "react";
import { router, Stack } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { PageBackground } from "@/components/Glass";
import { BoardHeader, BoardNote, BoardRow } from "@/components/boards";
import { Button, Card, Empty, ErrorText, Loading, Money, Small, goBack } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { stays, type Stay } from "@/lib/stays";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { INTER } from "@/lib/typeface";
import { color, radius, space } from "@/theme";

const TONE: Record<string, [string, string]> = {
  requested: ["#794109", "#FFE9C6"],
  confirmed: ["#00654D", "#C7FAE9"],
  declined: ["#B50E32", "#FFE1E7"],
  cancelled: ["#425A7C", "#EEF1F6"],
  completed: ["#425A7C", "#EEF1F6"],
  expired: ["#425A7C", "#EEF1F6"],
};

/** What a guest has asked of which house, and what each house said back. */
export default function MyStays() {
  const { t } = useApp();
  const { data, error, reload } = useLoad(stays.mine, 0);

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageBackground />
      <BoardHeader title={t("stayMine")} onBack={goBack} />
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: 0, paddingBottom: 140, gap: space.lg }}>
        <Button label={t("stayBrowse")} icon="bed-outline" onPress={() => router.navigate("/stays")} />
        <ErrorText error={error} />
        {!data ? (
          !error && <Loading />
        ) : data.length === 0 ? (
          <Empty text={t("nothingYet")} />
        ) : (
          data.map((stay) => <Row key={stay.id} stay={stay} onChange={reload} />)
        )}
        <BoardNote text={t("stayNotBooked")} />
      </ScrollView>
    </View>
  );
}

function Row({ stay, onChange }: { stay: Stay; onChange: () => void }) {
  const { t } = useApp();
  const action = useAction();
  const [confirm, setConfirm] = useState(false);
  const [fg, bg] = TONE[stay.status] ?? [color.muted, "#EEF1F6"];
  const open = stay.status === "requested" || stay.status === "confirmed";
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.md }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontFamily: INTER.bold, fontSize: 17, fontWeight: "700", color: color.text }}>{stay.property_name}</Text>
          <Small>
            {stay.room_name} · {stay.from_date} → {stay.to_date}
          </Small>
        </View>
        <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 5 }}>
          <Text style={{ fontFamily: INTER.bold, fontSize: 12, fontWeight: "700", color: fg }}>{t(`stay.${stay.status}` as TxKey)}</Text>
        </View>
      </View>

      <Card style={{ paddingVertical: 0 }}>
        <BoardRow icon="moon-outline" label={t("stayNights").replace("{n}", String(stay.nights))} value={<Money amount={stay.total} />} />
        <BoardRow
          icon={stay.card_last4 ? "card-outline" : "cash-outline"}
          label={stay.card_last4 ? `•••• ${stay.card_last4}` : t("stayPayOnArrival")}
          last
        />
      </Card>

      {stay.free_cancel_until ? <Small>{t("stayFreeCancel").replace("{d}", stay.free_cancel_until)}</Small> : null}
      <Small>{t("stayCall")}: {stay.phone}</Small>

      <ErrorText error={action.error} />
      {open && !confirm && <Button kind="secondary" label={t("telegramCancel")} onPress={() => setConfirm(true)} />}
      {open && confirm && (
        <>
          <Button label={t("back")} disabled={action.busy} onPress={() => setConfirm(false)} />
          <Button
            kind="danger"
            label={t("stayCancelCheck")}
            busy={action.busy}
            onPress={async () => {
              await action.run(() => stays.cancel(stay.id));
              onChange();
            }}
          />
        </>
      )}
    </Card>
  );
}
