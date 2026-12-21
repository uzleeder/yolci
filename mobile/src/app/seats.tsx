import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Avatar, SuccessTick } from "@/components/people";
import { BoardChoice } from "@/components/boards";
import { Button, Card, ErrorText, Icon, Loading, Money, Note, Screen, Small, Title, goBack } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { som, tashkentDay, tashkentTime, taxi, type Booking, type Seat as SeatRow } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/**
 * Steps 02 and 03 of the pilot document, which are two different things.
 *
 * Choosing seats holds them: for a few minutes they are this passenger's and nobody else's,
 * nothing is booked, and the countdown is on screen because a hold the passenger cannot see
 * running out is a hold that surprises them. Confirming is what issues the booking and the
 * boarding code.
 *
 * The seat map is the car's real one, read from the server. The old screen drew the last N
 * seats as taken because it only knew a count; it could show B3 occupied while the person
 * sitting there had in fact booked B1.
 */
export default function Seats() {
  const { t, config } = useApp();
  const p = useLocalSearchParams<{ id: string; seats?: string }>();
  const load = useCallback(
    async () => ({ trip: await taxi.trip(p.id), seats: await taxi.tripSeats(p.id) }),
    [p.id],
  );
  const { data, error, reload } = useLoad(load, 0);
  const [chosen, setChosen] = useState<string[]>([]);
  const online = config?.payment_methods ?? [];
  // Cash is the default: it is what the pilot runs on, and board 13 shows it already chosen.
  const [method, setMethod] = useState<string>("cash");
  const action = useAction();
  const [held, setHeld] = useState<Booking | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [forWomen, setForWomen] = useState(false);

  if (!data) return <Screen>{error ? <ErrorText error={error} /> : <Loading />}</Screen>;
  const { trip, seats } = data;
  const perSeat = trip.seat_price + trip.seat_commission;

  if (booking) return <Issued booking={booking} />;
  if (held) {
    return (
      <Holding
        booking={held}
        busy={action.busy}
        error={action.error}
        onGiveUp={() => {
          setHeld(null);
          setChosen([]);
          reload();
        }}
        onConfirm={async () => {
          const b = await action.run(() => taxi.confirmHold(held.id));
          if (b) setBooking(b);
        }}
      />
    );
  }

  // The map as the car is laid out: A1 beside the driver, then rows of three behind it.
  const rows: SeatRow[][] = [seats.slice(0, 1), ...chunk(seats.slice(1), 3)];
  const womenFree = seats.filter((s) => s.for_women && !s.taken).length;
  // A hold is all of one kind: the server takes the women's block and the general seats by
  // different rules, so a pair cannot straddle the two.
  const pickable = (s: SeatRow) => !s.taken && s.for_women === forWomen;
  const toggle = (label: string) =>
    setChosen((c) => (c.includes(label) ? c.filter((x) => x !== label) : [...c, label]));
  const total = perSeat * chosen.length;

  return (
    <Screen title={t("selectSeats")} onBack={goBack}>
      <Stack.Screen options={{ headerShown: false }} />
      <Title>{t("selectSeats")}</Title>
      <Small>{t("pickSeats")}</Small>
      {trip.fills_when_full && trip.latest_at && (
        <Note icon="time-outline">
          {t("mayLeaveLater")} {t("notLaterThan", { time: tashkentTime(trip.latest_at) })}
        </Note>
      )}
      <Card style={{ alignItems: "center" }}>
        <View style={{ width: 210, borderRadius: 60, borderWidth: 3, borderColor: color.line, padding: space.lg, gap: space.md, backgroundColor: color.surface }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <DriverSeat label={t("driverSeat")} />
            {rows[0]?.[0] && (
              <SeatButton
                seat={rows[0][0]}
                chosen={chosen.includes(rows[0][0].label)}
                enabled={pickable(rows[0][0])}
                takenLabel={t("seatTaken")}
                onPress={toggle}
              />
            )}
          </View>
          {rows.slice(1).map((row, r) => (
            <View key={r} style={{ flexDirection: "row", justifyContent: "space-between" }}>
              {row.map((s) => (
                <SeatButton
                  key={s.label}
                  seat={s}
                  chosen={chosen.includes(s.label)}
                  enabled={pickable(s)}
                  takenLabel={t("seatTaken")}
                  onPress={toggle}
                />
              ))}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: space.lg, marginTop: space.md, flexWrap: "wrap", justifyContent: "center" }}>
          <Legend tint={color.primary} label={t("selected", { n: chosen.length })} />
          <Legend tint={color.white} label={t("freeSeat")} />
          <Legend tint={color.line} label={t("takenSeat")} />
          {seats.some((s) => s.for_women) && <Legend tint={color.women} label={t("womenSeat")} />}
        </View>
      </Card>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={font.body}>
            {t("perSeat")} × {chosen.length}
          </Text>
          <Money amount={trip.seat_price * chosen.length} style={{ fontFamily: INTER.regular, fontSize: 16 }} />
        </View>
        {trip.seat_commission > 0 && (
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={font.body}>{t("fee")}</Text>
            <Money amount={trip.seat_commission * chosen.length} style={{ fontFamily: INTER.regular, fontSize: 16 }} />
          </View>
        )}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={font.h2}>{t("total")}</Text>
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
                setChosen([]);
              }}
            />
            <Small>{t("womenNote")}</Small>
          </>
        )}
        {/* Cash is a choice of its own, not the absence of one: board 13 lists it first, and it
            is what the pilot actually runs on. A card method sends the passenger to that
            gateway's own checkout page — Yölçi never sees or stores a card number. */}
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
        label={chosen.length ? `${t("holdSeats")} · ${som(total)}` : t("holdSeats")}
        icon="arrow-forward"
        busy={action.busy}
        disabled={chosen.length === 0}
        onPress={async () => {
          const b = await action.run(() =>
            taxi.book(trip.id, chosen.length, method === "cash" ? null : method, forWomen, chosen),
          );
          if (b) setHeld(b);
          else reload(); // somebody took one of them: show the map as it now stands
        }}
      />
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ alignItems: "center", minHeight: 44, justifyContent: "center" }}>
        <Text style={{ fontFamily: INTER.bold, color: color.muted, fontWeight: "700" }}>{t("cancel")}</Text>
      </Pressable>
    </Screen>
  );
}

