/**
 * The ride is published. Everything on this screen is read back from the server.
 *
 * The design's version shows the route, the seats booked and the price. Those come from the
 * trip the API returned rather than from the draft that made it, so what the driver sees here
 * is what passengers will see -- including the seat count, which starts at zero and is the one
 * number on the screen nobody should be able to mistake for a booking.
 */
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { Button, Card, Line, Loading, Note, Small, Steps } from "@/components/ui";
import { SuccessTick } from "@/components/people";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { tashkentTime, taxi } from "@/lib/taxi";
import { space } from "@/theme";
import { PublishStep } from "./_shell";

export default function PublishDone() {
  const { t } = useApp();
  const { trip: id } = useLocalSearchParams<{ trip: string }>();
  const { data: trip } = useLoad(() => taxi.trip(id), 0);

  return (
    <PublishStep
      title={t("ridePublished")}
      onBack={() => router.replace("/(tabs)/driver")}
      action={
        <>
          <Button label={t("viewMyRides")} onPress={() => router.replace(`/driver-trip/${id}`)} />
          <Button kind="secondary" label={t("goHome")} onPress={() => router.replace("/(tabs)")} />
        </>
      }
    >
      <View style={{ alignItems: "center", paddingVertical: space.md }}>
        <SuccessTick />
      </View>
      {!trip ? (
        <Loading />
      ) : (
        <Card>
          <Line icon="radio-button-on" value={`${tashkentTime(trip.departs_at)} · ${trip.origin_name}`} label={trip.pickup_point?.name ?? trip.pickup_note ?? t("pickup")} />
          <Line icon="location" value={trip.destination_name} label={t("dropOff")} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Small>{t("seatsBooked")}</Small>
            <View style={{ flex: 1 }} />
            <Small>{`${trip.seats_total - trip.seats_free} / ${trip.seats_total}`}</Small>
          </View>
          <Steps step={trip.seats_total - trip.seats_free} of={trip.seats_total} label={false} />
          <Line icon="pricetag-outline" value={`${trip.seat_price.toLocaleString("ru-RU").replace(/\u00a0/g, " ")}`} label={t("pricePerSeat")} />
        </Card>
      )}
      <Note icon="notifications-outline">{t("bookingPing")}</Note>
    </PublishStep>
  );
}
