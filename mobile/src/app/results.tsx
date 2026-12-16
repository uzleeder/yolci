import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "@/components/people";
import { Button, Card, Chips, Empty, ErrorText, H2, Icon, Loading, Money, Screen, Segmented, Small, Stars, TopBar } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { tashkentDay, tashkentTime, taxi, type Trip } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";

type Sort = "time" | "price" | "seats";

/** Published journeys for the route and day, straight from the database. */
export default function Results() {
  const { t, lang, config, places } = useApp();
  const p = useLocalSearchParams<{ origin: string; destination: string; date: string; seats: string; category?: string; after?: string }>();
  const seats = Number(p.seats) || 1;
  const [category, setCategory] = useState(p.category || "all");
  const [sort, setSort] = useState<Sort>("time");
  const [filters, setFilters] = useState(false);
  const load = useCallback(
    () => taxi.searchTrips(p.origin, p.destination, p.date, seats, category === "all" ? undefined : category, p.after || undefined),
    [p.origin, p.destination, p.date, seats, category, p.after],
  );
  const { data, error, busy, reload } = useLoad(load, 30_000);
  const trips = useMemo(() => {
    const list = [...(data ?? [])];
    if (sort === "price") list.sort((a, b) => a.seat_price + a.seat_commission - (b.seat_price + b.seat_commission));
    if (sort === "seats") list.sort((a, b) => b.seats_free - a.seats_free);
    return list;
  }, [data, sort]);
  const categories = ["all", ...(config?.vehicle_categories ?? ["economy", "comfort", "minivan"])];
  const name = (id: string) => places.find((x) => x.id === id)?.name ?? id;
  const route = `${name(p.origin)} → ${name(p.destination)}`;

  return (
    <Screen onRefresh={reload} refreshing={busy}>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title={t("availableRides")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))} />
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Text style={[font.body, { fontWeight: "800" }]}>{route}</Text>
          <Small>
            {p.date ? tashkentDay(`${p.date}T07:00:00Z`, lang) : ""}
            {p.after ? `, ${p.after}` : ""} · {t("passengers", { n: seats })}
          </Small>
        </View>
        <Pressable accessibilityRole="button" onPress={() => setFilters(true)} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: space.md, minHeight: 40, borderRadius: 999, backgroundColor: color.ice }}>
          <Icon name="options-outline" size={18} />
          <Text style={{ color: color.primary, fontWeight: "700" }}>{t("filters")}</Text>
        </Pressable>
      </Card>
      <Chips value={category} onChange={setCategory} options={categories.map((c) => ({ value: c, label: t(`cat.${c}` as TxKey) }))} />
      <ErrorText error={error} />
      {data === undefined && !error ? (
        <Loading />
      ) : trips.length === 0 ? (
        <View style={{ gap: space.md }}>
          <Empty text={`${t("noTrips")} ${t("noTripsHint")}`} />
          <Button kind="secondary" icon="hand-left-outline" label={t("tabRequest")} onPress={() => router.replace({ pathname: "/request", params: p })} />
        </View>
      ) : (
        trips.map((trip) => <TripCard key={trip.id} trip={trip} seats={seats} />)
      )}

      <Modal visible={filters} animationType="slide" transparent onRequestClose={() => setFilters(false)}>
        <Pressable style={{ flex: 1, backgroundColor: color.overlay }} onPress={() => setFilters(false)} accessibilityLabel={t("close")} />
        <SafeAreaView edges={["bottom"]} style={{ backgroundColor: color.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.xl, gap: space.lg }}>
          <H2>{t("filters")}</H2>
          <Segmented
            value={sort}
            onChange={setSort}
            options={[
              { value: "time", label: t("sortTime") },
              { value: "price", label: t("sortPrice") },
              { value: "seats", label: t("sortSeats") },
            ]}
          />
          <Button label={t("apply")} onPress={() => setFilters(false)} />
        </SafeAreaView>
      </Modal>
    </Screen>
  );
}

function TripCard({ trip, seats }: { trip: Trip; seats: number }) {
  const { t } = useApp();
  const cat = trip.driver.vehicle.category ?? "economy";
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/trip/[id]", params: { id: trip.id, seats: String(seats) } })}>
      <Card style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
        <Avatar name={trip.driver.name} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[font.body, { fontWeight: "800" }]}>{trip.driver.name}</Text>
          <Stars rating={trip.driver.rating} count={trip.driver.ratings_count} />
          <Small>
            {trip.driver.vehicle.make_model} · {t(`cat.${cat}` as TxKey)}
          </Small>
          <Text style={{ fontWeight: "700", color: color.navy }}>
            {tashkentTime(trip.departs_at)} · {t("seatsFree", { n: trip.seats_free })}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end", gap: 2 }}>
          <Money amount={trip.seat_price + trip.seat_commission} style={{ fontSize: 17 }} />
          <Small>{t("perSeat")}</Small>
          <Icon name="chevron-forward-circle" size={26} />
        </View>
      </Card>
    </Pressable>
  );
}
