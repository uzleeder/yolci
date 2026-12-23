import { useState } from "react";
import { router, Stack } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { BoardRow } from "@/components/boards";
import { StayCard, StayCircle, StayNote, StayPage, StayTop } from "@/components/stays";
import { Button, ErrorText, Icon, Loading, Money, Small, goBack } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { stays, type Stay } from "@/lib/stays";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { INTER } from "@/lib/typeface";
import { color, drop, radius, space, stay } from "@/theme";

const TONE: Record<string, [string, string]> = {
  requested: ["#794109", "#FFE9C6"],
  confirmed: ["#00654D", "#C7FAE9"],
  declined: ["#B50E32", "#FFE1E7"],
  cancelled: ["#6A544A", "#F4EDE6"],
  completed: ["#6A544A", "#F4EDE6"],
  expired: ["#6A544A", "#F4EDE6"],
};

/** What a guest has asked of which house, and what each house said back. */
export default function MyStays() {
  const { t } = useApp();
  const { data, error, reload } = useLoad(stays.mine, 0);

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <StayPage />
      <StayTop title={t("stayMyBookings")} left={<StayCircle icon="chevron-back" label={t("back")} onPress={goBack} />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 140, gap: 15 }}>
        {/* The design's three-way switch. Each one goes somewhere real: the first two to the
            trips screen on the tab they name, the third being this screen. */}
        <View style={seg()}>
          <SegTab label={t("upcoming")} onPress={() => router.navigate("/(tabs)/trips")} />
          <SegTab label={t("completed")} onPress={() => router.navigate("/(tabs)/trips?tab=completed")} />
          <SegTab label={t("stayHotels")} on />
        </View>

        <ErrorText error={error} />
        {!data ? (
          !error && <Loading />
        ) : data.length === 0 ? (
          <StayCard tone="wash" style={{ alignItems: "center", gap: space.md, paddingVertical: 34 }}>
            <Icon name="bed-outline" size={40} tint={stay.link} />
            <Text style={{ fontFamily: INTER.bold, fontSize: 18, fontWeight: "700", color: stay.ink, letterSpacing: -0.45 }}>
              {t("stayNoneYet")}
            </Text>
          </StayCard>
        ) : (
          data.map((row) => <Row key={row.id} stay={row} onChange={reload} />)
        )}

        <Button label={t("stayBrowse")} icon="bed-outline" onPress={() => router.navigate("/stays")} />
        <StayNote>{t("stayNotBooked")}</StayNote>
      </ScrollView>
    </View>
  );
}

// A function, not an object. Read once at module load it would copy whichever palette happened
// to be in force then and keep it for the session, which is how this had the day's pale fill
// on the night theme.
const seg = () => ({
  flexDirection: "row" as const,
  gap: 4,
  padding: 4,
  borderRadius: 40,
  backgroundColor: color.btnGlass,
  boxShadow: `inset 1px 2px 7px ${drop(0.1)}`,
});

function SegTab({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: Boolean(on) }}
      disabled={on}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 38,
        borderRadius: 24,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: on ? stay.picked : "transparent",
      }}
    >
      <Text
        style={{
          fontFamily: INTER.bold,
          fontSize: 14,
          fontWeight: "700",
          letterSpacing: -0.45,
          color: on ? "#FFFFFF" : stay.sub,
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function Row({ stay, onChange }: { stay: Stay; onChange: () => void }) {
  const { t } = useApp();
  const action = useAction();
  const [confirm, setConfirm] = useState(false);
  const [fg, bg] = TONE[stay.status] ?? [color.muted, "#EEF1F6"];
  const open = stay.status === "requested" || stay.status === "confirmed";
  return (
    <StayCard tone="wash" style={{ gap: space.md, padding: 15 }}>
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

      <StayCard tone="flat" style={{ paddingHorizontal: 13 }}>
        <BoardRow icon="moon-outline" label={t("stayNights").replace("{n}", String(stay.nights))} value={<Money amount={stay.total} />} />
        <BoardRow
          icon={stay.card_last4 ? "card-outline" : "cash-outline"}
          label={stay.card_last4 ? `•••• ${stay.card_last4}` : t("stayPayOnArrival")}
          last
        />
      </StayCard>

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
    </StayCard>
  );
}
