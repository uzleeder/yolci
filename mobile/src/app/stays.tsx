import { router, Stack } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { PageBackground } from "@/components/Glass";
import { BoardChip, BoardHeader, BoardNote, Sheet } from "@/components/boards";
import { Card, Empty, ErrorText, Loading, Money, Small, goBack } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { isoDay, nightsBetween, photoUrl, stays, type Property } from "@/lib/stays";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { INTER } from "@/lib/typeface";
import { color, font, radius, space } from "@/theme";

const plus = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDay(d);
};

/**
 * Houses to stay in, for the districts the pilot serves -- today the Sangardak gorge.
 *
 * Three things the design asked for are deliberately absent. There are no star ratings, because
 * a rating has to come from people who stayed and nobody has yet. There is no photograph unless
 * the house uploaded one, because TBOR does not illustrate a real place with a picture of
 * somewhere else. And the price shown is the cheapest room that is actually free for the chosen
 * nights, not the cheapest the house owns, so the figure on the card is one a guest can have.
 */
export default function Stays() {
  const { t } = useApp();
  const [from, setFrom] = useState(plus(1));
  const [to, setTo] = useState(plus(3));
  const [guests, setGuests] = useState(2);
  const nights = nightsBetween(from, to);

  const load = useCallback(() => stays.properties(from, to, guests), [from, to, guests]);
  const { data, error } = useLoad(load, 0);
  const mine = useLoad(stays.mine, 0);
  const waiting = useMemo(() => (mine.data ?? []).filter((s) => s.status === "requested"), [mine.data]);

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageBackground />
      <BoardHeader title={t("stays")} onBack={goBack} />
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: 0, paddingBottom: 140, gap: space.lg }}>
        <Sheet>
          <Text style={font.h2} accessibilityRole="header">
            {t("staysLead")}
          </Text>
          <View style={{ flexDirection: "row", gap: space.md }}>
            <DayField label={t("stayArrive")} value={from} min={isoDay(new Date())} onChange={setFrom} />
            <DayField label={t("stayLeave")} value={to} min={from} onChange={setTo} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <Text style={font.small}>{t("stayGuests")}</Text>
            <Stepper value={guests} onChange={setGuests} />
            {nights > 0 ? <Small>{t("stayNights").replace("{n}", String(nights))}</Small> : null}
          </View>
        </Sheet>

        {waiting.length > 0 && (
          <Pressable accessibilityRole="button" onPress={() => router.push("/stays-mine")}>
            <BoardNote text={`${t("stayMine")}: ${waiting.length} · ${t("stayWaiting")}`} />
          </Pressable>
        )}

        <ErrorText error={error} />
        {!data ? (
          !error && <Loading />
        ) : data.length === 0 ? (
          <Empty text={t("stayNoRooms")} />
        ) : (
          data.map((house) => <HouseCard key={house.id} house={house} from={from} to={to} guests={guests} />)
        )}
      </ScrollView>
    </View>
  );
}

/** A date, typed as a date. On the web this is the browser's own picker. */
function DayField({ label, value, min, onChange }: { label: string; value: string; min?: string; onChange: (v: string) => void }) {
  return (
    <View style={{ flex: 1, gap: space.xs }}>
      <Text style={{ fontFamily: INTER.bold, fontSize: 13, fontWeight: "700", color: color.muted }}>{label}</Text>
      <input
        type="date"
        value={value}
        min={min}
        aria-label={label}
        onChange={(e: { target: { value: string } }) => onChange(e.target.value)}
        style={{
          fontFamily: "Inter", fontSize: 15, color: color.text, background: color.surface,
          border: `1px solid ${color.line}`, borderRadius: radius.sm, padding: "11px 12px", width: "100%",
        }}
      />
    </View>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const step = (by: number) => onChange(Math.min(12, Math.max(1, value + by)));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <Round label="−" onPress={() => step(-1)} />
      <Text style={{ fontFamily: INTER.bold, fontSize: 17, fontWeight: "800", color: color.text, minWidth: 22, textAlign: "center" }}>{value}</Text>
      <Round label="+" onPress={() => step(1)} />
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
      <Text style={{ fontFamily: INTER.bold, fontSize: 18, fontWeight: "800", color: color.primary }}>{label}</Text>
    </Pressable>
  );
}

function HouseCard({ house, from, to, guests }: { house: Property; from: string; to: string; guests: number }) {
  const { t } = useApp();
  const open = () => router.push(`/stay/${house.id}?from=${from}&to=${to}&guests=${guests}`);
  return (
    <Pressable accessibilityRole="button" onPress={open}>
      <Card style={{ padding: 0, overflow: "hidden", gap: 0 }}>
        <Photo id={house.photo_ids[0]} name={house.name} />
        <View style={{ padding: space.md, gap: 6 }}>
          <Text style={{ fontFamily: INTER.bold, fontSize: 18, fontWeight: "700", letterSpacing: -0.6, color: color.text }}>{house.name}</Text>
          <Small>{house.area ?? ""}</Small>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
            {house.amenities.slice(0, 3).map((a) => (
              <BoardChip key={a} label={t(`amenity.${a}` as TxKey)} />
            ))}
          </View>
          {house.from_price !== null ? (
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 4 }}>
              <Small>{t("stayFrom")}</Small>
              <Money amount={house.from_price} style={{ fontFamily: INTER.bold, fontSize: 18 }} />
              <Small>/ {t("stayPerNight")}</Small>
            </View>
          ) : (
            <Small>{t("stayNoRooms")}</Small>
          )}
          {house.note ? <Small>{t("stayDemo")}</Small> : null}
        </View>
      </Card>
    </Pressable>
  );
}

/**
 * The house's own photograph, or a plain tile when it has none.
 *
 * The tile is deliberately plain: a stock picture of some other guesthouse would be prettier and
 * would be a lie about a real place.
 */
export function Photo({ id, name, height = 150 }: { id?: string; name: string; height?: number }) {
  if (id) {
    return <Image alt={name} source={{ uri: photoUrl(id) }} style={{ width: "100%", height }} />;
  }
  return (
    <View style={{ width: "100%", height, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: INTER.bold, fontSize: height * 0.3, fontWeight: "800", color: color.glassEdge }}>
        {name.trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}
