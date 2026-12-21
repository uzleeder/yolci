import { LinearGradient } from "expo-linear-gradient";
import { Image, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoardChip, BoardRow, RouteTimeline } from "@/components/boards";
import { Button, Card, Empty, Hub, Icon, Money, Small, Status, Wordmark } from "@/components/ui";
import { useApp } from "@/lib/state";
import { tashkentDay, tashkentTime, type Trip } from "@/lib/taxi";
import { INTER } from "@/lib/typeface";
import { color, drive, font } from "@/theme";
import { PageBackground } from "./Glass";

const art: Record<string, number> = {
  economy: require("../../assets/vehicles/economy.webp"),
  comfort: require("../../assets/vehicles/business.webp"),
  business: require("../../assets/vehicles/business.webp"),
  premium: require("../../assets/vehicles/premium.webp"),
};

export type NextRide = Pick<Trip, "origin_name" | "destination_name" | "departs_at" | "pickup_note" |
  "seats_total" | "seats_free" | "seat_price" | "status">;

export function DriverHome({ name, plate, category, next, count, net, onPassengers, onEarnings, onAlerts, children, sample = false }: {
  name: string; plate?: string | null; category?: string; next?: NextRide; count?: number; net?: number;
  onPassengers: () => void; onEarnings: () => void; onAlerts: () => void;
  sample?: boolean; children?: React.ReactNode;
}) {
  const { t, lang, unread } = useApp();
  const { top } = useSafeAreaInsets();
  const hour = Number(tashkentTime(new Date().toISOString()).slice(0, 2));
  const car = art[category ?? "economy"];
  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <PageBackground />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 36 }}>
        <LinearGradient colors={[color.headerFrom, color.headerTo, color.btnFrom]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ paddingHorizontal: 21, height: 247 + top, paddingTop: top + 15, overflow: "hidden" }}>
          <LinearGradient colors={["transparent", color.electric]} style={{ position: "absolute", height: 227, width: "100%", right: -80, bottom: -12, opacity: 0.74, borderTopLeftRadius: 240 }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
            <Wordmark size={31} />
            <Text style={{ ...font.small, color: drive.sub, flex: 1 }}>{t("tabDriver")}</Text>
            <Hub icon="notifications-outline" accessibilityLabel={t("notifications")} dot={unread > 0} onPress={onAlerts} />
          </View>
          {car && <Image alt="" source={car} resizeMode="contain" style={{ position: "absolute", width: "54%", height: 146, right: 1, bottom: 17 }} />}
          <View style={{ marginTop: 19, alignItems: "flex-start", maxWidth: car ? "52%" : "100%", gap: 7 }}>
            <Text style={{ ...font.small, color: drive.sub }}>{t(hour < 12 ? "greetMorning" : hour < 18 ? "greetDay" : "greetEvening")}</Text>
            <Text numberOfLines={1} style={{ ...font.title, color: drive.ink, fontSize: 28 }}>{name}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: drive.icFill, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 18, borderWidth: 1, borderColor: drive.cardEdge }}>
              <Icon name={sample ? "eye-outline" : "shield-checkmark"} tint={drive.icInk} size={14} />
              <Text numberOfLines={1} style={{ color: drive.icInk, flexShrink: 1, fontFamily: INTER.bold, fontSize: 12 }}>{t(sample ? "previewData" : "driverVerified")}</Text>
            </View>
            {!!plate && <Text style={{ ...font.small, color: drive.ink, fontFamily: INTER.bold }}>{plate}</Text>}
          </View>
        </LinearGradient>
        <View style={{ paddingHorizontal: 16, gap: 13, marginTop: -28 }}>
          {next ? (
            <Card style={{ gap: 13 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 5 }}>
                <BoardChip icon="navigate-outline" label={t("nextTrip")} />
                <Status status={next.status} />
              </View>
              <RouteTimeline fromTime={tashkentTime(next.departs_at)} fromPlace={next.origin_name}
                fromDetail={next.pickup_note ?? undefined} toTime="—" toPlace={next.destination_name}
                toDetail={tashkentDay(next.departs_at, lang)} />
              <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: color.line, paddingTop: 10, gap: 6 }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={font.h3}>{t("seatsFree", { n: next.seats_free })} / {next.seats_total}</Text>
                  {count !== undefined && <Small>{t("bookingsMade", { n: count })}</Small>}
                </View>
                <View style={{ alignItems: "flex-end", gap: 3 }}>
                  <Money amount={next.seat_price} style={{ fontSize: 19 }} />
                  <Small>{t("perSeat")}</Small>
                </View>
              </View>
              <Button label={t("passengerList")} icon="people-outline" onPress={onPassengers} />
            </Card>
          ) : <Empty text={t("nothingYet")} />}
          <Card style={{ paddingVertical: 0 }}>
            <BoardRow icon="wallet-outline" label={t("navEarnings")} onPress={onEarnings} last
              value={net !== undefined ? <Money amount={net} /> : undefined} />
          </Card>
          {children}
        </View>
      </ScrollView>
    </View>
  );
}
