import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Avatar, SuccessTick } from "@/components/people";
import { BoardChoice } from "@/components/boards";
import { Button, Card, ErrorText, Icon, Loading, Money, Screen, Small, Title, TopBar, goBack } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { som, tashkentDay, tashkentTime, taxi, type Booking } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/**
 * Choose how many seats. The plan shows the car's passenger seats: the free ones can be picked,
 * the others are taken. The server holds the seats atomically, so two people never get the same.
 */
export default function Seats() {
  const { t, lang, config } = useApp();
  const p = useLocalSearchParams<{ id: string; seats?: string }>();
  const load = useCallback(() => taxi.trip(p.id), [p.id]);
  const { data: trip, error } = useLoad(load, 0);
  const [count, setCount] = useState(Number(p.seats) || 1);
  const online = config?.payment_methods ?? [];
  // Cash is the default: it is what the pilot runs on, and board 13 shows it already chosen.
  const [method, setMethod] = useState<string>("cash");
  const action = useAction();
  const [booking, setBooking] = useState<Booking | null>(null);
  // Whether these seats come out of the driver's women-only block.
  const [forWomen, setForWomen] = useState(false);

  if (!trip) return <Screen>{error ? <ErrorText error={error} /> : <Loading />}</Screen>;
  const perSeat = trip.seat_price + trip.seat_commission;
  const total = perSeat * count;

  if (booking) {
    return (
      <Screen>
        <Stack.Screen options={{ headerShown: false }} />
        <SuccessTick />
        <View style={{ alignItems: "center", gap: space.sm }}>
          <Title>{t("confirmedTitle")}</Title>
          <Small style={{ textAlign: "center" }}>{t("booked", { m: config?.driver_reply_minutes ?? 10 })}</Small>
        </View>
        <Card style={{ alignItems: "center" }}>
          <Small>{t("bookingId")}</Small>
          <Text style={[font.title, { letterSpacing: 2 }]}>#{booking.id.slice(0, 8).toUpperCase()}</Text>
        </Card>
        <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Avatar name={trip.driver.name} size={48} />
          <View style={{ flex: 1 }}>
            <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700" }]}>{trip.driver.name}</Text>
            <Small>
              {trip.origin_name} → {trip.destination_name} · {tashkentDay(trip.departs_at, lang)}, {tashkentTime(trip.departs_at)}
            </Small>
          </View>
          <Money amount={booking.total} style={{ fontFamily: INTER.regular, fontSize: 16 }} />
        </Card>
        <Button label={t("viewTrip")} onPress={() => router.replace(`/booking/${booking.id}`)} />
        <Button kind="secondary" label={t("backHome")} onPress={() => router.replace("/(tabs)")} />
      </Screen>
    );
  }

  // Passenger seats laid out like the car: one next to the driver, then rows of three.
  const seatsInCar = trip.seats_total;
  const free = trip.seats_free;
  const seatIndex = Array.from({ length: seatsInCar }, (_, i) => i);
  const rows: number[][] = [[0], ...Array.from({ length: Math.ceil((seatsInCar - 1) / 3) }, (_, r) => seatIndex.slice(1 + r * 3, 4 + r * 3))];
  const takenCount = seatsInCar - free;
  // The block starts in the back row, not in the front seat beside the driver: that is where a
  // woman travelling alone is put at the rank, and the app should not say otherwise. Only a car
  // given over entirely to the block takes the front seat in as well.
  const womenSeats = trip.women_seats;
  const isWomen = (i: number) => (womenSeats >= seatsInCar ? true : i >= 1 && i <= womenSeats);
  const womenFree = trip.women_free;
  const general = free - womenFree;
  const limit = Math.max(1, forWomen ? womenFree : general);
  const state = (i: number) => (i >= seatsInCar - takenCount ? "taken" : i < count ? "chosen" : "free");

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title={t("selectSeats")} onBack={goBack} />
      <Title>{t("selectSeats")}</Title>
      <Card style={{ alignItems: "center" }}>
        <View style={{ width: 210, borderRadius: 60, borderWidth: 3, borderColor: color.line, padding: space.lg, gap: space.md, backgroundColor: color.surface }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Seat kind="driver" label={t("driverSeat")} />
            <SeatButton index={0} state={state(0)} women={isWomen(0)} onPress={(i) => setCount(Math.min(limit, i + 1))} />
          </View>
          {rows.slice(1).map((row, r) => (
            <View key={r} style={{ flexDirection: "row", justifyContent: "space-between" }}>
              {row.map((i) => (
                <SeatButton key={i} index={i} state={state(i)} women={isWomen(i)} onPress={(n) => setCount(Math.min(limit, n + 1))} />
              ))}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: space.lg, marginTop: space.md }}>
          <Legend tint={color.primary} label={t("selected", { n: count })} />
          <Legend tint={color.white} label={t("freeSeat")} />
          <Legend tint={color.line} label={t("takenSeat")} />
          {womenSeats > 0 && <Legend tint={color.women} label={t("womenSeat")} />}
        </View>
      </Card>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={font.body}>
            {t("perSeat")} × {count}
          </Text>
          <Money amount={trip.seat_price * count} style={{ fontFamily: INTER.regular, fontSize: 16 }} />
        </View>
        {trip.seat_commission > 0 && (
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={font.body}>{t("fee")}</Text>
            <Money amount={trip.seat_commission * count} style={{ fontFamily: INTER.regular, fontSize: 16 }} />
          </View>
        )}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={[font.h2]}>{t("total")}</Text>
          <Money amount={total} style={{ fontFamily: INTER.regular, fontSize: 24 }} />
        </View>
        {womenFree > 0 && (
          <>
            <BoardChoice
              icon="female-outline"
              label={t("womenBook")}
              detail={t("womenFree", { n: womenFree })}
              selected={forWomen}
              onPress={() => {
                setForWomen(!forWomen);
                setCount(1);
              }}
            />
            <Small>{t("womenNote")}</Small>
          </>
        )}
        {/* Cash is a choice of its own, not the absence of one: board 13 lists it first, and it
            is what the pilot actually runs on. A card method sends the passenger to that
            gateway's own checkout page — TBOR never sees or stores a card number. */}
        <Text style={[font.h2, { marginTop: space.sm }]}>{t("howPay")}</Text>
        <BoardChoice
          icon="cash-outline"
          label={t("payCashRow")}
          detail={t("payCashNote")}
          selected={method === "cash"}
          onPress={() => setMethod("cash")}
        />
        {online.map((m) => (
          <BoardChoice
            key={m}
            icon="card-outline"
            label={t(`method.${m}` as TxKey)}
            detail={t("payAtCheckout")}
            selected={method === m}
            onPress={() => setMethod(m)}
          />
        ))}
      </Card>
      <ErrorText error={action.error} />
      <Button
        label={`${t("confirmBooking")} · ${som(total)}`}
        icon="checkmark-circle"
        busy={action.busy}
        onPress={async () => {
          const b = await action.run(() => taxi.book(trip.id, count, method === "cash" ? null : method, forWomen));
          if (b) setBooking(b);
        }}
      />
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ alignItems: "center", minHeight: 44, justifyContent: "center" }}>
        <Text style={{ fontFamily: INTER.bold, color: color.muted, fontWeight: "700" }}>{t("cancel")}</Text>
      </Pressable>
    </Screen>
  );
}

