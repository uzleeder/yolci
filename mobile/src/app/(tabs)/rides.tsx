import { Redirect, router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Card, Empty, ErrorText, H2, Icon, Loading, Money, Screen, Small, Status, Tabs } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { tashkentDay, tashkentTime, taxi } from "@/lib/taxi";
import { INTER } from "@/lib/typeface";
import { color, font, radius, space } from "@/theme";

export default function Rides() {
  const { driverStatus } = useApp();
  return driverStatus === "approved" ? <DriverRides /> : <Redirect href="/(tabs)/driver" />;
}

function DriverRides() {
  const { t, lang } = useApp();
  const [tab, setTab] = useState<"active" | "history">("active");
  const { data, error, busy, reload } = useLoad(async () => {
    const trips = await taxi.myTrips();
    const active = trips.filter(x => ["published", "full", "boarding", "in_progress"].includes(x.status));
    const lists = await Promise.all(active.map(trip => taxi.tripBookings(trip.id)));
    const bookings = Object.fromEntries(active.map((trip, i) => [trip.id, lists[i]]));
    return { trips, active, bookings };
  });
  const drafts = data?.trips.filter(x => x.status === "draft") ?? [];
  const active = data?.active ?? [];
  const past = data?.trips.filter(x => ["completed", "cancelled"].includes(x.status)) ?? [];
  const shown = tab === "active" ? active : past;
  return (
    <Screen surface="drive" title={t("viewMyRides")} onRefresh={reload} refreshing={busy}>
      <ErrorText error={error} />
      {!data && !error && <Loading />}
      {data && <>
      {drafts.length > 0 && (
        <View style={{ gap: space.sm }}>
          <H2>{t("drafts")}</H2>
          {drafts.map((trip) => (
            <Pressable key={trip.id} accessibilityRole="button" onPress={() => router.push(`/driver-trip/${trip.id}`)}>
              <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                <Icon name="document-text-outline" />
                <Text style={[font.body, { flex: 1 }]}>
                  {trip.origin_name} → {trip.destination_name}
                </Text>
                <Small>{tashkentDay(trip.departs_at, lang)}</Small>
              </Card>
            </Pressable>
          ))}
        </View>
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "active", label: t("active"), count: active.length },
          { value: "history", label: t("history") },
        ]}
      />
      {shown.length === 0 ? (
        <Empty text={t("nothingYet")} />
      ) : (
        shown.map((trip) => {
          const list = data.bookings[trip.id] ?? [];
          const pending = list.filter((b) => b.status === "pending").length;
          return (
            <Pressable key={trip.id} accessibilityRole="button" onPress={() => router.push(`/driver-trip/${trip.id}`)}>
              <Card>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.sm }}>
                  <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700", flex: 1 }]}>
                    {trip.origin_name} → {trip.destination_name}
                  </Text>
                  <Status status={trip.status} />
                </View>
                <Small>
                  {tashkentDay(trip.departs_at, lang)}, {tashkentTime(trip.departs_at)} · {t("seatsFree", { n: trip.seats_free })}
                </Small>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Money amount={trip.seat_price} style={{ fontFamily: INTER.regular, fontSize: 16 }} />
                  {pending > 0 && <Text style={{ fontFamily: INTER.bold, color: color.warning, fontWeight: "700" }}>{t("newBookings")}: {pending}</Text>}
                </View>
                <View style={{ alignItems: "center", paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: color.ice }}>
                  <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700" }}>{t("details")}</Text>
                </View>
              </Card>
            </Pressable>
          );
        })
      )}

      </>}
      <Button label={t("newRide")} icon="add" onPress={() => router.push("/publish")} />
    </Screen>
  );
}
