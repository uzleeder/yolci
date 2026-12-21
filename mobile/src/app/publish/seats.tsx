/**
 * Step 3: how many seats, how much a seat, and how many of them are kept for women.
 *
 * The total at the bottom is what the ride would bring in if every seat sold. The design labels
 * it "If fully booked"; the note under it says in words that it counts seats nobody has booked,
 * because a number that size on a driver's screen is read as earnings unless it is told not to
 * be. Nothing here is a projection of demand -- Yölçi has none.
 */
import { router } from "expo-router";
import { View } from "react-native";
import { Button, Card, Field, Line, Money, Note, Small, Steps, Stepper, Tag } from "@/components/ui";
import { useApp } from "@/lib/state";
import { potentialTotal, setDraft, useDraft } from "@/lib/draft";
import { font, space } from "@/theme";
import { Text } from "react-native";
import { PublishStep } from "./_shell";

export default function PublishSeats() {
  const { t } = useApp();
  const draft = useDraft();
  const price = Number(draft.price) || 0;
  const ok = price > 0 && draft.seats >= 1;

  return (
    <PublishStep
      title={t("seatsAndPrice")}
      action={<Button label={t("reviewRide")} disabled={!ok} onPress={() => router.push("/publish/review")} />}
    >
      <Steps step={3} of={4} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Text style={font.h2}>{t("passengerSeats", { n: String(draft.seats) })}</Text>
      </View>
      <Card>
        <Stepper label={t("seats")} value={draft.seats} min={1} max={8} onChange={(n) => setDraft({ seats: n })} />
        <Stepper label={t("womenSeats")} value={draft.womenSeats} min={0} max={draft.seats} onChange={(n) => setDraft({ womenSeats: n })} />
        <Small>{t("womenPublish")}</Small>
      </Card>
      <Card>
        <Field
          label={t("pricePerSeat")}
          value={draft.price}
          onChangeText={(v) => setDraft({ price: v.replace(/\D/g, "").slice(0, 8) })}
          keyboardType="number-pad"
        />
        <Field label={t("note")} value={draft.note} onChangeText={(v) => setDraft({ note: v })} maxLength={280} />
      </Card>
      {price > 0 && (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Small>{t("ifFullyBooked")}</Small>
            <View style={{ flex: 1 }} />
            <Money amount={potentialTotal(draft)} />
          </View>
          <Line icon="pricetag-outline" value={`${draft.seats} × ${price.toLocaleString("ru-RU").replace(/\u00a0/g, " ")}`} label={t("pricePerSeat")} />
        </Card>
      )}
      <Note>{t("notAPromise")}</Note>
    </PublishStep>
  );
}
