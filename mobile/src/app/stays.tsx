/**
 * Houses to stay in, on the Sangardak design's own screen: a block of colour, a search bar
 * climbing into it, and the houses below.
 *
 * Two things the design shows that TBOR will not invent.
 *
 * No star rating. The design puts "★ 4.9" beside each house. A rating has to come from people
 * who stayed, and nobody has. A number nobody earned, printed beside a real family's
 * guesthouse, is the most damaging thing that could go on this screen, so the slot carries the
 * area instead and a line under the list says why there are no stars.
 *
 * No photograph of somewhere else. A house shows its own picture when it uploaded one; the
 * sample listings show the prototype illustrations, which `PropertyImage` keeps to themselves;
 * anything else gets a plain tile.
 *
 * The heart is real: saved houses are kept per account in storage, which is why it is drawn.
 *
 * The price is the cheapest room genuinely free for the chosen nights, not the cheapest room
 * the house owns, so the figure on the card is one a guest can actually have.
 */
import { router, Stack } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  PropertyImage, StayBanner, StayCard, StayCircle, StayHeart, StayListEnd, StayNote, StayPage,
  StayResult, useSavedHotels,
} from "@/components/stays";
import { DistrictMark, Empty, ErrorText, Icon, Loading, Wordmark, goBack } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { isoDay, nightsBetween, stays, type Property } from "@/lib/stays";
import { useApp } from "@/lib/state";
import { stayDate } from "@/lib/staySearch";
import { som } from "@/lib/taxi";
import { INTER } from "@/lib/typeface";
import { color, radius, space, stay } from "@/theme";

const plus = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDay(d);
};

