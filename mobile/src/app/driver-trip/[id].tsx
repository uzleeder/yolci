import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Card, Empty, ErrorText, H2, Loading, Money, Screen, Small, Status, Title, TopBar, goBack } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { tashkentDay, tashkentTime, taxi } from "@/lib/taxi";
import { color, font, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** One of the driver's journeys: passengers' bookings and the journey's status. */
export default function DriverTrip() {
  const { t, lang } = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(async () => {
    const trips = await taxi.myTrips();
    const trip = trips.find((x) => x.id === id);
    return { trip, bookings: trip ? await taxi.tripBookings(id) : [] };
  }, [id]);
  const { data, error, reload } = useLoad(load);
  const action = useAction();
  if (!data) return <Screen>{error ? <ErrorText error={error} /> : <Loading />}</Screen>;
  const { trip, bookings } = data;
  if (!trip) return <Screen><Empty text={t("nothingYet")} /></Screen>;
  const act = async (a: "board" | "start" | "complete" | "cancel") => {
    await action.run(() => taxi.tripAction(trip.id, a));
    reload();
  };
  const live = bookings.filter((b) => ["pending", "awaiting_payment", "confirmed", "completed", "no_show"].includes(b.status));

  return (
    <Screen onRefresh={reload}>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title={`${trip.origin_name} → ${trip.destination_name}`} onBack={goBack} />
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Title>{tashkentTime(trip.departs_at)}</Title>
          <Status status={trip.status} />
        </View>
        <Small>{tashkentDay(trip.departs_at, lang)}</Small>
        <Text style={font.h2}>
          {trip.origin_name} → {trip.destination_name}
        </Text>
        <Money amount={trip.seat_price} />
        <Small>
          {t("perSeat")} · {t("seatsFree", { n: trip.seats_free })}
        </Small>
      </Card>
      <H2>{t("bookings")}</H2>
      {live.length === 0 ? (
        <Empty text={t("noBookings")} />
      ) : (
        live.map((b) => (
          <Pressable key={b.id} accessibilityRole="button" onPress={() => router.push(`/booking/${b.id}`)}>
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700" }]}>
                  {b.other.name ?? "—"} · {b.seats} {t("seats").toLowerCase()}
                </Text>
                <Status status={b.status} />
              </View>
              {b.other.phone && <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700" }}>{b.other.phone}</Text>}
              {b.status === "pending" && b.respond_by && <Small>{t("respondBy", { time: tashkentTime(b.respond_by) })}</Small>}
            </Card>
          </Pressable>
        ))
      )}
      <ErrorText error={action.error} />
      {(trip.status === "published" || trip.status === "full" || trip.status === "boarding") && (
        <View style={{ gap: space.sm }}>
          {trip.status !== "boarding" && <Button kind="secondary" icon="people" label={t("board")} busy={action.busy} onPress={() => act("board")} />}
          <Button label={t("start")} busy={action.busy} onPress={() => act("start")} />
          <Button kind="danger" label={t("cancelTrip")} busy={action.busy} onPress={() => act("cancel")} />
        </View>
      )}
      {trip.status === "in_progress" && <Button label={t("complete")} busy={action.busy} onPress={() => act("complete")} />}
      {trip.status === "draft" && (
        <View style={{ gap: space.sm }}>
          <Button
            label={t("publish")}
            icon="paper-plane"
            busy={action.busy}
            onPress={async () => {
              await action.run(() => taxi.publishTrip(trip.id));
              reload();
            }}
          />
          <Button
            kind="danger"
            label={t("remove")}
            busy={action.busy}
            onPress={async () => {
              const ok = await action.run(async () => {
                await taxi.deleteDraft(trip.id);
                return true;
              });
              if (ok) router.back();
            }}
          />
        </View>
      )}
    </Screen>
  );
}
