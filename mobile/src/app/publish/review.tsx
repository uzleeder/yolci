/**
 * Step 4: the whole ride on one screen, then publish.
 *
 * Every line here is a link back to the step that set it, which is the design's arrangement and
 * the reason a review screen earns its place: a driver who spots a wrong price fixes it without
 * walking the chain again.
 *
 * The departure time is shown; no arrival time is. The server stores none, and a guess over
 * the Sariosiyo pass would be read as a promise.
 */
import { useEffect, useState } from "react";
import { router } from "expo-router";
import { View } from "react-native";
import { Button, Card, ErrorText, Line, Money, Note, Small, Steps, Tag } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { potentialTotal, useDraft } from "@/lib/draft";
import { tashkentDay, tashkentIso, taxi, type PickupPoint, type Place } from "@/lib/taxi";
import { space } from "@/theme";
import { PublishStep } from "./_shell";

export default function PublishReview() {
  const { t, lang, me, driverStatus } = useApp();
  const draft = useDraft();
  const publish = useAction();
  const [places, setPlaces] = useState<Place[]>([]);
  const [points, setPoints] = useState<PickupPoint[]>([]);

  useEffect(() => {
    taxi.places().then(setPlaces).catch(() => setPlaces([]));
    if (draft.origin) taxi.pickupPoints(draft.origin).then(setPoints).catch(() => setPoints([]));
  }, [draft.origin]);

  const name = (id: string) => places.find((p) => p.id === id)?.name ?? "";
  const point = points.find((p) => p.id === draft.pickupPointId) ?? null;
  const price = Number(draft.price) || 0;

  const send = async (go: boolean) => {
    if (!me) return router.push("/login");
    if (driverStatus !== "approved") return router.push("/(tabs)/driver");
    const trip = await publish.run(() =>
      taxi.createTrip({
        origin_id: draft.origin,
        destination_id: draft.destination,
        departs_at: tashkentIso(draft.date, draft.time),
        seats: draft.seats,
        women_seats: draft.womenSeats,
        seat_price: price,
        pickup_point_id: draft.pickupPointId,
        pickup_note: draft.pickupNote.trim() || null,
        note: draft.note.trim() || null,
        publish: go,
      }),
    );
    if (trip) router.replace(go ? `/publish/done?trip=${trip.id}` : `/driver-trip/${trip.id}`);
  };

  return (
    <PublishStep
      title={t("reviewRide")}
      action={
        <>
          <ErrorText error={publish.error} />
          <Button label={t(me ? "publishRide" : "signIn")} busy={publish.busy} onPress={() => send(true)} />
          {me && <Button kind="secondary" label={t("saveDraft")} busy={publish.busy} onPress={() => send(false)} />}
          <Button kind="secondary" label={t("editRoute")} onPress={() => router.push("/publish?again=1")} />
        </>
      }
    >
      <Steps step={4} of={4} />
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Small>{tashkentDay(`${draft.date}T07:00:00Z`, lang)}</Small>
          <View style={{ flex: 1 }} />
          <Tag label={t("fixedTime")} tone="good" />
        </View>
        <Line icon="radio-button-on" value={`${draft.time} · ${name(draft.origin)}`} label={point?.name ?? (draft.pickupNote || t("pickup"))} onPress={() => router.push("/publish?again=1")} />
        <Line icon="location" value={name(draft.destination)} label={t("dropOff")} onPress={() => router.push("/publish?again=1")} />
      </Card>
      <Card>
        <Line icon="people-outline" value={t("passengerSeats", { n: String(draft.seats) })} label={draft.womenSeats ? t("womenSeats") + `: ${draft.womenSeats}` : undefined} onPress={() => router.push("/publish/seats")} />
        <Line icon="pricetag-outline" value={`${draft.seats} × ${price.toLocaleString("ru-RU").replace(/\u00a0/g, " ")}`} label={t("pricePerSeat")} onPress={() => router.push("/publish/seats")} />
        {draft.note ? <Line icon="document-text-outline" value={draft.note} label={t("note")} onPress={() => router.push("/publish/seats")} /> : null}
      </Card>
      <Card>
        <Small>{t("ifFullyBooked")}</Small>
        <Money amount={potentialTotal(draft)} />
      </Card>
      <Note>{t("notAPromise")}</Note>
    </PublishStep>
  );
}
