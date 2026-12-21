import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoardChip, BoardHeader, BoardNote, BoardRow, Sheet } from "@/components/boards";
import { Button, Card, ErrorText, Icon, Loading, Money, Small, goBack } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { Circle, Heart, PropertyImage, scenes, useSavedHotels } from "@/components/stays";
import { stayDate } from "@/lib/staySearch";
import { nightsBetween, stays, type Room } from "@/lib/stays";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { taxi, tashkentDate, type PaymentCard } from "@/lib/taxi";
import { INTER } from "@/lib/typeface";
import { color, font, space, stay } from "@/theme";

export default function Stay() {
  const { id, from = tashkentDate(1), to = tashkentDate(3), guests } = useLocalSearchParams<{ id: string; from?: string; to?: string; guests?: string }>();
  const { t, lang, me } = useApp();
  const party = Number(guests ?? 2) || 2;
  const nights = nightsBetween(from, to);
  const { data: house, error } = useLoad(() => stays.property(id, from, to, party), 0);
  const [selected, select] = useState<string>();
  const [review, setReview] = useState(false);
  const saved = useSavedHotels();
  const inset = useSafeAreaInsets();
  const picked = house?.rooms.find(r => r.id === selected && r.free && r.capacity >= party);
  const back = () => review ? setReview(false) : goBack();
  const changeDates = () => router.dismissTo("/stays");

  return (
    <LinearGradient colors={[stay.bodyFrom, stay.bodyMid, stay.bodyTo]} style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: false }} />
      {(!house || (review && picked)) && <BoardHeader title={t(review ? "stayReview" : "stays")} onBack={back} />}
      <ScrollView showsVerticalScrollIndicator={false} key={review ? "review" : "rooms"} contentContainerStyle={{ paddingBottom: 132 }}>
        <ErrorText error={error} />
        {!house ? !error && <Loading /> : review && picked ? (
          <View style={{ paddingHorizontal: 16 }}>
            <AskForm house={house.name} room={picked} from={from} to={to} nights={nights} guests={party}
              freeCancelDays={house.free_cancel_days} onBack={back} />
          </View>
        ) : (
          <>
            <PropertyImage house={house} wide height={268} />
            <View style={{ position: "absolute", top: inset.top + 14, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
              <Circle name="arrow-back" label={t("back")} onPress={goBack} />
              <Heart id={house.id} saved={saved} />
            </View>
            <LinearGradient colors={[stay.bodyFrom, stay.bodyMid, stay.bodyTo]}
              style={{ marginTop: -33, borderTopLeftRadius: 34, borderTopRightRadius: 34, padding: 18, gap: 13 }}>
              <Text style={font.title}>{house.name}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Icon name="location-outline" size={17} />
                <Small>{house.area ?? ""}</Small>
              </View>
              {house.about && <Text style={font.body}>{house.about}</Text>}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {house.amenities.map(a => <BoardChip key={a} label={t(`amenity.${a}` as TxKey)} />)}
              </View>
              {house.note && <BoardNote text={t("stayDemo")} tone="warn" />}
              <Card style={{ paddingVertical: 0 }}>
                <BoardRow icon="calendar-outline" label={stayDate(from, lang) + " – " + stayDate(to, lang) + " · " + party + " " + t("stayGuests")}
                  detail={t("stayChange")} onPress={changeDates} last />
              </Card>
              <Text style={font.h2} accessibilityRole="header">{t("stayPickRoom")}</Text>
              {!house.rooms.length && <BoardNote text={t("stayNoRooms")} />}
              {house.rooms.map((room, i) => {
                const gone = !room.free || room.capacity < party;
                const active = picked?.id === room.id;
                return (
                  <Pressable key={room.id} accessibilityRole="radio" accessibilityState={{ checked: active, disabled: gone }}
                    disabled={gone} onPress={() => select(room.id)} style={{ opacity: gone ? 0.6 : 1,
                      backgroundColor: stay.card, borderRadius: 22, boxShadow: stay.cardShadow, padding: 10,
                      borderColor: active ? stay.picked : stay.cardEdge, borderWidth: 2, gap: 10, alignItems: "center", flexDirection: "row" }}>
                    {house.note && house.area === "Sangardak" &&
                      <Image alt="" source={i % 2 ? scenes.deluxe : scenes.suite} style={{ width: "27%", height: 92, borderRadius: 14 }} />}
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={font.h3}>{room.name}</Text>
                      <Small>{t("stayGuests")}: {room.capacity} · {gone ? t("stayNoRooms") : t("stayFreeLeft").replace("{n}", String(room.free))}</Small>
                      <Money amount={room.price} style={{ fontFamily: INTER.bold, color: stay.link, fontSize: 17 }} />
                      <Small>{t("stayPerNight")}</Small>
                    </View>
                    <Icon name={active ? "checkmark-circle" : "ellipse-outline"} size={23} tint={active ? stay.tick : stay.sub} />
                  </Pressable>
                );
              })}
              {picked && <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Small>{t("stayNights").replace("{n}", String(nights))}</Small>
                <Money amount={picked.price * nights} style={{ fontSize: 21 }} />
              </View>}
              <Button label={t(!picked ? "staySelect" : me ? "stayReview" : "signIn")} disabled={!picked}
                onPress={() => me ? setReview(true) : router.push("/login?returnTo=stay")} />
              <Card style={{ paddingVertical: 0 }}>
                {house.check_in_from && <BoardRow icon="enter-outline" label={t("stayCheckIn").replace("{t}", house.check_in_from)} />}
                {house.check_out_by && <BoardRow icon="exit-outline" label={t("stayCheckOut").replace("{t}", house.check_out_by)} />}
                <BoardRow icon="call-outline" label={t("stayCall")} detail={house.phone} last />
              </Card>
            </LinearGradient>
          </>
        )}
      </ScrollView>
    </LinearGradient>
  );
}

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
        <ErrorText error={cards.error} />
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
      <View style={{ gap: space.sm }}>
        <Button kind="secondary" label={t("telegramCancel")} onPress={onBack} />
        <Button label={t("staySend")} icon="paper-plane-outline" busy={action.busy} onPress={send} />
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
