import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { BoardChip, BoardMeter, BoardRow, RouteTimeline } from "@/components/boards";
import { Avatar } from "@/components/people";
import { Button, Card, Empty, ErrorText, Field, H2, Loading, Money, Note, Screen, Small, Status, Tag, goBack } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { tashkentDay, tashkentTime, taxi, type Booking } from "@/lib/taxi";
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
  if (!data) return <Screen surface="drive">{error ? <ErrorText error={error} /> : <Loading />}</Screen>;
  const { trip, bookings } = data;
  if (!trip) return <Screen surface="drive"><Empty text={t("nothingYet")} /></Screen>;
  const act = async (a: "board" | "start" | "complete" | "cancel") => {
    await action.run(() => taxi.tripAction(trip.id, a));
    reload();
  };
  const live = bookings.filter((b) => ["awaiting_payment", "confirmed", "completed", "no_show"].includes(b.status));
  // Counted from the bookings themselves, so it says what is really taken rather than what the
  // trip was published with.
  const taken = live.reduce((n, b) => n + b.seats, 0);
  // Step 04 of the pilot document: "Show 2 of 2 present." Expected means a confirmed booking;
  // somebody already marked a no-show is accounted for and is not still being waited on.
  const expecting = live.filter((b) => b.status === "confirmed");
  const aboard = expecting.filter((b) => b.boarded_at);
  const waiting = expecting.length - aboard.length;

  return (
    <Screen surface="drive" onRefresh={reload} title={`${trip.origin_name} → ${trip.destination_name}`} onBack={goBack}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* The trip, as the design lays it out: when and whether it is on time, the road it takes,
          then how full the car is. */}
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.sm }}>
          <BoardChip label={tashkentDay(trip.departs_at, lang)} icon="calendar-outline" />
          <Status status={trip.status} />
        </View>
        <RouteTimeline
          fromTime={tashkentTime(trip.departs_at)}
          fromPlace={trip.origin_name}
          fromDetail={trip.pickup_point?.name ?? undefined}
          toTime="—"
          toPlace={trip.destination_name}
        />
        <View style={{ height: 1, backgroundColor: color.line }} />
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Small>{t("seatsTaken")}</Small>
          <Text style={{ fontFamily: INTER.bold, fontSize: 15.5, fontWeight: "700", color: color.text }}>
            {taken} / {trip.seats_total}
          </Text>
        </View>
        <BoardMeter filled={taken} of={trip.seats_total} />
      </Card>

      <Card style={{ paddingVertical: 0 }}>
        <BoardRow icon="people-outline" label={t("bookingCount", { n: live.length })} detail={t("passengers", { n: taken })} />
        {trip.pickup_point?.name ? <BoardRow icon="location-outline" label={trip.pickup_point.name} /> : null}
        <BoardRow icon="cash-outline" label={t("perSeat")} value={<Money amount={trip.seat_price} style={{ fontSize: 16 }} />} last />
      </Card>

      {trip.status === "boarding" && expecting.length > 0 && (
        <Card>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Small>{t("onBoard")}</Small>
            <Text style={{ fontFamily: INTER.bold, fontSize: 15.5, fontWeight: "700", color: color.text }}>
              {t("presentOf", { n: aboard.length, of: expecting.length })}
            </Text>
          </View>
          <BoardMeter filled={aboard.length} of={expecting.length} />
          {waiting > 0 && <Small>{t("stillToBoard", { n: waiting })}</Small>}
        </Card>
      )}

      <H2>{t("bookings")}</H2>
      {live.length === 0 ? (
        <Empty text={t("noBookings")} />
      ) : (
        <Card style={{ paddingVertical: 0 }}>
          {live.map((b, i) => (
            <Pressable key={b.id} accessibilityRole="button" onPress={() => router.push(`/booking/${b.id}`)}>
              <View
                style={{
                  flexDirection: "row", alignItems: "center", gap: 11, minHeight: 64, paddingVertical: 11,
                  borderBottomWidth: i === live.length - 1 ? 0 : 1, borderBottomColor: color.line,
                }}
              >
                <Avatar name={b.other.name} size={43} />
                <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontFamily: INTER.bold, fontSize: 15.5, fontWeight: "700", color: color.text }}>
                    {b.other.name ?? "—"}
                  </Text>
                  <Text numberOfLines={1} style={{ fontFamily: INTER.regular, fontSize: 13, color: color.muted }}>
                    {b.seat_labels.length ? b.seat_labels.join(", ") : `${b.seats} ${t("seats").toLowerCase()}`}
                    {b.other.phone ? ` · ${b.other.phone}` : ""}
                  </Text>
                </View>
                {b.boarded_at ? <Tag label={t("onBoard")} tone="good" /> : <Status status={b.status} />}
              </View>
            </Pressable>
          ))}
        </Card>
      )}
      {/* Checking a passenger in is the one thing the driver does standing at the car, so it
          sits on this screen rather than one tap deeper. Nothing leaves until every confirmed
          booking is either on board or marked a no-show. */}
      {trip.status === "boarding" &&
        expecting
          .filter((b) => !b.boarded_at)
          .map((b) => (
            <CheckIn key={b.id} booking={b} onDone={reload} />
          ))}
      <ErrorText error={action.error} />
      {trip.status === "boarding" && waiting > 0 && <Note icon="alert-circle-outline">{t("cannotLeaveYet")}</Note>}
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

/**
 * One passenger, waiting to be checked in. The code is typed, not scanned: there is no camera
 * permission in the pilot build and a six-digit number read aloud is how it will actually
 * happen at a rank. A driver who can see the passenger can wave them on without it.
 */
function CheckIn({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const { t } = useApp();
  const action = useAction();
  const [code, setCode] = useState("");
  const run = async (withCode: string | undefined) => {
    const ok = await action.run(() => taxi.checkIn(booking.id, withCode));
    if (ok) {
      setCode("");
      onDone();
    }
  };
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Avatar name={booking.other.name} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontFamily: INTER.bold, fontSize: 15.5, fontWeight: "700", color: color.text }}>
            {booking.other.name ?? "—"}
          </Text>
          <Small>{booking.seat_labels.join(", ")}</Small>
        </View>
      </View>
      <Field
        label={t("boardingCode")}
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
        keyboardType="number-pad"
        placeholder="000000"
      />
      <ErrorText error={action.error} />
      <Button
        label={t("checkIn")}
        icon="checkmark-circle"
        busy={action.busy}
        disabled={code.length !== 6}
        onPress={() => run(code)}
      />
      <Button kind="secondary" label={t("checkInWithoutCode")} busy={action.busy} onPress={() => run(undefined)} />
    </Card>
  );
}
