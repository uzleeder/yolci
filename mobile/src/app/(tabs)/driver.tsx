import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Image, Text, View } from "react-native";
import { DriverHome } from "@/components/DriverHome";
import { BoardRow } from "@/components/boards";
import { Button, Card, Chips, Empty, ErrorText, Field, H2, Icon, Loading, Screen, Small, Status, Stepper, TimeField, validTime } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { pickDocumentPhoto } from "@/lib/photo";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { tashkentDate, tashkentDay, tashkentIso, tashkentTime, taxi, type DriverProfile, type RideRequest } from "@/lib/taxi";
import { color, font, radius, shadow, space } from "@/theme";
import { INTER } from "@/lib/typeface";

const DOCS = ["driving_licence", "vehicle_registration", "driver_photo", "vehicle_photo", "taxi_licence"] as const;

/** Driver mode: registration and documents until TBOR approves, then the driver dashboard. */
export default function Driver() {
  const { t, refreshDriver } = useApp();
  const { data: profile, error, reload: load } = useLoad(taxi.driverProfile, 0);
  const reload = () => {
    load();
    refreshDriver();
  };
  const [applying, setApplying] = useState(false);
  if (profile?.status === "approved") return <Dashboard profile={profile} />;
  return (
    <Screen surface="drive" title={t("driverTitle")} onRefresh={reload}>
      <ErrorText error={error} />
      {profile === undefined && !error ? (
        <Loading />
      ) : profile === null && !applying ? (
        <Become onApply={() => setApplying(true)} />
      ) : (
        <Onboarding profile={profile ?? null} onChange={reload} />
      )}
    </Screen>
  );
}

export function Become({ onApply }: { onApply: () => void }) {
  const { t } = useApp();
  return (
    <View style={{ gap: space.lg }}>
      <LinearGradient colors={[color.ice, color.surface]} style={[{ borderRadius: radius.lg, alignItems: "center", padding: space.xl, gap: space.md }, shadow]}>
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

function Onboarding({ profile, onChange }: { profile: DriverProfile | null; onChange: () => void }) {
  const { t } = useApp();
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [make, setMake] = useState(profile?.vehicle?.make_model ?? "");
  const [colour, setColour] = useState(profile?.vehicle?.color ?? "");
  const [plate, setPlate] = useState(profile?.vehicle?.plate ?? "");
  const [seats, setSeats] = useState(profile?.vehicle?.seats ?? 4);
  const [category, setCategory] = useState(profile?.vehicle?.category ?? "economy");
  const [year, setYear] = useState(profile?.vehicle?.year ? String(profile.vehicle.year) : "");
  const [area, setArea] = useState(profile?.service_region ?? "");
  const { places, config } = useApp();
  const regions = useMemo(() => [...new Set(places.filter((p) => p.region.endsWith("viloyati") || p.region.endsWith("shahri") || p.region.endsWith("Respublikasi")).map((p) => p.region))].sort(), [places]);
  const save = useAction();
  const upload = useAction();
  const [uploading, setUploading] = useState<string | null>(null);
  const editable = !profile || profile.status === "draft" || profile.status === "rejected";

  async function addPhoto(kind: string, source: "camera" | "library") {
    setUploading(kind);
    await upload.run(async () => {
      const photo = await pickDocumentPhoto(source);
      if (photo) await taxi.uploadDocument(kind, photo, "image/jpeg", null);
    });
    setUploading(null);
    onChange();
  }

  return (
    <View style={{ gap: space.lg }}>
      <Card>
        {profile && <Status status={profile.status} />}
        {profile?.status_reason && <Small>{profile.status_reason}</Small>}
        <Text style={font.body}>{t("driverIntro")}</Text>
      </Card>
      {profile?.status !== "suspended" && (
        <Card>
          <Field label={t("fullName")} value={fullName} onChangeText={setFullName} autoComplete="name" maxLength={120} />
          <Field label={t("car")} value={make} onChangeText={setMake} placeholder="Chevrolet Cobalt" maxLength={60} />
          <Field label={t("color")} value={colour} onChangeText={setColour} maxLength={30} />
          <Field label={t("plate")} value={plate} onChangeText={(v) => setPlate(v.toUpperCase())} placeholder="75 A 123 BC" autoCapitalize="characters" maxLength={16} />
          <Field label={t("carYear")} value={year} onChangeText={(v) => setYear(v.replace(/\D/g, "").slice(0, 4))} keyboardType="number-pad" placeholder="2020" />
          <Stepper label={t("carSeats")} value={seats} onChange={setSeats} />
          {profile?.vehicle?.status && (
            <Text style={font.small}>
              {t("carStatus")}: {t(`status.${profile.vehicle.status}` as TxKey)}
              {profile.vehicle.status_reason ? ` — ${profile.vehicle.status_reason}` : ""}
            </Text>
          )}
          <Text style={{ fontFamily: INTER.bold, fontSize: 13, color: color.muted, fontWeight: "600" }}>{t("category")}</Text>
          <Chips value={category} onChange={setCategory} options={(config?.vehicle_categories ?? ["economy", "comfort", "minivan"]).map((c) => ({ value: c, label: t(`cat.${c}` as TxKey) }))} />
          <Text style={{ fontFamily: INTER.bold, fontSize: 13, color: color.muted, fontWeight: "600" }}>{t("serviceArea")}</Text>
          <Chips value={area} onChange={setArea} options={regions.map((r) => ({ value: r, label: r }))} />
          <ErrorText error={save.error} />
          <Button
            label={t("save")}
            busy={save.busy}
            disabled={fullName.trim().length < 3 || make.trim().length < 2 || colour.trim().length < 2 || plate.trim().length < 5}
            onPress={async () => {
              await save.run(() =>
                taxi.saveDriverProfile({
                  full_name: fullName.trim(),
                  service_region: area || null,
                  vehicle: { make_model: make.trim(), color: colour.trim(), plate: plate.trim(), seats, category, year: year ? Number(year) : null },
                }),
              );
              onChange();
            }}
          />
        </Card>
      )}
      {profile && profile.status !== "suspended" && (
        <Card>
          <H2>{t("documents")}</H2>
          <Small>{t("docHelp")}</Small>
          {DOCS.map((kind) => {
            const have = profile.documents.find((d) => d.kind === kind);
            const required = ["driving_licence", "vehicle_registration", "driver_photo"].includes(kind);
            return (
              <View key={kind} style={{ gap: space.sm, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: color.line }}>
                <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "600" }]}>
                  {t(`doc.${kind}` as TxKey)}
                  {required ? <Text style={{ color: color.error }}> *</Text> : null}
                </Text>
                {have && <Text style={{ color: color.success }}>✓ {t("uploaded")}</Text>}
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <Button kind="secondary" style={{ flex: 1 }} label="📷" busy={uploading === kind} onPress={() => addPhoto(kind, "camera")} />
                  <Button kind="secondary" style={{ flex: 1 }} label="🖼️" busy={uploading === kind} onPress={() => addPhoto(kind, "library")} />
                </View>
              </View>
            );
          })}
          <ErrorText error={upload.error} />
        </Card>
      )}
      {profile && editable && (
        <Button
          label={t("submit")}
          busy={save.busy}
          disabled={profile.missing_documents.length > 0 || !profile.vehicle}
          onPress={async () => {
            await save.run(taxi.submitDriver);
            onChange();
          }}
        />
      )}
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
