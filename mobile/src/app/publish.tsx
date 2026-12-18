import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Card, DateChips, ErrorText, Field, PlacePicker, Screen, Small, Stepper, TimeField, validTime, TopBar, goBack } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { tashkentDate, tashkentIso, taxi, type PickupPoint, type Place } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Create a journey: route, pickup point, day and time, seats, price per seat. */
export default function Publish() {
  const { t, config } = useApp();
  const [places, setPlaces] = useState<Place[]>([]);
  const [origin, setOrigin] = useState(config?.default_origin_id ?? "");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState(tashkentDate(1));
  const [time, setTime] = useState("08:00");
  const [seats, setSeats] = useState(4);
  // How many of those seats this driver keeps for women. Zero unless they say otherwise.
  const [womenSeats, setWomenSeats] = useState(0);
  const [price, setPrice] = useState("");
  const [points, setPoints] = useState<PickupPoint[]>([]);
  const [point, setPoint] = useState<string | null>(null);
  const [pickupNote, setPickupNote] = useState("");
  const [note, setNote] = useState("");
  const action = useAction();

  useEffect(() => {
    taxi.places().then(setPlaces).catch(() => setPlaces([]));
  }, []);
  useEffect(() => {
    setPoint(null);
    if (origin) taxi.pickupPoints(origin).then(setPoints).catch(() => setPoints([]));
  }, [origin]);

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title={t("publishTrip")} onBack={goBack} />
      <Card>
        <PlacePicker label={t("from")} value={origin} onChange={setOrigin} places={places} />
        <PlacePicker label={t("to")} value={destination} onChange={setDestination} places={places} />
        {points.length > 0 && (
          <View style={{ gap: space.xs }}>
            <Text style={{ fontFamily: INTER.bold, fontSize: 13, color: color.muted, fontWeight: "600" }}>{t("pickup")}</Text>
            {points.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: point === p.id }}
                onPress={() => setPoint(point === p.id ? null : p.id)}
                style={{ padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: point === p.id ? color.primary : color.line, backgroundColor: point === p.id ? color.ice : color.surface }}
              >
                <Text style={font.body}>{p.name}</Text>
                {p.note && <Small>{p.note}</Small>}
              </Pressable>
            ))}
          </View>
        )}
        <Field label={t("pickupNote")} value={pickupNote} onChangeText={setPickupNote} maxLength={280} />
        <DateChips label={t("date")} value={date} onChange={setDate} />
        <TimeField label={t("departure")} value={time} onChange={setTime} />
        <Stepper label={t("seats")} value={seats} onChange={(n) => { setSeats(n); setWomenSeats((w) => Math.min(w, n)); }} />
        <Stepper label={t("womenSeats")} value={womenSeats} min={0} max={seats} onChange={setWomenSeats} />
        <Small>{t("womenPublish")}</Small>
        <Field label={t("seatPrice")} value={price} onChangeText={(v) => setPrice(v.replace(/\D/g, ""))} keyboardType="number-pad" />
        <Field label={t("note")} value={note} onChangeText={setNote} maxLength={280} />
        <ErrorText error={action.error} />
        {(["publish", "draft"] as const).map((mode) => (
        <Button
          key={mode}
          kind={mode === "publish" ? "primary" : "secondary"}
          icon={mode === "publish" ? "paper-plane" : "document-text-outline"}
          label={mode === "publish" ? t("publish") : t("saveDraft")}
          busy={action.busy}
          disabled={!origin || !destination || !price || !validTime(time)}
          onPress={async () => {
            const trip = await action.run(() =>
              taxi.createTrip({
                origin_id: origin,
                destination_id: destination,
                departs_at: tashkentIso(date, time),
                seats,
                women_seats: womenSeats,
                seat_price: Number(price),
                pickup_point_id: point,
                pickup_note: pickupNote.trim() || null,
                note: note.trim() || null,
                publish: mode === "publish",
              }),
            );
            if (trip) router.replace(`/driver-trip/${trip.id}`);
          }}
        />
        ))}
      </Card>
    </Screen>
  );
}