export default function Stays() {
  const { t, lang } = useApp();
  const [from, setFrom] = useState(plus(1));
  const [to, setTo] = useState(plus(3));
  const [guests, setGuests] = useState(2);
  const [open, setOpen] = useState(false);
  const nights = nightsBetween(from, to);
  const saved = useSavedHotels();

  const load = useCallback(() => stays.properties(from, to, guests), [from, to, guests]);
  const { data, error } = useLoad(load, 0);
  const mine = useLoad(stays.mine, 0);
  const waiting = useMemo(() => (mine.data ?? []).filter((x) => x.status === "requested"), [mine.data]);

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <StayPage />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <StayBanner
            title={t("sangardak")}
            caption={t("stayHotels")}
            left={<StayCircle icon="chevron-back" label={t("back")} onPress={goBack} />}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <Wordmark size={24} tint="#FFFFFF" />
              <DistrictMark width={62} />
            </View>
          </StayBanner>

          {/* The search bar climbs 35 into the banner; that overlap is what ties the two together. */}
          <StayCard style={searchBar}>
            {/* Short months here, not "22-dekabr – 24-dekabr": two of those do not fit beside
                the guest count and the range was being cut mid-word. The range is also given
                the larger share of the bar, since it is the longer of the two. */}
            <Chip
              icon="calendar-outline"
              grow={1.7}
              label={`${stayDate(from, lang)} – ${stayDate(to, lang)}`}
              onPress={() => setOpen((v) => !v)}
            />
            <Chip icon="people-outline" label={t("stayGuestsN", { n: String(guests) })} onPress={() => setOpen((v) => !v)} />
            <StayCircle
              icon={open ? "chevron-up" : "options-outline"}
              label={t("stayDates")}
              tone="lift"
              onPress={() => setOpen((v) => !v)}
            />
          </StayCard>

          {open && (
            <StayCard style={{ marginHorizontal: 16, marginTop: 10, padding: 14, gap: space.md }}>
              <View style={{ flexDirection: "row", gap: space.md }}>
                <DayField label={t("stayArrive")} value={from} min={isoDay(new Date())} onChange={setFrom} />
                <DayField label={t("stayLeave")} value={to} min={from} onChange={setTo} />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                <Text style={{ flex: 1, fontFamily: INTER.regular, fontSize: 14, color: stay.sub }}>{t("stayGuests")}</Text>
                <Round label="−" onPress={() => setGuests(Math.max(1, guests - 1))} />
                <Text style={{ minWidth: 22, textAlign: "center", fontFamily: INTER.bold, fontSize: 17, fontWeight: "700", color: stay.ink }}>
                  {guests}
                </Text>
                <Round label="+" onPress={() => setGuests(Math.min(12, guests + 1))} />
              </View>
              {nights > 0 ? <StayNote>{t("stayNights", { n: String(nights) })}</StayNote> : null}
            </StayCard>
          )}

          {waiting.length > 0 && (
            <Pressable accessibilityRole="button" onPress={() => router.push("/stays-mine")} style={{ marginHorizontal: 16, marginTop: 12 }}>
              <StayCard style={{ flexDirection: "row", alignItems: "center", gap: space.sm, padding: 13 }}>
                <Icon name="time-outline" size={18} tint={stay.link} />
                <Text style={{ flex: 1, fontFamily: INTER.bold, fontSize: 14, fontWeight: "700", color: stay.link }}>
                  {`${t("stayMine")}: ${waiting.length} · ${t("stayWaiting")}`}
                </Text>
                <Icon name="chevron-forward" size={16} tint={stay.link} />
              </StayCard>
            </Pressable>
          )}

          <View style={{ marginHorizontal: 16, marginTop: 13, gap: 12 }}>
            <ErrorText error={error} />
            {!data ? (
              !error && <Loading />
            ) : data.length === 0 ? (
              <Empty text={t("stayEmpty")} />
            ) : (
              data.map((house) => <House key={house.id} house={house} from={from} to={to} guests={guests} saved={saved} />)
            )}
          </View>

          <View style={{ marginTop: 16, gap: space.sm }}>
            <StayListEnd label={t("stayMyBookings")} onPress={() => router.push("/stays-mine")} />
            <StayNote>{t("stayNoRating")}</StayNote>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const searchBar = {
  marginHorizontal: 16,
  marginTop: -35,
  flexDirection: "row" as const,
  alignItems: "center" as const,
  gap: 6,
  paddingVertical: 5,
  paddingLeft: 14,
  paddingRight: 10,
  minHeight: 59,
};

function House({
  house,
  from,
  to,
  guests,
  saved,
}: {
  house: Property;
  from: string;
  to: string;
  guests: number;
  saved: ReturnType<typeof useSavedHotels>;
}) {
  const { t, lang } = useApp();
  const unit = lang === "ru" ? "сум" : lang === "uz" ? "söm" : "soʻm";
  return (
    <StayResult
      name={house.name}
      caption={house.area ?? undefined}
      price={house.from_price !== null ? `${som(house.from_price)} ${unit} / ${t("stayPerNight")}` : t("stayNoRooms")}
      photo={<PropertyImage house={house} height={143} />}
      right={<StayHeart id={house.id} saved={saved} />}
      onPress={() => router.push(`/stay/${house.id}?from=${from}&to=${to}&guests=${guests}`)}
    />
  );
}

function Chip({ icon, label, onPress, grow = 1 }: { icon: "calendar-outline" | "people-outline"; label: string; onPress: () => void; grow?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ flex: grow, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 43, paddingHorizontal: 4 }}
    >
      <Icon name={icon} size={17} tint={stay.link} />
      <Text style={{ fontFamily: INTER.bold, fontSize: 14, fontWeight: "700", color: stay.ink, letterSpacing: -0.45 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A date, typed as a date. On the web this is the browser's own picker. */
function DayField({ label, value, min, onChange }: { label: string; value: string; min?: string; onChange: (v: string) => void }) {
  return (
    <View style={{ flex: 1, gap: space.xs }}>
      <Text style={{ fontFamily: INTER.bold, fontSize: 13, fontWeight: "700", color: stay.sub }}>{label}</Text>
      <input
        type="date"
        value={value}
        min={min}
        aria-label={label}
        onChange={(e: { target: { value: string } }) => onChange(e.target.value)}
        style={{
          fontFamily: "Inter", fontSize: 15, color: stay.ink, background: "rgba(255,255,255,0.75)",
          border: `1px solid ${stay.divider}`, borderRadius: radius.sm, padding: "11px 12px", width: "100%",
        }}
      />
    </View>
  );
}

function Round({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        { width: 34, height: 34, borderRadius: 17, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text style={{ fontFamily: INTER.bold, fontSize: 18, fontWeight: "700", color: stay.link }}>{label}</Text>
    </Pressable>
  );
}
