import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { PageBackground } from "@/components/Glass";
import { BoardChip, BoardHeader, BoardNote, BoardRow, Sheet } from "@/components/boards";
import { Button, Card, ErrorText, Loading, Money, Small, goBack } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { Photo } from "@/app/stays";
import { nightsBetween, stays, type Room } from "@/lib/stays";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { taxi, type PaymentCard } from "@/lib/taxi";
import { INTER } from "@/lib/typeface";
import { color, font, radius, space } from "@/theme";

/**
 * One house: what it offers, what a room costs, and asking for one.
 *
 * The design's last screen is "Confirm and pay". This one says "Ask the house", and the
 * difference is the whole point: TBOR has no agreement with these houses and no way to take
 * money, so it cannot confirm a bed or charge for it. The guest asks, the house answers, and the
 * money changes hands at the door. The screen says all three of those things rather than leaving
 * a confident-looking button to imply otherwise.
 */
export default function Stay() {
  const { id, from, to, guests } = useLocalSearchParams<{ id: string; from?: string; to?: string; guests?: string }>();
  const { t } = useApp();
  const party = Number(guests ?? 2) || 2;
  const nights = from && to ? nightsBetween(from, to) : 0;

  const load = useCallback(() => stays.property(String(id), from, to, party), [id, from, to, party]);
  const { data: house, error } = useLoad(load, 0);
  const [picked, setPicked] = useState<Room | null>(null);

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageBackground />
      <BoardHeader title={house?.name ?? t("stays")} onBack={goBack} />
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: 0, paddingBottom: 140, gap: space.lg }}>
        <ErrorText error={error} />
        {!house ? (
          !error && <Loading />
        ) : picked ? (
          <AskForm
            house={house.name}
            room={picked}
            from={String(from)}
            to={String(to)}
            nights={nights}
            guests={party}
            freeCancelDays={house.free_cancel_days}
            onBack={() => setPicked(null)}
          />
        ) : (
          <>
            <Card style={{ padding: 0, overflow: "hidden", gap: 0 }}>
              <Photo id={house.photo_ids[0]} name={house.name} height={190} />
              <View style={{ padding: space.md, gap: 8 }}>
                <Text style={font.h2}>{house.name}</Text>
                <Small>{house.area ?? ""}</Small>
                {house.about ? <Text style={font.body}>{house.about}</Text> : null}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
                  {house.amenities.map((a) => (
                    <BoardChip key={a} label={t(`amenity.${a}` as TxKey)} />
                  ))}
                </View>
              </View>
            </Card>

            {house.note ? <BoardNote text={t("stayDemo")} tone="warn" /> : null}

            <Card style={{ paddingVertical: 0 }}>
              {house.check_in_from ? (
                <BoardRow icon="enter-outline" label={t("stayCheckIn").replace("{t}", house.check_in_from)} />
              ) : null}
              {house.check_out_by ? (
                <BoardRow icon="exit-outline" label={t("stayCheckOut").replace("{t}", house.check_out_by)} />
              ) : null}
              <BoardRow icon="call-outline" label={t("stayCall")} detail={house.phone} last />
            </Card>

            <Text style={font.h2} accessibilityRole="header">
              {t("stayPickRoom")}
            </Text>
            {house.rooms.length === 0 ? (
              <BoardNote text={t("stayNoRooms")} />
            ) : (
              house.rooms.map((room) => (
                <RoomRow
                  key={room.id}
                  room={room}
                  nights={nights}
                  onPick={() => setPicked(room)}
                  tooSmall={room.capacity < party}
                />
              ))
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function RoomRow({ room, nights, onPick, tooSmall }: { room: Room; nights: number; onPick: () => void; tooSmall: boolean }) {
  const { t } = useApp();
  const gone = room.free === 0 || tooSmall;
  return (
    <Pressable accessibilityRole="button" disabled={gone} onPress={onPick} style={gone ? { opacity: 0.55 } : undefined}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontFamily: INTER.bold, fontSize: 16, fontWeight: "700", color: color.text }}>{room.name}</Text>
          <Small>
            {t("stayGuests")}: {room.capacity}
            {room.free !== null ? ` · ${t("stayFreeLeft").replace("{n}", String(room.free))}` : ""}
          </Small>
        </View>
        <View style={{ alignItems: "flex-end", gap: 2 }}>
          <Money amount={room.price} style={{ fontFamily: INTER.bold, fontSize: 17 }} />
          <Small>{t("stayPerNight")}</Small>
          {nights > 0 ? <Small>{t("stayNights").replace("{n}", String(nights))}</Small> : null}
        </View>
      </Card>
    </Pressable>
  );
}

/** The design's third screen, told truthfully: a request, with the money owed to the house. */
function AskForm({
  house,
  room,
  from,
  to,
  nights,
  guests,
  freeCancelDays,
  onBack,
}: {
  house: string;
  room: Room;
  from: string;
  to: string;
  nights: number;
  guests: number;
  freeCancelDays: number | null;
  onBack: () => void;
}) {
  const { t } = useApp();
  const action = useAction();
  const cards = useLoad(taxi.cards, 0);
  const [card, setCard] = useState<PaymentCard | null>(null);
  const total = room.price * Math.max(1, nights);

  const send = async () => {
    const made = await action.run(() =>
      stays.ask({
        room_id: room.id,
        from_date: from,
        to_date: to,
        guests,
        pay_method: card ? "card" : "cash",
        card_id: card?.id ?? null,
        note: null,
      }),
    );
    if (made) router.replace("/stays-mine");
  };

  return (
    <Sheet>
      <Text style={font.h2} accessibilityRole="header">
        {t("stayAsk")}
      </Text>

      <Card style={{ paddingVertical: 0 }}>
        <BoardRow icon="home-outline" label={house} detail={room.name} />
        <BoardRow icon="calendar-outline" label={`${from} → ${to}`} detail={t("stayNights").replace("{n}", String(nights))} />
        <BoardRow icon="people-outline" label={t("stayGuests")} detail={String(guests)} last />
      </Card>

      <Text style={{ fontFamily: INTER.bold, fontSize: 16, fontWeight: "700", color: color.text }}>{t("howPay")}</Text>
      <Card style={{ paddingVertical: 0 }}>
        <BoardRow
          icon="cash-outline"
          label={t("stayPayOnArrival")}
          value={card === null ? <Ticked /> : undefined}
          onPress={() => setCard(null)}
          last={(cards.data ?? []).length === 0}
        />
        {(cards.data ?? []).map((c, i) => (
          <BoardRow
            key={c.id}
            icon="card-outline"
            label={`•••• ${c.last4}`}
            detail={c.brand.toUpperCase()}
            value={card?.id === c.id ? <Ticked /> : undefined}
            onPress={() => setCard(c)}
            last={i === (cards.data ?? []).length - 1}
          />
        ))}
      </Card>

      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingTop: space.xs }}>
        <Small>
          {t("stayNights").replace("{n}", String(nights))} × <Money amount={room.price} style={{ fontSize: 14 }} />
        </Small>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={font.h3}>{t("stayTotal")}</Text>
        <Money amount={total} style={{ fontFamily: INTER.bold, fontSize: 22 }} />
      </View>

      <BoardNote text={t("stayNotBooked")} />
      {freeCancelDays === null ? (
        <Small>{t("stayNoCancelPolicy")}</Small>
      ) : (
        <Small>{t("stayFreeCancelDays").replace("{n}", String(freeCancelDays))}</Small>
      )}

      <ErrorText error={action.error} />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button kind="secondary" label={t("telegramCancel")} style={{ flex: 1 }} onPress={onBack} />
        <Button label={t("staySend")} icon="paper-plane-outline" busy={action.busy} style={{ flex: 1.4 }} onPress={send} />
      </View>
    </Sheet>
  );
}

function Ticked() {
  return (
    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: color.primary, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: INTER.bold, color: color.white, fontSize: 13, fontWeight: "800" }}>✓</Text>
    </View>
  );
}
