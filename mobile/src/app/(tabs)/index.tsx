import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Image, Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PageBackground } from "@/components/Glass";
import { BoardButton, BoardRow } from "@/components/boards";
import { Card, Chips, DateChips, H2, Hub, Icon, Money, PlacePicker, Small, Status, Stepper, TimeField, Wordmark, validTime, type IconName } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { tashkentDate, tashkentDay, tashkentTime, taxi } from "@/lib/taxi";
import { color, currentTheme, font, radius, space } from "@/theme";
import { StayLaunch } from "@/components/stays";
import { INTER } from "@/lib/typeface";

/** Passenger home with a compact route picker and optional ride preferences. */
export default function Home() {
  const { t, me, lang, config, places, unread } = useApp();
  const insets = useSafeAreaInsets();
  const [chosenOrigin, setOrigin] = useState<string>();
  const origin = chosenOrigin ?? config?.default_origin_id ?? "";
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState(tashkentDate());
  const [after, setAfter] = useState("");
  const [seats, setSeats] = useState(1);
  const [category, setCategory] = useState("all");
  const [datesOpen, setDatesOpen] = useState(false);
  const [more, setMore] = useState(false);
  const bookings = useLoad(() => me ? taxi.myBookings() : Promise.resolve([]), 30_000);
  const popular = useLoad(taxi.popular, 120_000);

  const here = places.find((p) => p.id === origin);
  const active = (bookings.data ?? []).find((b) => ["pending", "awaiting_payment", "confirmed"].includes(b.status));
  const recent = useMemo(() => {
    const seen = new Map<string, string>();
    for (const b of bookings.data ?? []) if (!seen.has(b.trip.destination_id)) seen.set(b.trip.destination_id, b.trip.destination_name);
    return [...seen].slice(0, 5);
  }, [bookings.data]);
  const params = { origin, destination, date, seats: String(seats), category: category === "all" ? "" : category, after: validTime(after) ? after : "" };
  const blocked: TxKey | null = !origin
    ? "pickOrigin"
    : !destination
      ? "pickDestination"
      : origin === destination
        ? "sameEnds"
        : null;
  // The panel opens below the fold, so on a short screen nothing appears to happen. Bring it up.
  const scroller = useRef<ScrollViewInstance | null>(null);
  const toggleMore = () => {
    const next = !more;
    setMore(next);
    if (next) setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 60);
  };
  const categories = ["all", ...(config?.vehicle_categories ?? ["economy", "comfort", "minivan"])];
  const routes = popular.data ?? [];
  const features = config?.features ?? [];
  const night = currentTheme() === "night";

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <PageBackground />
      <ScrollView ref={scroller} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 42 }} keyboardShouldPersistTaps="handled">
        {/* The design's home header: a pale warm wash with the brand burning through at the lower
            right, the scene underneath it, and dark ink on top. It was white-on-navy before the
            palette changed; on this header white would be invisible. */}
        <LinearGradient colors={[color.headerFrom, color.headerMid, color.headerTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.9 }}
          style={{ paddingHorizontal: 21, paddingTop: insets.top + 14, height: 280 + insets.top, overflow: "hidden" }}>
          {/* The scene is painted in daylight; after dark it is dimmed rather than swapped, so
              the header still has a horizon in it without lighting up the top of the screen. */}
          {/* Flush with the bottom of the header, not 18 above it. Raised, the scene left an
              18-pixel strip of bare header gradient under it, and the card only covers the
              middle 370 of 402, so the strip showed down both margins as a warm band cutting
              across the picture. In daylight it blended into the wash and nobody saw it; at
              night the header's third stop is a brown, and the band was the first thing you
              saw. The card still overlaps the scene -- it is pulled up over it -- so nothing
              is lost by letting the picture reach the edge it is measured from. */}
          <Image alt="" source={require("../../../assets/sangardak/road.webp")} resizeMode="cover"
            style={{ position: "absolute", bottom: 0, width: "100%", left: 0, height: 163, opacity: night ? 0.38 : 1 }} />
          {/* A soft wash of the header's own top colour, so the wordmark and the greeting keep
              their contrast wherever the scene happens to be light. */}
          <LinearGradient pointerEvents="none" colors={[color.heroVeil, color.heroVeilSoft, "transparent"]}
            style={{ position: "absolute", top: 0, left: 0, right: 0, height: 150 + insets.top }} />
          {/* And one at the foot, settling the header into the page.
              The header's gradient ends warm -- a brown at night, an orange by day -- and the
              page below it starts near-black or near-white. Butted together that is a hard
              colour step straight across the screen, and the card covers only the middle, so
              it showed down both margins as a band cutting through the scene. The wider the
              window the more of it there is to see, which is why it was plain at 402 and easy
              to miss at 375. Twenty-eight pixels of the page's own colour, faded in, and the
              two meet without a line. */}
          <LinearGradient pointerEvents="none" colors={["transparent", color.pageFrom]}
            style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 28 }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            <Wordmark size={31} />
            <View style={{ flex: 1 }} />
            <Hub icon="globe-outline" label={lang.toUpperCase()} accessibilityLabel={t("language")} onPress={() => router.push("/settings")} />
            {/* Alerts, not T-AI. The assistant is not finished, and a hub in the most prominent
                corner of the home screen is a promise that it is. This one opens the inbox and
                carries the unread mark from the server, so it says something true. T-AI keeps
                its row in the account menu, where it is offered rather than advertised. */}
            <Hub icon="notifications-outline" label={t("navAlerts")} accessibilityLabel={t("tabInbox")}
              dot={unread > 0} onPress={() => router.push("/(tabs)/inbox")} />
          </View>
          <View style={{ marginTop: 16, alignItems: "flex-start", gap: 3 }}>
            {me?.display_name && <Text style={[font.body, { color: color.muted }]} numberOfLines={1}>{t("hello", { name: me.display_name.split(" ")[0] })}</Text>}
            <Text style={[font.title, { color: color.topInk, fontSize: 30, lineHeight: 34, letterSpacing: -1.25 }]} accessibilityRole="header">{t("whereTo")}</Text>
          </View>
        </LinearGradient>

      <View style={{ paddingHorizontal: 16, gap: 13, marginTop: -38 }}>
      <Card style={{ gap: 4 }}>
        <PlacePicker label={t("from")} value={origin} onChange={setOrigin} places={places} icon="radio-button-on" />
        <View style={{ flexDirection: "row", alignItems: "center", height: 1, zIndex: 2 }}>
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
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Pressable accessibilityRole="button" onPress={() => setDatesOpen(!datesOpen)} style={{ minHeight: 47, flexDirection: "row", flex: 1, gap: 6, alignItems: "center" }}>
            <Icon name="calendar-outline" size={20} />
            <Text style={[font.body, { fontFamily: INTER.bold, fontSize: 14, flexShrink: 1 }]}>{tashkentDay(date, lang)}</Text>
          </Pressable>
          <Stepper label={t("passengers", { n: seats })} value={seats} onChange={setSeats} />
        </View>
        {datesOpen && <DateChips label={t("date")} value={date} onChange={(d) => { setDate(d); setDatesOpen(false); }} days={Math.min(config?.max_days_ahead ?? 14, 30)} />}
        {/* A greyed-out button with no reason beside it reads as a broken app. Say which of the
            three things is missing, and the fourth case -- ready -- says nothing at all. */}
        {blocked ? <Small style={{ textAlign: "center" }}>{t(blocked)}</Small> : null}
        <BoardButton label={t("findRides")} icon="search" disabled={Boolean(blocked)} onPress={() => router.push({ pathname: "/results", params })} />
      </Card>
      {features.includes("stays") && <StayLaunch />}
      <Card style={{ paddingVertical: 0 }}>
        <BoardRow icon="options-outline" label={t("rideOptions")} last={!more} expanded={more} onPress={toggleMore} />
        {more && <View style={{ gap: 12, paddingBottom: 14 }}>
          <TimeField label={t("time")} value={after} onChange={setAfter} />
          <Chips value={category} onChange={setCategory} options={categories.map((c) => ({ value: c, label: t(`cat.${c}` as TxKey) }))} />
          <BoardButton tone="ghost" label={t("tabRequest")} icon="hand-left-outline" disabled={Boolean(blocked)} onPress={() => !me ? router.push("/login") : router.push({ pathname: "/request", params })} />
        </View>}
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
                style={{ width: "48%" }}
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

      {(features.includes("explore") || features.includes("tai")) && (
        <View style={{ flexDirection: "row", gap: space.md }}>
          {features.includes("explore") && <Feature icon="compass" title={t("exploreTitle")} text={t("exploreSub")} onPress={() => router.push("/explore")} />}
          {features.includes("tai") && <Feature icon="sparkles" title={t("taiTitle")} text={t("taiSub")} onPress={() => router.push("/tai")} />}
        </View>
      )}
      <Small style={{ textAlign: "center" }}>{t(config?.home_routes_only ? "pilotHome" : "pilot")}</Small>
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
