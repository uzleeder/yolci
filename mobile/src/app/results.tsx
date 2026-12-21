import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PageBackground } from "@/components/Glass";
import { BoardButton, BoardHeader, BoardSegmented, Sheet } from "@/components/boards";
import { Card, Chips, Empty, ErrorText, H2, Icon, Loading, Money, Small, Tag } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useOverlay } from "@/components/Overlay";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { tashkentDay, tashkentTime, taxi, type Trip } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

type Sort = "time" | "price" | "seats";

/**
 * The departures for a route and day, from board 2: the route in the header, the day and party
 * size under it, and one card per published journey.
 *
 * The boards also put a "Fixed time" or "When full" badge on each card. Yölçi has no such field —
 * a journey has a departure time and nothing that says whether the driver waits — so there is no
 * badge here rather than one that guesses. Adding it means a column on the journey and a choice
 * on the publish screen.
 */
export default function Results() {
  const { t, lang, config, places, me } = useApp();
  const p = useLocalSearchParams<{ origin: string; destination: string; date: string; seats: string; category?: string; after?: string }>();
  const seats = Number(p.seats) || 1;
  const [category, setCategory] = useState(p.category || "all");
  const [sort, setSort] = useState<Sort>("time");
  const [filters, setFilters] = useState(false);
  // What the sheet is holding while it is open. The sheet has an Apply button, so nothing it
  // touches may take effect before that button is pressed -- otherwise Apply is decoration and
  // closing the sheet silently keeps changes the reader may have been only trying out.
  const [draftCategory, setDraftCategory] = useState(category);
  const openFilters = () => {
    setDraftCategory(category);
    setFilters(true);
  };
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
  const when = `${p.date ? tashkentDay(`${p.date}T07:00:00Z`, lang) : ""}${p.after ? `, ${p.after}` : ""} · ${t("passengers", { n: seats })}`;

  // The filter sheet goes on the app's overlay layer: a Modal would mount at the document root
  // on web, outside the phone frame. See components/Overlay.tsx.
  useOverlay(
    "results:filters",
    filters,
    <View style={{ flex: 1, justifyContent: "flex-end" }}>
    <Pressable style={{ flex: 1, backgroundColor: color.overlay }} onPress={() => setFilters(false)} accessibilityLabel={t("close")} />
    <SafeAreaView edges={["bottom"]} style={{ backgroundColor: color.surface, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: space.xl, gap: space.lg }}>
      <H2>{t("filters")}</H2>
      {/* Sorting is not here. It sits on the page as a segmented row, the way the design draws
          it, and takes effect as it is pressed -- which is what an inline control should do.
          Repeating it inside a sheet that also says "Apply" asked the same question twice and
          answered it two different ways. */}
      <Small>{t("category")}</Small>
      <Chips
        value={draftCategory}
        onChange={setDraftCategory}
        options={categories.map((c) => ({ value: c, label: t(`cat.${c}` as TxKey) }))}
      />
      <BoardButton
        label={t("apply")}
        onPress={() => {
          setCategory(draftCategory);
          setFilters(false);
        }}
      />
      <BoardButton tone="ghost" label={t("telegramCancel")} onPress={() => setFilters(false)} />
    </SafeAreaView>
    </View>,
  );

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageBackground />
      <BoardHeader title={route} onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))} />
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: 0, paddingBottom: 140, gap: space.lg }}>
        <Sheet>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "800", flex: 1 }]} numberOfLines={1}>
              {when}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={openFilters}
              style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: space.md, minHeight: 40, borderRadius: radius.pill, backgroundColor: color.ice }}
            >
              <Icon name="options-outline" size={17} />
              <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700" }}>{t("filters")}</Text>
            </Pressable>
          </View>
          <BoardSegmented
            value={sort}
            onChange={setSort}
            options={[
              { value: "time", label: t("sortTime") },
              { value: "price", label: t("sortPrice") },
              { value: "seats", label: t("sortSeats") },
            ]}
          />
          {category !== "all" && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Tag label={t(`cat.${category}` as TxKey)} />
              <Pressable accessibilityRole="button" accessibilityLabel={t("clearSearch")} onPress={() => setCategory("all")} hitSlop={8}>
                <Icon name="close-circle" size={18} />
              </Pressable>
            </View>
          )}
        </Sheet>

        <ErrorText error={error} />
        {data === undefined && !error ? (
          <Loading />
        ) : trips.length === 0 ? (
          <View style={{ gap: space.md }}>
            <Image alt="" source={require("../../assets/sangardak/car.webp")} resizeMode="contain" style={{ alignSelf: "center", width: "72%", height: 114 }} />
            <Empty text={`${t("noTrips")} ${t("noTripsHint")}`} />
            <BoardButton tone="ghost" icon="hand-left-outline" label={t("tabRequest")} onPress={() => !me ? router.push("/login") : router.replace({ pathname: "/request", params: p })} />
          </View>
        ) : (
          <>
            {trips.map((trip) => (
              <TripCard key={trip.id} trip={trip} seats={seats} />
            ))}
            <Pressable accessibilityRole="button" onPress={reload} disabled={busy} style={{ alignSelf: "center", minHeight: 40, justifyContent: "center" }}>
              <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700" }}>{busy ? "…" : "↻"}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** One departure, laid out as board 2 draws it: time and fare large, driver and pickup beneath. */
function TripCard({ trip, seats }: { trip: Trip; seats: number }) {
  const { t } = useApp();
  const cat = trip.driver.vehicle.category ?? "economy";
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/trip/[id]", params: { id: trip.id, seats: String(seats) } })}>
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={{ fontFamily: INTER.bold, fontSize: 30, fontWeight: "800", color: color.text, letterSpacing: -0.5 }}>{tashkentTime(trip.departs_at)}</Text>
            <Small>{trip.driver.vehicle.make_model}</Small>
          </View>
          <View style={{ alignItems: "flex-end", gap: 1 }}>
            <Small>{t("seatsFree", { n: trip.seats_free })}</Small>
            <Money amount={(trip.seat_price + trip.seat_commission) * seats} style={{ fontFamily: INTER.regular, fontSize: 23 }} />
            <Small>{t("passengers", { n: seats })}</Small>
          </View>
        </View>
        <View style={{ height: 1, backgroundColor: color.line }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Text style={{ fontFamily: INTER.bold, fontWeight: "800", color: color.text, flexShrink: 1 }} numberOfLines={1}>
            {trip.driver.name}
          </Text>
          {trip.driver.rating != null && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Icon name="star" size={14} tint={color.star} />
              <Text style={{ fontFamily: INTER.bold, fontWeight: "700", color: color.text }}>{trip.driver.rating.toFixed(1)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          <Text style={{ color: color.muted }} numberOfLines={1}>
            {trip.pickup_point?.name ?? t(`cat.${cat}` as TxKey)}
          </Text>
          <Icon name="chevron-forward" size={18} tint={color.muted} />
        </View>
      </Card>
    </Pressable>
  );
}
