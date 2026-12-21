import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { Text, View } from "react-native";
import { Avatar } from "@/components/people";
import { RouteMap } from "@/components/RouteMap";
import { Button, Card, ErrorText, Icon, Loading, Money, Screen, Small, Stars } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { tashkentDay, tashkentTime, taxi } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Journey details: driver, car, route, price and conditions; "Book now" continues to seat choice. */
export default function TripDetails() {
  const { t, lang, me } = useApp();
  const p = useLocalSearchParams<{ id: string; seats?: string }>();
  const load = useCallback(() => taxi.trip(p.id), [p.id]);
  const { data: trip, error } = useLoad(load, 0);
  if (!trip) return <Screen>{error ? <ErrorText error={error} /> : <Loading />}</Screen>;
  const cat = trip.driver.vehicle.category ?? "economy";
  const chip = (icon: "car-sport" | "shield-checkmark" | "people", label: string) => (
    <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: space.md, paddingVertical: 6, borderRadius: 999, backgroundColor: color.ice }}>
      <Icon name={icon} size={14} />
      <Text style={{ fontFamily: INTER.bold, color: color.navy, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </View>
  );
  return (
    <Screen title={`${trip.origin_name} → ${trip.destination_name}`} onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}>
      <Stack.Screen options={{ headerShown: false }} />
      <LinearGradient colors={[color.ice, color.surface]} style={{ borderRadius: radius.lg, alignItems: "center", paddingVertical: space.xl }}>
        <Icon name={cat === "minivan" ? "bus" : "car-sport"} size={110} />
      </LinearGradient>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Avatar name={trip.driver.name} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={font.h2}>{trip.driver.name}</Text>
          <Stars rating={trip.driver.rating} count={trip.driver.ratings_count} />
          <Small>
            {trip.driver.vehicle.make_model}, {trip.driver.vehicle.color} · {trip.driver.vehicle.seats} {t("carSeats").toLowerCase()}
          </Small>
        </View>
      </Card>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Money amount={trip.seat_price + trip.seat_commission} style={{ fontFamily: INTER.regular, fontSize: 24 }} />
          <Small>{t("perSeat")}</Small>
        </View>
        <View style={{ flexDirection: "row", gap: space.md }}>
          <View style={{ alignItems: "center", gap: 4, paddingTop: 2 }}>
            <Icon name="radio-button-on" size={16} />
            <View style={{ width: 2, height: 30, backgroundColor: color.line }} />
            <Icon name="location" size={18} tint={color.error} />
          </View>
          <View style={{ flex: 1, gap: space.lg }}>
            <View>
              <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700" }]}>{trip.origin_name}</Text>
              <Small>
                {tashkentDay(trip.departs_at, lang)}, {tashkentTime(trip.departs_at)}
              </Small>
            </View>
            <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700" }]}>{trip.destination_name}</Text>
          </View>
        </View>
        {(trip.pickup_point || trip.pickup_note) && (
          <Small>
            {t("pickup")}: {[trip.pickup_point?.name, trip.pickup_note].filter(Boolean).join(" — ")}
          </Small>
        )}
        {trip.note && <Small>{trip.note}</Small>}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {chip("car-sport", t(`cat.${cat}` as TxKey))}
          {chip("shield-checkmark", t("verified"))}
          {chip("people", t("seatsFree", { n: trip.seats_free }))}
        </View>
      </Card>
      <RouteMap originId={trip.origin_id} destinationId={trip.destination_id} />
      <Card>
        <Small>{t("cancelRules")}</Small>
        <Small>
          {t("payMethod")}: {t("payCash")}
        </Small>
        <Small>{t("privacy")}</Small>
      </Card>
      <Button
        label={t("bookNow")}
        icon="arrow-forward"
        disabled={trip.seats_free < 1}
        onPress={() => !me ? router.push("/login") : router.push({ pathname: "/seats", params: { id: trip.id, seats: p.seats ?? "1" } })}
      />
    </Screen>
  );
}
