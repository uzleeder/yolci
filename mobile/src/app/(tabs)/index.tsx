import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PageBackground } from "@/components/Glass";
import { BoardButton, BoardRow } from "@/components/boards";
import { Card, Chips, DateChips, DistrictMark, H2, Hub, Icon, IconButton, Money, PlacePicker, Small, Status, Stepper, TimeField, Wordmark, validTime, type IconName } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { REGION_ART, regionKey, tashkentDate, tashkentDay, tashkentTime, taxi } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";
import { HeaderWash } from "@/components/HeaderWash";
import { INTER } from "@/lib/typeface";

/**
 * Home, from board 1 of TGo 3.0: the region behind a navy wash, "Where to?" over it, and the
 * search sitting half on the picture as one frosted sheet.
 *
 * The picture is the pilot region's own artwork, already shipped with the app, rather than a stock
 * road: it is the place the rider is actually leaving from.
 */
export default function Home() {
  const { t, me, lang, config, places, unread } = useApp();
  const insets = useSafeAreaInsets();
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

  const art = REGION_ART[regionKey(here?.region) ?? ""] ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <PageBackground />
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        {/* The home hero, as the design draws it (`main.s1 .hero`): 377 tall, pulled up under the
            status bar, near-black at the top and clearing to the region's own photograph by
            about three fifths down. Dark, not pale -- it is the one screen in the app that opens
            on the brand rather than on a form, and the card below overlaps it by 24.

            The toolbar sits on the dark, so everything in it takes white; the greeting takes
            white with it. The other screens keep the pale sheet, which is where the design puts
            its glass. */}
        <View style={{ height: 377 }}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: color.headerFrom }]} />
          {art && (
            <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 262 }} pointerEvents="none">
              <Image source={art} accessible={false} alt="" resizeMode="cover" style={StyleSheet.absoluteFill} />
              {/* The design's photograph is a road at dusk, so its gradient alone is enough to
                  hold the hero dark. Ours is whichever daytime picture the region has, and a
                  bright one would walk straight through that gradient, so it is taken down to
                  about the same value first. Without this the wordmark and the greeting sit on
                  sunlit rock and stop being readable. */}
              <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(2,7,30,0.46)" }]} />
            </View>
          )}
          {/* The design's own stops, over the whole hero rather than over the photograph:
              `linear-gradient(177deg, #02071e 3%, #011449e8 22%, #0726a26e 43%, transparent 59%)`.
              Running it over the picture alone leaves a seam where the picture starts; running it
              over the hero is what makes the brand colour sink into the region's photograph. */}
          <LinearGradient
            colors={[color.headerFrom, "rgba(1,20,73,0.91)", "rgba(7,38,162,0.43)", "transparent"]}
            locations={[0.03, 0.22, 0.43, 0.59]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 22 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44 }}>
              <Wordmark size={27} tint="#FFFFFF" />
              <DistrictMark width={74} />
              <View style={{ flex: 1 }} />
              <Hub icon="globe-outline" label={lang.toUpperCase()} accessibilityLabel={t("language")} onDark onPress={() => router.push("/settings")} />
              <Hub icon="notifications-outline" accessibilityLabel={t("notifications")} dot={unread > 0} onDark onPress={() => router.push("/(tabs)/inbox")} />
            </View>
            <Text numberOfLines={1} style={{ marginTop: 19, fontFamily: INTER.bold, color: "#FFFFFF", fontSize: 30, fontWeight: "700", letterSpacing: -1.05 }} accessibilityRole="header">
              {me?.display_name ? t("hello", { name: me.display_name.split(" ")[0] }) : t("whereTo")}
            </Text>
          </View>
        </View>

      <View style={{ padding: 20, gap: 13, marginTop: -24 }}>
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
            <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "600" }}>+ {t("category")}</Text>
          </Pressable>
        )}
        <View style={{ gap: space.sm, marginTop: space.sm }}>
          <BoardButton label={t("searchTaxi")} icon="search" disabled={!origin || !destination} onPress={() => router.push({ pathname: "/results", params })} />
          <BoardButton tone="ghost" label={t("tabRequest")} icon="hand-left-outline" disabled={!origin || !destination} onPress={() => router.push({ pathname: "/request", params })} />
        </View>
      </Card>

      {active && (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/booking/${active.id}`)}>
          <LinearGradient colors={[color.electric, color.primary]} style={{ borderRadius: radius.lg, padding: space.lg, gap: space.xs }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontFamily: INTER.bold, color: color.white, fontWeight: "800", fontSize: 16, flex: 1 }}>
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
                  <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700" }]} numberOfLines={2}>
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
          <Card style={{ paddingVertical: 0 }}>
            {recent.map(([id, name], i) => (
              <BoardRow key={id} icon="time-outline" label={`${here?.name ?? ""} → ${name}`} onPress={() => setDestination(id)} last={i === recent.length - 1} />
            ))}
          </Card>
        </View>
      )}

      {features.length > 0 && (
        <View style={{ flexDirection: "row", gap: space.md }}>
          {features.includes("explore") && <Feature icon="compass" title={t("exploreTitle")} text={t("exploreSub")} onPress={() => router.push("/explore")} />}
          {features.includes("tai") && <Feature icon="sparkles" title={t("taiTitle")} text={t("taiSub")} onPress={() => router.push("/tai")} />}
          {features.includes("stays") && <Feature icon="bed-outline" title={t("stays")} text={t("staysLead")} onPress={() => router.push("/stays")} />}
        </View>
      )}
      <Small style={{ textAlign: "center" }}>{t("pilot")}</Small>
      </View>
      </ScrollView>
    </View>
  );
}

function Feature({ icon, title, text, onPress }: { icon: IconName; title: string; text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1 }}>
      <Card style={{ minHeight: 140 }}>
        <View style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={24} />
        </View>
        <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "800" }]}>{title}</Text>
        <Small>{text}</Small>
      </Card>
    </Pressable>
  );
}