/** Step 02 → 03: the seats are held, the clock is visible, and nothing has been booked yet. */
function Holding({
  booking,
  busy,
  error,
  onConfirm,
  onGiveUp,
}: {
  booking: Booking;
  busy: boolean;
  error: unknown;
  onConfirm: () => void;
  onGiveUp: () => void;
}) {
  const { t, lang } = useApp();
  const left = useCountdown(booking.respond_by);
  const out = left === "0:00";
  return (
    <Screen title={t("seatsHeld")} onBack={onGiveUp}>
      <Stack.Screen options={{ headerShown: false }} />
      <Title>{t("seatsHeld")}</Title>
      <Card style={{ alignItems: "center", gap: space.sm }}>
        <Small>{t("yourSeats")}</Small>
        <Text style={[font.title, { letterSpacing: 2 }]}>{booking.seat_labels.join(" · ")}</Text>
        <Money amount={booking.total} style={{ fontFamily: INTER.regular, fontSize: 24 }} />
      </Card>
      <Note icon={out ? "alert-circle-outline" : "time-outline"}>
        {out ? t("holdRanOut") : t("holdLeft", { m: left })}
      </Note>
      <Card>
        <Small>
          {booking.trip.origin_name} → {booking.trip.destination_name} ·{" "}
          {tashkentDay(booking.trip.departs_at, lang)}, {tashkentTime(booking.trip.departs_at)}
        </Small>
        {(booking.trip.pickup_point || booking.trip.pickup_note) && (
          <Small>
            {t("pickup")}: {[booking.trip.pickup_point?.name, booking.trip.pickup_note].filter(Boolean).join(" — ")}
          </Small>
        )}
        <Small>
          {t("payMethod")}: {booking.payment_method === "cash" ? t("payCash") : booking.payment_method}
        </Small>
      </Card>
      <ErrorText error={error} />
      <Button
        label={`${t("confirmBooking")} · ${som(booking.total)}`}
        icon="checkmark-circle"
        busy={busy}
        disabled={out}
        onPress={onConfirm}
      />
      <Pressable accessibilityRole="button" onPress={onGiveUp} style={{ alignItems: "center", minHeight: 44, justifyContent: "center" }}>
        <Text style={{ fontFamily: INTER.bold, color: color.muted, fontWeight: "700" }}>{t("cancel")}</Text>
      </Pressable>
    </Screen>
  );
}

