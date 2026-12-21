import * as Linking from "expo-linking";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Image, Pressable, Share, Text, View } from "react-native";
import { Avatar } from "@/components/people";
import { Button, Card, ErrorText, Field, H2, Icon, Loading, Money, Screen, Segmented, Small, Stars, Status, Tag, Title, goBack } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { api } from "@/lib/api";
import { useApp } from "@/lib/state";
import { TX, type TxKey } from "@/lib/strings";
import { tashkentDay, tashkentTime, taxi, type Booking } from "@/lib/taxi";
import { color, font, space } from "@/theme";
import { INTER } from "@/lib/typeface";

const KINDS = ["behaviour", "safety", "no_show", "price", "vehicle", "payment", "other"] as const;

/** One booking: status, the other side's contact once confirmed, price, and what can be done next. */
export default function BookingScreen() {
  const { t, lang, config } = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(async () => {
    const booking = await api<Booking>(`/api/v1/taxi/bookings/${id}`);
    return { ...booking, departed: Date.parse(booking.trip.departs_at) < Date.now() };
  }, [id]);
  const { data: b, error, reload } = useLoad(load);
  const action = useAction();
  const [panel, setPanel] = useState<"none" | "rate" | "complain">("none");
  const [stars, setStars] = useState(5);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]>("other");
  const [thanks, setThanks] = useState(false);

  if (!b) {
    return (
      <Screen>
        <ErrorText error={error} />
        {!error && <Loading />}
      </Screen>
    );
  }
  const driverView = b.role === "driver";
  const act = async (fn: () => Promise<unknown>) => {
    await action.run(fn);
    reload();
  };

  return (
    <Screen title={`${t("bookingRef")} #${b.id.slice(0, 8).toUpperCase()}`} onBack={goBack}>
      <Stack.Screen options={{ headerShown: false }} />
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.sm }}>
          <Title>{tashkentTime(b.trip.departs_at)}</Title>
          <Status status={b.status} />
        </View>
        <Small>{tashkentDay(b.trip.departs_at, lang)}</Small>
        <Text style={font.h2}>
          {b.trip.origin_name} → {b.trip.destination_name}
        </Text>
        {(b.trip.pickup_point || b.trip.pickup_note) && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: color.ice, borderRadius: 18, paddingHorizontal: 12, paddingTop: 8 }}>
            <Text style={[font.body, { flex: 1, paddingBottom: 8 }]}>{t("pickup")}: {[b.trip.pickup_point?.name, b.trip.pickup_note].filter(Boolean).join(" — ")}
          </Text>
            <Image alt="" source={require("../../../assets/sangardak/pickup.webp")} resizeMode="contain" style={{ width: 74, height: 78 }} />
          </View>
        )}
        {b.status_reason && <Small>{b.status_reason}</Small>}
        {b.respond_by && b.status === "pending" && <Small>{t("respondBy", { time: tashkentTime(b.respond_by) })}</Small>}
      </Card>
      {/* The code is what the driver reads at the pickup point, so it belongs where the
          passenger will be looking for it, not buried under the fare. Once they are on board
          it stops being an instruction and becomes a record of when they got in. */}
      {b.boarding_code && ["confirmed", "completed"].includes(b.status) && (
        <Card style={{ alignItems: "center", gap: space.sm }}>
          <Small>{t("boardingCode")}</Small>
          <Text style={[font.title, { letterSpacing: 6, fontSize: 34 }]}>{b.boarding_code}</Text>
          {b.boarded_at ? (
            <Tag label={t("checkedInAt", { time: tashkentTime(b.boarded_at) })} tone="good" />
          ) : (
            <Small style={{ textAlign: "center" }}>{t("showAtPickup")}</Small>
          )}
        </Card>
      )}
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Avatar name={b.other.name} size={48} />
          <View style={{ flex: 1 }}>
            <H2>{b.other.name ?? "—"}</H2>
          </View>
          {b.other.phone && (
            <Pressable accessibilityRole="button" accessibilityLabel={b.other.phone} onPress={() => Linking.openURL(`tel:${b.other.phone}`)} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" }}>
              <Icon name="call" />
            </Pressable>
          )}
        </View>
        <Stars rating={b.other.rating} count={b.other.ratings_count} />
        {!driverView && (
          <Text style={font.body}>
            {b.trip.driver.vehicle.make_model}, {b.trip.driver.vehicle.color}
            {b.trip.driver.vehicle.plate ? ` · ${b.trip.driver.vehicle.plate}` : ""}
          </Text>
        )}
        {b.other.phone ? (
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`tel:${b.other.phone}`)}>
            <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700", fontSize: 18 }}>📞 {b.other.phone}</Text>
          </Pressable>
        ) : (
          <Small>{t("privacy")}</Small>
        )}
      </Card>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={font.body}>
            {t("total")} · {b.seat_labels.length ? b.seat_labels.join(", ") : `${b.seats} ${t("seats").toLowerCase()}`}
          </Text>
          <Money amount={b.total} />
        </View>
        {b.commission > 0 && (
          <Small>
            {t("fee")}: {b.commission}
          </Small>
        )}
        <Small>{b.payment_method === "cash" ? t("payCash") : `${t("payMethod")}: ${b.payment_method}`}</Small>
        <Small>{t(`pay.${b.payment_status}` as TxKey)}</Small>
        <Small>{t("cancelRules")}</Small>
      </Card>
      {!driverView && ["confirmed", "pending"].includes(b.status) && (
        <Button
          kind="secondary"
          icon="share-social"
          label={t("share")}
          onPress={() =>
            Share.share({
              message: t("shareText", {
                route: `${b.trip.origin_name} → ${b.trip.destination_name}`,
                when: `${tashkentDay(b.trip.departs_at, lang)} ${tashkentTime(b.trip.departs_at)}`,
                driver: b.other.name ?? "—",
                car: [b.trip.driver.vehicle.make_model, b.trip.driver.vehicle.color, b.trip.driver.vehicle.plate].filter(Boolean).join(", "),
                ref: b.id.slice(0, 8).toUpperCase(),
              }),
            })
          }
        />
      )}
      {config && Object.keys(config.emergency_numbers).length > 0 && (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Icon name="shield-checkmark" />
            <H2>{t("safety")}</H2>
          </View>
          <Small>{t("emergency")}</Small>
          <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
            {Object.entries(config.emergency_numbers).map(([k, n]) => (
              <Pressable key={k} accessibilityRole="button" onPress={() => Linking.openURL(`tel:${n}`)} style={{ paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: 999, backgroundColor: "#FDECEC" }}>
                <Text style={{ fontFamily: INTER.bold, color: color.error, fontWeight: "700" }}>
                  {`em.${k}` in TX ? t(`em.${k}` as TxKey) : k} · {n}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      )}

      <ErrorText error={action.error} />
      {driverView && b.status === "pending" && (
        <View style={{ gap: space.sm }}>
          <Button label={t("confirm")} busy={action.busy} onPress={() => act(() => taxi.bookingAction(b.id, "confirm"))} />
          <Button kind="danger" label={t("reject")} busy={action.busy} onPress={() => act(() => taxi.bookingAction(b.id, "reject"))} />
        </View>
      )}
      {!driverView && b.status === "awaiting_payment" && (
        <Button
          label={`${t("pay")} · ${b.respond_by ? t("payBy", { time: tashkentTime(b.respond_by) }) : ""}`}
          busy={action.busy}
          onPress={async () => {
            const started = await action.run(() => taxi.pay(b.id));
            if (!started) return;
            // A gateway's own page is a real URL and opens outside the app; the sandbox hands back
            // a path of ours, which belongs in the app's own navigator (and Linking cannot open it).
            if (started.checkout_url.startsWith("/")) {
              router.push({ pathname: started.checkout_url as never, params: { amount: String(started.amount) } });
            } else {
              Linking.openURL(started.checkout_url);
            }
          }}
        />
      )}
      {driverView && b.status === "confirmed" && b.departed && (
        <Button kind="secondary" label={t("noShow")} busy={action.busy} onPress={() => act(() => taxi.bookingAction(b.id, "no-show"))} />
      )}
      {driverView && b.payment_method === "cash" && b.payment_status !== "paid" && ["confirmed", "completed"].includes(b.status) && (
        <Button kind="secondary" icon="cash-outline" label={t("cashPaid")} busy={action.busy} onPress={() => act(() => taxi.cashPaid(b.id))} />
      )}
      {b.can_cancel && <Button kind="danger" label={t("cancel")} busy={action.busy} onPress={() => act(() => taxi.bookingAction(b.id, "cancel"))} />}

      {b.can_rate && !thanks && panel !== "rate" && <Button kind="secondary" label={t("rate")} onPress={() => setPanel("rate")} />}
      {panel === "rate" && (
        <Card>
          <View style={{ flexDirection: "row", justifyContent: "center" }} accessibilityRole="radiogroup">
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: stars === n }} accessibilityLabel={`${n}`} onPress={() => setStars(n)} style={{ padding: space.sm }}>
                <Text style={{ fontFamily: INTER.regular, fontSize: 34, color: n <= stars ? color.warning : color.line }}>★</Text>
              </Pressable>
            ))}
          </View>
          <Field label={t("note")} value={text} onChangeText={setText} maxLength={500} />
          <Button
            label={t("send")}
            busy={action.busy}
            onPress={async () => {
              const ok = await action.run(() => taxi.rate(b.id, stars, text));
              if (ok !== undefined) {
                setPanel("none");
                setThanks(true);
                setText("");
              }
            }}
          />
        </Card>
      )}
      {!thanks && panel !== "complain" && <Button kind="secondary" label={t("complain")} onPress={() => setPanel("complain")} />}
      {panel === "complain" && (
        <Card>
          <Segmented value={kind} onChange={setKind} options={KINDS.slice(0, 3).map((k) => ({ value: k, label: t(`kind.${k}` as TxKey) }))} />
          <Segmented value={kind} onChange={setKind} options={KINDS.slice(3).map((k) => ({ value: k, label: t(`kind.${k}` as TxKey) }))} />
          <Field label={t("complaintText")} value={text} onChangeText={setText} multiline maxLength={2000} style={{ minHeight: 96, textAlignVertical: "top" }} />
          <Button
            label={t("send")}
            busy={action.busy}
            disabled={text.trim().length < 10}
            onPress={async () => {
              const ok = await action.run(() => taxi.complain(b.id, kind, text.trim()));
              if (ok !== undefined) {
                setPanel("none");
                setThanks(true);
                setText("");
              }
            }}
          />
        </Card>
      )}
      {thanks && <Text style={{ fontFamily: INTER.bold, color: color.success, fontWeight: "700", textAlign: "center" }}>{t("thanks")}</Text>}
    </Screen>
  );
}