function Seat({ kind, label }: { kind: "driver"; label: string }) {
  return (
    <View style={{ width: 48, height: 52, borderRadius: radius.md, backgroundColor: color.deep, alignItems: "center", justifyContent: "center" }} accessibilityLabel={label}>
      <Icon name={kind === "driver" ? "disc" : "person"} size={22} tint={color.white} />
    </View>
  );
}

function SeatButton({ index, state, women, onPress }: { index: number; state: "free" | "chosen" | "taken"; women?: boolean; onPress: (i: number) => void }) {
  // A women's seat keeps its own colour whether it is free or taken, so the block reads as a block.
  const tint = women ? color.women : color.primary;
  const bg = state === "chosen" ? tint : state === "taken" ? color.line : women ? color.womenSoft : color.surface;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: state === "chosen", disabled: state === "taken" }}
      accessibilityLabel={`${index + 1}`}
      disabled={state === "taken"}
      onPress={() => onPress(index)}
      style={{ width: 48, height: 52, borderRadius: radius.md, backgroundColor: bg, borderWidth: 2, borderColor: state === "free" ? tint : bg, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name={women ? "female" : "person"} size={20} tint={state === "chosen" ? color.white : state === "taken" ? color.muted : tint} />
    </Pressable>
  );
}

function Legend({ tint, label }: { tint: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: tint, borderWidth: 1, borderColor: color.primary }} />
      <Text style={{ fontFamily: INTER.regular, fontSize: 12, color: color.muted }}>{label}</Text>
    </View>
  );
}
