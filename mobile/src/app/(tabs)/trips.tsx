import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { Button, Card, Empty, ErrorText, H2, Loading, Money, Screen, Small, Stars, Status, Tabs } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { REGION_ART, regionKey, tashkentDay, tashkentTime, taxi, type Booking, type RideRequest } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

type Tab = "upcoming" | "completed" | "cancelled";
const GROUP: Record<Tab, string[]> = {
  upcoming: ["pending", "awaiting_payment", "confirmed"],
  completed: ["completed"],
  cancelled: ["rejected", "expired", "cancelled_by_passenger", "cancelled_by_driver", "no_show"],
};

/** My trips: Upcoming (with open ride requests and their offers), Completed, Cancelled. */
export default function Trips() {
  const { t, config } = useApp();
  const load = useCallback(() => Promise.all([taxi.myBookings(), taxi.myRequests()]), []);
  const { data, error, busy, reload } = useLoad(load);
  // `?tab=completed` so another screen can send someone straight to their history, which is
  // what the Sangardak design's three-way switch needs to be a real link rather than a label.
  const { tab: asked } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(asked === "completed" || asked === "cancelled" ? asked : "upcoming");
  const [bookings, requests] = data ?? [undefined, undefined];
  const count = (k: Tab) => (bookings ?? []).filter((b) => GROUP[k].includes(b.status)).length;
  const list = (bookings ?? []).filter((b) => GROUP[tab].includes(b.status));
  const open = (requests ?? []).filter((r) => r.status === "open");

  return (
    <Screen onRefresh={reload} refreshing={busy} title={t("myTrips")}>
      {config?.features.includes("stays") && <Button icon="bed-outline" kind="secondary" label={t("stayHotels") + " · " + t("stayMine")} onPress={() => router.push("/stays-mine")} />}
      <Tabs
        value={tab}
        onChange={setTab}
        options={(["upcoming", "completed", "cancelled"] as Tab[]).map((v) => ({ value: v, label: t(v), count: v === "upcoming" ? count(v) + open.length : 0 }))}
      />
      <ErrorText error={error} />
      {tab === "upcoming" && open.length > 0 && (
        <View style={{ gap: space.md }}>
          <H2>{t("requests")}</H2>
          {open.map((r) => (
            <RequestCard key={r.id} request={r} onChange={reload} />
          ))}
        </View>
      )}
      {bookings === undefined && !error ? (
        <Loading />
      ) : list.length === 0 && !(tab === "upcoming" && open.length > 0) ? (
        <Empty text={t("nothingYet")} />
      ) : (
        list.map((b) => (
          <Pressable key={b.id} accessibilityRole="button" onPress={() => router.push(`/booking/${b.id}`)}>
            <BookingSummary booking={b} />
          </Pressable>
        ))
      )}
    </Screen>
  );
}

export function BookingSummary({ booking: b }: { booking: Booking }) {
  const { t, lang, places } = useApp();
  const art = REGION_ART[regionKey(places.find((p) => p.id === b.trip.destination_id)?.region) ?? ""];
  return (
    <Card style={{ flexDirection: "row", gap: space.md }}>
      {art && <Image source={art} style={{ width: 64, height: 64, borderRadius: radius.md }} accessibilityIgnoresInvertColors />}
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "800" }]}>
          {b.trip.origin_name} → {b.trip.destination_name}
        </Text>
        <Small>
          {tashkentDay(b.trip.departs_at, lang)}, {tashkentTime(b.trip.departs_at)}
        </Small>
        <Text style={[font.small, { color: color.text }]}>
          {b.seats} {t("seats").toLowerCase()} · <Money amount={b.total} style={{ fontFamily: INTER.regular, fontSize: 13 }} /> · {b.other.name}
        </Text>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Small>#{b.id.slice(0, 8).toUpperCase()}</Small>
          <Status status={b.status} />
        </View>
      </View>
    </Card>
  );
}

function RequestCard({ request: r, onChange }: { request: RideRequest; onChange: () => void }) {
  const { t, lang, config } = useApp();
  const action = useAction();
  return (
    <Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.sm }}>
        <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700", flex: 1 }]}>
          {r.origin_name} → {r.destination_name}
        </Text>
        <Status status={r.status} />
      </View>
      <Small>
        {tashkentDay(r.earliest_at, lang)}, {tashkentTime(r.earliest_at)}–{tashkentTime(r.latest_at)} ·{" "}
        {r.whole_car ? t("wholeCar") : `${r.seats} ${t("seats").toLowerCase()}`}
      </Small>
      <H2>
        {t("offers")} ({r.offers.length})
      </H2>
      {r.offers.length === 0 && <Small>{t("noOffers")}</Small>}
      {r.offers.map((o) => (
        <View key={o.id} style={{ gap: space.xs, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: color.line }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Money amount={o.price} />
            <Text style={[font.h2]}>{tashkentTime(o.departs_at)}</Text>
          </View>
          <Text style={font.body}>
            {o.driver.name} · {o.driver.vehicle.make_model}, {o.driver.vehicle.color}
          </Text>
          <Stars rating={o.driver.rating} count={o.driver.ratings_count} />
          {o.note && <Small>{o.note}</Small>}
          <Button
            label={t("accept")}
            busy={action.busy}
            onPress={async () => {
              const b = await action.run(() => taxi.acceptOffer(o.id, config?.payment_methods[0] ?? null));
              if (b) router.push(`/booking/${b.id}`);
              onChange();
            }}
          />
        </View>
      ))}
      <ErrorText error={action.error} />
      <Button kind="danger" label={t("cancelRequest")} busy={action.busy} onPress={async () => {
        await action.run(() => taxi.cancelRequest(r.id));
        onChange();
      }} />
    </Card>
  );
}
