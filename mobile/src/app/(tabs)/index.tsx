import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Card, Chips, DateChips, H2, Icon, IconButton, Money, PlacePicker, Screen, Small, Status, Stepper, TimeField, validTime } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { tashkentDate, tashkentDay, tashkentTime, taxi } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";

/** Home: where from and to, when, how many; popular routes; the active booking. */
export default function Home() {
  const { t, me, lang, config, places, unread } = useApp();
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState(tashkentDate());
  const [after, setAfter] = useState("");
  const [seats, setSeats] = useState(1);
  const [category, setCategory] = useState("all");
  const [more, setMore] = useState(false);
  const bookings = useLoad(taxi.myBookings, 30_000);
  const popular = useLoad(taxi.popular, 120_000);

  useEffect(() => {
    if (!origin && config?.default_origin_id) setOrigin(config.default_origin_id);
  }, [config, origin]);

  const here = places.find((p) => p.id === origin);
  const active = (bookings.data ?? []).find((b) => ["pending", "awaiting_payment", "confirmed"].includes(b.status));
  const recent = useMemo(() => {
    const seen = new Map<string, string>();
    for (const b of bookings.data ?? []) if (!seen.has(b.trip.destination_id)) seen.set(b.trip.destination_id, b.trip.destination_name);
    return [...seen].slice(0, 5);
  }, [bookings.data]);
  const params = { origin, destination, date, seats: String(seats), category: category === "all" ? "" : category, after: validTime(after) ? after : "" };
  const categories = ["all", ...(config?.vehicle_categories ?? ["economy", "comfort", "minivan"])];
  const routes = popular.data ?? [];
  const features = config?.features ?? [];

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Icon name="location" size={20} />
        <Text style={[font.body, { fontWeight: "700", flex: 1 }]} numberOfLines={1}>
          {here?.name ?? "TGO"}
        </Text>
        <IconButton name="notifications-outline" label={t("notifications")} badge={unread} onPress={() => router.push("/(tabs)/inbox")} />
      </View>
      <View>
        <Text style={font.title} accessibilityRole="header">
          {me?.display_name ? `${t("hello", { name: me.display_name.split(" ")[0] })} 👋` : t("helloAnon")}
        </Text>
        <Text style={[font.body, { color: color.muted }]}>{t("whereToday")}</Text>
      </View>

      <Card style={{ gap: space.xs }}>
        <PlacePicker label={t("from")} value={origin} onChange={setOrigin} places={places} icon="radio-button-on" />
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={{ flex: 1, height: 1, backgroundColor: color.line }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="⇅"
            onPress={() => {
              setOrigin(destination);
              setDestination(origin);
            }}
            style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center", backgroundColor: color.surface }}
          >
            <Icon name="swap-vertical" size={18} />
          </Pressable>
        </View>
        <PlacePicker label={t("to")} value={destination} onChange={setDestination} places={places} icon="location" />
        <View style={{ height: 1, backgroundColor: color.line, marginVertical: space.xs }} />
        <DateChips label={t("date")} value={date} onChange={setDate} days={config?.max_days_ahead ? Math.min(config.max_days_ahead, 21) : 14} />
        <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-end", marginTop: space.sm }}>
          <View style={{ flex: 1 }}>
            <TimeField label={t("time")} value={after} onChange={setAfter} />
          </View>
          <Stepper label={t("passengers", { n: seats })} value={seats} onChange={setSeats} />
        </View>
        {more ? (
          <View style={{ marginTop: space.sm }}>
            <Chips value={category} onChange={setCategory} options={categories.map((c) => ({ value: c, label: t(`cat.${c}` as TxKey) }))} />
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setMore(true)} style={{ minHeight: 40, justifyContent: "center" }}>
            <Text style={{ color: color.primary, fontWeight: "600" }}>+ {t("category")}</Text>
          </Pressable>
        )}
        <Button label={t("searchTaxi")} icon="search" disabled={!origin || !destination} onPress={() => router.push({ pathname: "/results", params })} style={{ marginTop: space.sm }} />
        <Button kind="secondary" label={t("tabRequest")} icon="hand-left-outline" disabled={!origin || !destination} onPress={() => router.push({ pathname: "/request", params })} />
      </Card>

      {active && (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/booking/${active.id}`)}>
          <LinearGradient colors={[color.electric, color.primary]} style={{ borderRadius: radius.lg, padding: space.lg, gap: space.xs }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ color: color.white, fontWeight: "800", fontSize: 16, flex: 1 }}>
                {active.trip.origin_name} → {active.trip.destination_name}
              </Text>
              <Status status={active.status} />
            </View>
            <Text style={{ color: color.onDeep }}>
              {tashkentDay(active.trip.departs_at, lang)}, {tashkentTime(active.trip.departs_at)} · #{active.id.slice(0, 8).toUpperCase()}
            </Text>
            <Money amount={active.total} style={{ color: color.white }} />
          </LinearGradient>
        </Pressable>
      )}

      {routes.length > 0 && (
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <H2>{t("popular")}</H2>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {routes.map((r) => (
              <Pressable
                key={`${r.origin_id}-${r.destination_id}`}
                accessibilityRole="button"
                onPress={() => {
                  setOrigin(r.origin_id);
                  setDestination(r.destination_id);
                }}
                style={{ width: "48.5%" }}
              >
                <Card style={{ padding: space.md, gap: 2 }}>
                  <Text style={[font.body, { fontWeight: "700" }]} numberOfLines={2}>
                    {r.origin_name} → {r.destination_name}
                  </Text>
                  <Small>{t("journeys", { n: r.journeys })}</Small>
                </Card>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {recent.length > 0 && (
        <View style={{ gap: space.sm }}>
          <H2>{t("recent")}</H2>
          <Chips value={destination} onChange={setDestination} options={recent.map(([id, name]) => ({ value: id, label: name }))} />
        </View>
      )}

      {features.length > 0 && (
        <View style={{ flexDirection: "row", gap: space.md }}>
          {features.includes("explore") && <Feature icon="compass" title={t("exploreTitle")} text={t("exploreSub")} onPress={() => router.push("/explore")} />}
          {features.includes("tai") && <Feature icon="sparkles" title={t("taiTitle")} text={t("taiSub")} onPress={() => router.push("/tai")} />}
        </View>
      )}
      <Small style={{ textAlign: "center" }}>{t("pilot")}</Small>
    </Screen>
  );
}

function Feature({ icon, title, text, onPress }: { icon: "compass" | "sparkles"; title: string; text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1 }}>
      <Card style={{ minHeight: 140 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={24} />
        </View>
        <Text style={[font.body, { fontWeight: "800" }]}>{title}</Text>
        <Small>{text}</Small>
      </Card>
    </Pressable>
  );
}
