import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { Button, Card, DateChips, ErrorText, Field, PlacePicker, Screen, Small, Stepper, TimeField, Title, validTime, goBack } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { tashkentDate, tashkentIso, taxi, type Place } from "@/lib/taxi";
import { color, font, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Ask drivers: the passenger's route and time window; drivers answer with a price. */
export default function RequestScreen() {
  const { t, config } = useApp();
  const p = useLocalSearchParams<{ origin?: string; destination?: string; date?: string; seats?: string }>();
  const [places, setPlaces] = useState<Place[]>([]);
  const [origin, setOrigin] = useState(p.origin ?? "");
  const [destination, setDestination] = useState(p.destination ?? "");
  const [date, setDate] = useState(p.date ?? tashkentDate(1));
  const [from, setFrom] = useState("08:00");
  const [until, setUntil] = useState("12:00");
  const [seats, setSeats] = useState(Number(p.seats) || 1);
  const [wholeCar, setWholeCar] = useState(false);
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const action = useAction();
  const [sent, setSent] = useState(false);

  useEffect(() => {
    taxi.places().then(setPlaces).catch(() => setPlaces([]));
  }, []);

  if (sent) {
    return (
      <Screen>
        <Card style={{ alignItems: "center" }}>
          <Text style={{ fontFamily: INTER.regular, fontSize: 48 }}>📨</Text>
          <Text style={[font.body, { textAlign: "center" }]}>{t("requestSent")}</Text>
        </Card>
        <Button label={t("tabTrips")} onPress={() => router.replace("/(tabs)/trips")} />
      </Screen>
    );
  }

  const ok = origin && destination && validTime(from) && validTime(until);
  return (
    <Screen title={t("tabRequest")} onBack={goBack}>
      <Stack.Screen options={{ headerShown: false }} />
      <Title>{t("tabRequest")}</Title>
      <Card>
        <PlacePicker label={t("from")} value={origin} onChange={setOrigin} places={places} />
        <PlacePicker label={t("to")} value={destination} onChange={setDestination} places={places} />
        <DateChips label={t("date")} value={date} onChange={setDate} />
        <View style={{ flexDirection: "row", gap: space.md }}>
          <View style={{ flex: 1 }}>
            <TimeField label={t("earliest")} value={from} onChange={setFrom} />
          </View>
          <View style={{ flex: 1 }}>
            <TimeField label={t("latest")} value={until} onChange={setUntil} />
          </View>
        </View>
        <Stepper label={t("seats")} value={seats} onChange={setSeats} />
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: wholeCar }} onPress={() => setWholeCar(!wholeCar)} style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48 }}>
          <Switch value={wholeCar} onValueChange={setWholeCar} trackColor={{ true: color.primary }} />
          <Text style={font.body}>{t("wholeCar")}</Text>
        </Pressable>
        <Field label={t("wantedPrice")} value={price} onChangeText={(v) => setPrice(v.replace(/\D/g, ""))} keyboardType="number-pad" />
        <Field label={t("note")} value={note} onChangeText={setNote} maxLength={280} />
        <ErrorText error={action.error} />
        <Button
          label={t("sendRequest")}
          disabled={!ok}
          busy={action.busy}
          onPress={async () => {
            const r = await action.run(() =>
              taxi.createRequest({
                origin_id: origin,
                destination_id: destination,
                earliest_at: tashkentIso(date, from),
                latest_at: tashkentIso(date, until),
                seats,
                whole_car: wholeCar,
                wanted_price: price ? Number(price) : null,
                note: note.trim() || null,
              }),
            );
            if (r) setSent(true);
          }}
        />
        <Small>{t(config?.home_routes_only ? "pilotHome" : "pilot")}</Small>
      </Card>
    </Screen>
  );
}
