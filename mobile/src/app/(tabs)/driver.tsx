import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Avatar } from "@/components/people";
import { Button, Card, Chips, Empty, ErrorText, Field, H2, Icon, Loading, Money, Screen, Small, Status, Stepper, Tabs, TimeField, Title, validTime } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { pickDocumentPhoto } from "@/lib/photo";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { tashkentDate, tashkentDay, tashkentIso, tashkentTime, taxi, type Booking, type DriverProfile, type RideRequest, type Trip } from "@/lib/taxi";
import { color, font, radius, shadow, space } from "@/theme";

const DOCS = ["driving_licence", "vehicle_registration", "driver_photo", "vehicle_photo", "taxi_licence"] as const;

/** Driver mode: registration and documents until TBOR approves, then the driver dashboard. */
export default function Driver() {
  const { t, me, refreshDriver } = useApp();
  const { data: profile, error, reload: load } = useLoad(taxi.driverProfile, 0);
  const reload = () => {
    load();
    refreshDriver();
  };
  const [applying, setApplying] = useState(false);
  return (
    <Screen onRefresh={reload}>
      {profile?.status === "approved" ? (
        <View style={{ alignItems: "center", gap: 4 }}>
          <Avatar photo={me?.profile_photo} name={me?.display_name ?? profile.full_name} size={80} />
          <Text style={font.h2}>{profile.full_name || me?.display_name}</Text>
          <Small>
            {t("driverId")}: #{profile.id.slice(0, 6).toUpperCase()}
          </Small>
        </View>
      ) : (
        <Title>{t("driverTitle")}</Title>
      )}
      <ErrorText error={error} />
      {profile === undefined && !error ? (
        <Loading />
      ) : profile?.status === "approved" ? (
        <Dashboard />
      ) : profile === null && !applying ? (
        <Become onApply={() => setApplying(true)} />
      ) : (
        <Onboarding profile={profile ?? null} onChange={reload} />
      )}
    </Screen>
  );
}

