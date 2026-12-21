import { LinearGradient } from "expo-linear-gradient";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoardNote, BoardRow } from "@/components/boards";
import { Button, Card, ErrorText, Icon, Loading, Money, Small, goBack, type IconName } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import {
  Circle, Heart, PropertyImage, StayAmenity, StayBody, StayCard, StayCircle, StayGood, StayNote,
  StayOption, StayPairs, StayTop, scenes, useSavedHotels,
} from "@/components/stays";
import { stayDate } from "@/lib/staySearch";
import { nightsBetween, stays, type Room } from "@/lib/stays";
import { useApp } from "@/lib/state";
import type { TxKey } from "@/lib/strings";
import { som, taxi, tashkentDate, type PaymentCard } from "@/lib/taxi";
import { INTER } from "@/lib/typeface";
import { color, font, space, stay } from "@/theme";

/** One icon per amenity, so the three tiles read at a glance rather than as three identical ticks. */
const AMENITY_ICON: Record<string, IconName> = {
  wifi: "wifi",
  breakfast: "cafe-outline",
  parking: "car-outline",
  hot_water: "water-outline",
  heating: "flame-outline",
  kitchen: "restaurant-outline",
  riverside: "boat-outline",
  family_rooms: "people-outline",
  halal_food: "nutrition-outline",
  tent_places: "triangle-outline",
};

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
  const unit = lang === "ru" ? "сум" : lang === "uz" ? "söm" : "soʻm";

  return (
    <LinearGradient colors={[stay.bodyFrom, stay.bodyMid, stay.bodyTo]} style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* .stTop: the plain banner head the booking screens use. The room screen has none --
          its back and save discs float on the photograph instead. */}
      {(!house || (review && picked)) && (
        <StayTop
          title={t(review ? "stayReview" : "stays")}
          left={<StayCircle icon="chevron-back" label={t("back")} onPress={back} />}
        />
      )}
      <ScrollView showsVerticalScrollIndicator={false} key={review ? "review" : "rooms"} contentContainerStyle={{ paddingBottom: 132 }}>
        <ErrorText error={error} />
        {!house ? !error && <Loading /> : review && picked ? (
          <View style={{ paddingHorizontal: 16 }}>
            <AskForm house={house.name} area={house.area} room={picked} from={from} to={to} nights={nights}
              guests={party} freeCancelDays={house.free_cancel_days} onBack={back}
              art={house.note && house.area === "Sangardak" ? scenes.suite : null} />
          </View>
        ) : (
          <>
            <PropertyImage house={house} wide height={268} />
            <View style={{ position: "absolute", top: inset.top + 14, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
              <Circle name="arrow-back" label={t("back")} onPress={goBack} />
              <Heart id={house.id} saved={saved} />
            </View>
            <StayBody style={{ paddingBottom: 18, gap: 13 }}>
              {/* .stName: 29/-1.2, with the area line under it. The design's star sits where the
                  area does; Yölçi has no ratings, so the area has the slot to itself. */}
              <Text style={{ fontFamily: INTER.bold, fontSize: 29, fontWeight: "700", color: stay.ink, letterSpacing: -1.2, lineHeight: 39 }}>
                {house.name}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                <Icon name="location-outline" size={17} tint={stay.link} />
                <Text style={{ fontFamily: INTER.regular, fontSize: 15, color: stay.ink, letterSpacing: -0.45 }}>{house.area ?? ""}</Text>
              </View>
              {house.about && <Text style={font.body}>{house.about}</Text>}

              {/* .stAmenities: three equal tiles, icon over label -- not a wrapping row of pills.
                  The design shows three; a house with more keeps the rest for its own page. */}
              {house.amenities.length > 0 && (
                <View style={{ flexDirection: "row", gap: 8, marginTop: 14, marginBottom: 3 }}>
                  {house.amenities.slice(0, 3).map((a) => (
                    <StayAmenity key={a} icon={AMENITY_ICON[a] ?? "checkmark-circle-outline"} label={t(`amenity.${a}` as TxKey)} />
                  ))}
                </View>
              )}
              {house.note && <BoardNote text={t("stayDemo")} tone="warn" />}

              {/* .stRoomLabel: the heading and the dates on one line, the dates a link back. */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, marginBottom: 9 }}>
                <Text style={{ flex: 1, fontFamily: INTER.bold, fontSize: 19, fontWeight: "700", color: stay.ink, letterSpacing: -0.45 }} accessibilityRole="header">
                  {t("stayPickRoom")}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("stayChange")}
                  onPress={changeDates}
                  style={{ flexDirection: "row", alignItems: "center", gap: 5, minHeight: 33 }}
                >
                  <Text style={{ fontFamily: INTER.bold, fontSize: 13, fontWeight: "700", color: stay.link, letterSpacing: -0.45 }}>
                    {`${stayDate(from, lang)} – ${stayDate(to, lang)} · ${party} ${t("stayGuests")}`}
                  </Text>
                  <Icon name="chevron-forward" size={14} tint={stay.link} />
                </Pressable>
              </View>

              {!house.rooms.length && <BoardNote text={t("stayNoRooms")} />}
              {house.rooms.map((room, i) => {
                const gone = !room.free || room.capacity < party;
                const art = house.note && house.area === "Sangardak" ? (i % 2 ? scenes.deluxe : scenes.suite) : null;
                return (
                  <StayOption
                    key={room.id}
                    title={room.name}
                    caption={`${som(room.price)} ${unit} / ${t("stayPerNight")} · ${
                      gone ? t("stayNoRooms") : t("stayFreeLeft", { n: String(room.free) })
                    }`}
                    picked={picked?.id === room.id}
                    disabled={gone}
                    onPress={() => select(room.id)}
                    photo={art ? <Image alt="" source={art} style={{ width: "100%", height: "100%" }} /> : undefined}
                  />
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
            </StayBody>
          </>
        )}
      </ScrollView>
    </LinearGradient>
  );
}

function AskForm({
  house,
  area,
  room,
  from,
  to,
  nights,
  guests,
  freeCancelDays,
  onBack,
  art,
}: {
  house: string;
  area: string | null;
  room: Room;
  from: string;
  to: string;
  nights: number;
  guests: number;
  freeCancelDays: number | null;
  onBack: () => void;
  art: number | null;
}) {
  const { t, lang } = useApp();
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
    <View style={{ gap: 15 }}>
      {/* .stIdentity: who the request goes to, on one card with its own picture. */}
      <StayCard tone="wash" style={{ flexDirection: "row", alignItems: "center", gap: 15, padding: 9 }}>
        <View style={{ width: 90, height: 90, borderRadius: 14, overflow: "hidden", backgroundColor: color.ice }}>
          {art ? <Image alt="" source={art} style={{ width: "100%", height: "100%" }} /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: INTER.bold, fontSize: 20, fontWeight: "700", color: stay.ink, letterSpacing: -0.8 }} numberOfLines={1}>
            {house}
          </Text>
          <Text style={{ fontFamily: INTER.regular, fontSize: 14, color: stay.sub, letterSpacing: -0.45 }} numberOfLines={1}>
            {area ?? ""}
          </Text>
        </View>
      </StayCard>

      {/* .stPairs: check-in, check-out, room and guests in a two-by-two grid. */}
      <StayPairs
        items={[
          { icon: "enter-outline", label: t("stayArrive"), value: stayDate(from, lang) },
          { icon: "exit-outline", label: t("stayLeave"), value: stayDate(to, lang) },
          { icon: "bed-outline", value: room.name },
          { icon: "people-outline", value: t("stayGuestsN", { n: String(guests) }) },
        ]}
      />

      {/* .stPay: how it gets paid. Cash on arrival is first because it is what most guests do,
          and because nothing is charged through Yölçi either way. */}
      <StayCard tone="wash" style={{ paddingHorizontal: 17, paddingTop: 12, paddingBottom: 8 }}>
        <Text style={{ fontFamily: INTER.bold, fontSize: 16, fontWeight: "700", color: stay.ink, marginBottom: 2 }}>{t("howPay")}</Text>
        <PayLine
          icon="cash-outline"
          label={t("stayPayOnArrival")}
          on={card === null}
          onPress={() => setCard(null)}
        />
        <ErrorText error={cards.error} />
        {(cards.data ?? []).map((c) => (
          <PayLine
            key={c.id}
            icon="card-outline"
            label={`${c.brand.toUpperCase()} •• ${c.last4}`}
            on={card?.id === c.id}
            onPress={() => setCard(c)}
          />
        ))}
      </StayCard>

      {/* .stTotal */}
      <StayCard tone="wash" style={{ paddingHorizontal: 18, paddingVertical: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 }}>
          <Text style={{ fontFamily: INTER.regular, fontSize: 15, color: stay.sub, letterSpacing: -0.45 }}>
            {`${t("stayNights", { n: String(nights) })} × ${som(room.price)}`}
          </Text>
        </View>
        <View style={{ height: 1, backgroundColor: stay.divider }} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 }}>
          <Text style={{ fontFamily: INTER.bold, fontSize: 17, fontWeight: "700", color: stay.ink, letterSpacing: -0.45 }}>{t("stayTotal")}</Text>
          <Money amount={total} style={{ fontFamily: INTER.bold, fontSize: 22 }} />
        </View>
      </StayCard>

      {/* .stGreen carries one piece of good news, and only when the house actually stated it. */}
      {freeCancelDays === null ? (
        <StayNote>{t("stayNoCancelPolicy")}</StayNote>
      ) : (
        <StayGood>{t("stayFreeCancelDays", { n: String(freeCancelDays) })}</StayGood>
      )}

      <ErrorText error={action.error} />
      <Button label={t("staySend")} icon="paper-plane-outline" busy={action.busy} onPress={send} />
      <Button kind="secondary" label={t("telegramCancel")} onPress={onBack} />

      {/* Where the design says "Test mode, no real booking or payment", Yölçi says what actually
          happens: the request reaches the house, the house answers, and nothing is charged. */}
      <StayNote>{t("stayNotBooked")}</StayNote>
    </View>
  );
}

function PayLine({ icon, label, on, onPress }: { icon: IconName; label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}
    >
      <Icon name={icon} size={19} tint={stay.link} />
      <Text style={{ flex: 1, fontFamily: INTER.bold, fontSize: 15, fontWeight: "700", color: stay.ink, letterSpacing: -0.45 }} numberOfLines={1}>
        {label}
      </Text>
      {on ? <Ticked /> : <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: stay.divider }} />}
    </Pressable>
  );
}

function Ticked() {
  return (
    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: color.primary, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: INTER.bold, color: color.white, fontSize: 13, fontWeight: "800" }}>✓</Text>
    </View>
  );
}