/** Step 03 done: one booking, however many seats, and the code to show at the pickup point. */
function Issued({ booking }: { booking: Booking }) {
  const { t, lang } = useApp();
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <SuccessTick />
      <View style={{ alignItems: "center", gap: space.sm }}>
        <Title>{t("confirmedTitle")}</Title>
        <Small style={{ textAlign: "center" }}>{t("booked")}</Small>
      </View>
      <Card style={{ alignItems: "center", gap: space.sm }}>
        <Small>{t("boardingCode")}</Small>
        <Text style={[font.title, { letterSpacing: 6, fontSize: 34 }]}>{booking.boarding_code}</Text>
        <Small style={{ textAlign: "center" }}>{t("showAtPickup")}</Small>
      </Card>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <Avatar name={booking.trip.driver.name} size={48} />
        <View style={{ flex: 1 }}>
          <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700" }]}>{booking.trip.driver.name}</Text>
          <Small>
            {booking.trip.origin_name} → {booking.trip.destination_name} ·{" "}
            {tashkentDay(booking.trip.departs_at, lang)}, {tashkentTime(booking.trip.departs_at)}
          </Small>
          <Small>
            {t("yourSeats")}: {booking.seat_labels.join(", ")}
          </Small>
        </View>
        <Money amount={booking.total} style={{ fontFamily: INTER.regular, fontSize: 16 }} />
      </Card>
      <Button label={t("viewTrip")} onPress={() => router.replace(`/booking/${booking.id}`)} />
      <Button kind="secondary" label={t("backHome")} onPress={() => router.replace("/(tabs)")} />
    </Screen>
  );
}

/** Minutes and seconds left until `until`, recomputed every second. "0:00" once it has passed. */
export function useCountdown(until: string | null): string {
  const [left, setLeft] = useState(() => remaining(until));
  useEffect(() => {
    if (!until) return;
    const id = setInterval(() => setLeft(remaining(until)), 1000);
    return () => clearInterval(id);
  }, [until]);
  return left;
}

function remaining(until: string | null): string {
  if (!until) return "0:00";
  const ms = new Date(until).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

function DriverSeat({ label }: { label: string }) {
  return (
    <View style={{ width: 48, height: 52, borderRadius: radius.md, backgroundColor: color.deep, alignItems: "center", justifyContent: "center" }} accessibilityLabel={label}>
      <Icon name="disc" size={22} tint={color.white} />
    </View>
  );
}

function SeatButton({
  seat,
  chosen,
  enabled,
  takenLabel,
  onPress,
}: {
  seat: SeatRow;
  chosen: boolean;
  enabled: boolean;
  takenLabel: string;
  onPress: (label: string) => void;
}) {
  // A women's seat keeps its own colour whether it is free or taken, so the block reads as a block.
  const tint = seat.for_women ? color.women : color.primary;
  const bg = chosen ? tint : seat.taken ? color.line : seat.for_women ? color.womenSoft : color.surface;
  const ink = chosen ? color.white : seat.taken ? color.muted : tint;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: chosen, disabled: !enabled }}
      accessibilityLabel={seat.taken ? `${seat.label}, ${takenLabel}` : seat.label}
      disabled={!enabled}
      onPress={() => onPress(seat.label)}
      style={{ width: 48, height: 52, borderRadius: radius.md, backgroundColor: bg, borderWidth: 2, borderColor: chosen || seat.taken ? bg : tint, alignItems: "center", justifyContent: "center", opacity: enabled || chosen ? 1 : 0.55 }}
    >
      <Icon name={seat.for_women ? "female" : "person"} size={16} tint={ink} />
      <Text style={{ fontFamily: INTER.bold, fontSize: 10, fontWeight: "700", color: ink }}>{seat.label}</Text>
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