function Become({ onApply }: { onApply: () => void }) {
  const { t } = useApp();
  return (
    <View style={{ gap: space.lg }}>
      <LinearGradient colors={[color.ice, color.surface]} style={[{ borderRadius: radius.lg, alignItems: "center", padding: space.xl, gap: space.md }, shadow]}>
        <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
          <Icon name="car-sport" size={96} />
          <View style={{ marginLeft: -24, marginBottom: 48 }}>
            <Icon name="shield-checkmark" size={40} tint={color.success} />
          </View>
        </View>
        <Text style={[font.title, { textAlign: "center" }]}>{t("becomeTitle")}</Text>
        <Small style={{ textAlign: "center" }}>{t("becomeSub")}</Small>
        {(["become1", "become2", "become3"] as const).map((k) => (
          <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: space.sm, alignSelf: "stretch" }}>
            <Icon name="checkmark-circle" tint={color.success} />
            <Text style={font.body}>{t(k)}</Text>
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
          <Text style={{ fontSize: 13, color: color.muted, fontWeight: "600" }}>{t("category")}</Text>
          <Chips value={category} onChange={setCategory} options={(config?.vehicle_categories ?? ["economy", "comfort", "minivan"]).map((c) => ({ value: c, label: t(`cat.${c}` as TxKey) }))} />
          <Text style={{ fontSize: 13, color: color.muted, fontWeight: "600" }}>{t("serviceArea")}</Text>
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
                <Text style={[font.body, { fontWeight: "600" }]}>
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

interface DashboardData {
  earnings: Awaited<ReturnType<typeof taxi.earnings>>;
  trips: Trip[];
  bookings: Record<string, Booking[]>;
  requests: RideRequest[];
}

function Dashboard() {
  const { t, lang } = useApp();
  const load = useCallback(async (): Promise<DashboardData> => {
    const [trips, requests, earnings] = await Promise.all([taxi.myTrips(), taxi.openRequests(), taxi.earnings()]);
    const recent = trips.slice(0, 20);
    const lists = await Promise.all(recent.map((trip) => taxi.tripBookings(trip.id)));
    return { trips, requests, earnings, bookings: Object.fromEntries(recent.map((trip, i) => [trip.id, lists[i]])) };
  }, []);
  const { data, error, busy, reload } = useLoad(load);
  const [tab, setTab] = useState<"active" | "history">("active");
  if (!data) return error ? <ErrorText error={error} /> : <Loading />;

  const today = tashkentDate();
  const drafts = data.trips.filter((x) => x.status === "draft");
  const active = data.trips.filter((x) => ["published", "full", "boarding", "in_progress"].includes(x.status));
  const past = data.trips.filter((x) => ["completed", "cancelled"].includes(x.status));
  const shown = tab === "active" ? active : past;
  const rating = data.trips.find((x) => x.driver.rating !== null)?.driver;
  const all = Object.values(data.bookings).flat();
  const waiting = all.filter((b) => b.status === "pending");
  const done = all.filter((b) => b.status === "completed");
  const todayTrips = active.filter((x) => tashkentDate(0, new Date(x.departs_at)) === today);

  return (
    <View style={{ gap: space.lg }}>
      <LinearGradient colors={[color.electric, color.primary, color.deep]} style={[{ borderRadius: radius.lg, padding: space.xl, gap: space.xs }, shadow]}>
        <Text style={{ color: color.onDeep, fontWeight: "600" }}>{t("netEarnings")}</Text>
        <Money amount={data.earnings.net} style={{ color: color.white, fontSize: 30 }} />
        <Text style={{ color: color.onDeep, fontSize: 12 }}>
          {t("paidRecorded", { n: data.earnings.paid_bookings, u: data.earnings.unpaid_bookings })}
          {data.earnings.platform_fees > 0 ? ` · ${t("fee")}: ${data.earnings.platform_fees}` : ""}
        </Text>
        <Text style={{ color: color.onDeep, fontSize: 12 }}>{t("earningsNote")}</Text>
      </LinearGradient>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Tile label={t("trips")} value={String(data.earnings.completed_bookings)} />
        <Tile label={t("rating")} value={rating?.rating ? `${rating.rating.toFixed(1)} ★` : "—"} />
        <Tile label={t("dashboardToday")} value={String(todayTrips.length)} />
        <Tile label={t("newBookings")} value={String(waiting.length)} warn={waiting.length > 0} />
      </View>
      <Button label={t("publishTrip")} icon="add-circle" onPress={() => router.push("/publish")} />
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

      <H2>{t("myJourneys")}</H2>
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
                  <Text style={[font.body, { fontWeight: "700", flex: 1 }]}>
                    {trip.origin_name} → {trip.destination_name}
                  </Text>
                  <Status status={trip.status} />
                </View>
                <Small>
                  {tashkentDay(trip.departs_at, lang)}, {tashkentTime(trip.departs_at)} · {t("seatsFree", { n: trip.seats_free })}
                </Small>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Money amount={trip.seat_price} style={{ fontSize: 16 }} />
                  {pending > 0 && <Text style={{ color: color.warning, fontWeight: "700" }}>{t("newBookings")}: {pending}</Text>}
                </View>
                <View style={{ alignItems: "center", paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: color.ice }}>
                  <Text style={{ color: color.primary, fontWeight: "700" }}>{t("details")}</Text>
                </View>
              </Card>
            </Pressable>
          );
        })
      )}

      <H2>{t("openRequests")}</H2>
      {data.requests.length === 0 ? <Empty text={t("noRequests")} /> : data.requests.map((r) => <OfferCard key={r.id} request={r} onDone={reload} />)}
      {busy && <Small>{t("loading")}</Small>}
    </View>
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
      <Text style={[font.body, { fontWeight: "700" }]}>
        {r.origin_name} → {r.destination_name}
      </Text>
      <Small>
        {tashkentDay(r.earliest_at, lang)}, {tashkentTime(r.earliest_at)}–{tashkentTime(r.latest_at)} ·{" "}
        {r.whole_car ? t("wholeCar") : `${r.seats} ${t("seats").toLowerCase()}`} · {t("offers")}: {r.offers_count}
      </Small>
      {r.note && <Text style={font.body}>{r.note}</Text>}
      {r.my_offer?.status === "sent" && (
        <Text style={{ color: color.primary, fontWeight: "700" }}>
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

function Tile({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <Card style={{ flex: 1, alignItems: "center", gap: 2, paddingHorizontal: space.xs, paddingVertical: space.md }}>
      <Text style={[font.h2, warn ? { color: color.warning } : null]}>{value}</Text>
      <Text style={{ fontSize: 11, color: color.muted, textAlign: "center" }} numberOfLines={2}>
        {label}
      </Text>
    </Card>
  );
}
