import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Image, Text, View } from "react-native";
import { DriverHome } from "@/components/DriverHome";
import { BoardRow } from "@/components/boards";
import { Button, Card, Empty, ErrorText, Field, H2, Icon, Loading, Screen, Small, Status, TimeField, validTime } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { tashkentDate, tashkentDay, tashkentIso, tashkentTime, taxi, type DriverProfile, type RideRequest } from "@/lib/taxi";
import { color, font, radius, shadowOf, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Driver mode: registration and documents until Yölçi approves, then the driver dashboard. */
export default function Driver() {
  const { t, refreshDriver } = useApp();
  const { data: profile, error, reload: load } = useLoad(taxi.driverProfile, 0);
  const reload = () => {
    load();
    refreshDriver();
  };
  if (profile?.status === "approved") return <Dashboard profile={profile} />;
  return (
    <Screen surface="drive" title={t("driverTitle")} onRefresh={reload}>
      <ErrorText error={error} />
      {profile === undefined && !error ? (
        <Loading />
      ) : !profile ? (
        <Become onApply={() => router.push("/driver/profile")} />
      ) : (
        // An application already begun: the tab says where it stands and hands back to the
        // chain, rather than offering a second form that fills in the same four rows.
        <Card>
          <Status status={profile.status} />
          <Small>{t(`driverStatus.${profile.status}` as TxKey)}</Small>
          {profile.status_reason ? <Small>{profile.status_reason}</Small> : null}
          <Button
            label={profile.status === "submitted" ? t("details") : t("finishTheRest")}
            icon="arrow-forward"
            onPress={() => router.push("/driver/status")}
          />
        </Card>
      )}
    </Screen>
  );
}

export function Become({ onApply }: { onApply: () => void }) {
  const { t } = useApp();
  return (
    <View style={{ gap: space.lg }}>
      <LinearGradient colors={[color.ice, color.surface]} style={[{ borderRadius: radius.lg, alignItems: "center", padding: space.xl, gap: space.md }, shadowOf()]}>
        <LinearGradient colors={[color.headerFrom, color.btnFrom]} start={{x:0,y:0}} end={{x:1,y:1}} style={{ width: "100%", borderRadius: 23, padding: 10 }}>
          <Image alt="" source={require("../../../assets/sangardak/car.webp")} resizeMode="contain" style={{ width: "100%", height: 145 }} />
        </LinearGradient>
        <Text style={[font.title, { textAlign: "center" }]}>{t("becomeTitle")}</Text>
        <Small style={{ textAlign: "center" }}>{t("becomeSub")}</Small>
        {(["become1", "become2", "become3"] as const).map((k) => (
          <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: space.sm, alignSelf: "stretch" }}>
            <Icon name="checkmark-circle" tint={color.success} />
            <Text style={[font.body, { flex: 1 }]}>{t(k)}</Text>
          </View>
        ))}
      </LinearGradient>
      <Button label={t("applyNow")} icon="arrow-forward" onPress={onApply} />
    </View>
  );
}

function Dashboard({ profile }: { profile: DriverProfile }) {
  const { t } = useApp();
  const { data, error, reload } = useLoad(async () => {
    const [trips, requests, earnings] = await Promise.all([taxi.myTrips(), taxi.openRequests(), taxi.earnings()]);
    const running = trips.find(x => x.status === "boarding" || x.status === "in_progress");
    const next = running ?? trips.filter(x => x.status === "published" || x.status === "full")
      .sort((a, b) => Date.parse(a.departs_at) - Date.parse(b.departs_at))[0];
    const bookings = next ? await taxi.tripBookings(next.id) : [];
    const count = bookings.filter(b => ["confirmed", "pending", "awaiting_payment"].includes(b.status)).length;
    return { next, count, requests, earnings, rating: trips.find(x => x.driver.rating !== null)?.driver.rating };
  });
  if (!data) return <Screen surface="drive" title={t("driverTitle")} onRefresh={reload}>
    {error ? <ErrorText error={error} /> : <Loading />}
  </Screen>;
  const { next, count, requests, earnings, rating } = data;
  return (
    <DriverHome name={profile.full_name} plate={profile.vehicle?.plate} category={profile.vehicle?.category}
      next={next && { ...next, pickup_note: next.pickup_point?.name ?? next.pickup_note }} count={count} net={earnings.net}
      onPassengers={() => next && router.push(`/driver-trip/${next.id}`)}
      onEarnings={() => router.navigate("/(tabs)/earnings")} onAlerts={() => router.push("/(tabs)/inbox")}>
      <ErrorText error={error} />
      <Card style={{ paddingVertical: 0 }}>
        <BoardRow icon="star-outline" label={t("rating")} detail={rating != null ? rating.toFixed(1) + " ★" : "—"} />
        <BoardRow icon="search-outline" label={t("rideAsPassenger")} onPress={() => router.navigate("/(tabs)")} last />
      </Card>
      <H2>{t("openRequests")}</H2>
      {requests.length === 0 ? <Empty text={t("noRequests")} /> : requests.map(r => <OfferCard key={r.id} request={r} onDone={reload} />)}
    </DriverHome>
  );
}

function OfferCard({ request: r, onDone }: { request: RideRequest; onDone: () => void }) {
  const { t, lang } = useApp();
  const [price, setPrice] = useState(r.my_offer ? String(r.my_offer.price) : r.wanted_price ? String(r.wanted_price) : "");
  const [time, setTime] = useState(tashkentTime(r.my_offer?.departs_at ?? r.earliest_at));
  const action = useAction();
  const day = tashkentDate(0, new Date(r.earliest_at));
  return (
    <Card>
      <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700" }]}>
        {r.origin_name} → {r.destination_name}
      </Text>
      <Small>
        {tashkentDay(r.earliest_at, lang)}, {tashkentTime(r.earliest_at)}–{tashkentTime(r.latest_at)} ·{" "}
        {r.whole_car ? t("wholeCar") : `${r.seats} ${t("seats").toLowerCase()}`} · {t("offers")}: {r.offers_count}
      </Small>
      {r.note && <Text style={font.body}>{r.note}</Text>}
      {r.my_offer?.status === "sent" && (
        <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700" }}>
          {t("yourOffer")}: {r.my_offer.price}
        </Text>
      )}
      <View style={{ flexDirection: "row", gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Field label={t("offerPrice")} value={price} onChangeText={(v) => setPrice(v.replace(/\D/g, ""))} keyboardType="number-pad" />
        </View>
        <View style={{ width: 110 }}>
          <TimeField label={t("departure")} value={time} onChange={setTime} />
        </View>
      </View>
      <ErrorText error={action.error} />
      <Button
        label={t("sendOffer")}
        busy={action.busy}
        disabled={!price || !validTime(time)}
        onPress={async () => {
          await action.run(() => taxi.makeOffer(r.id, Number(price), tashkentIso(day, time), null));
          onDone();
        }}
      />
      {r.my_offer?.status === "sent" && (
        <Button kind="secondary" label={t("withdraw")} busy={action.busy} onPress={async () => {
          await action.run(() => taxi.withdrawOffer(r.my_offer!.id));
          onDone();
        }} />
      )}
    </Card>
  );
}
