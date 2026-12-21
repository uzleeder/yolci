import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { PageBackground } from "@/components/Glass";
import { BoardHeader, BoardNote, Sheet } from "@/components/boards";
import { Button, Card, ErrorText, Field, Icon, Loading, Small, goBack } from "@/components/ui";
import { useAction, useLoad } from "@/hooks/useLoad";
import { BRANDS, expired, expiry, read, spaced } from "@/lib/cards";
import { useApp } from "@/lib/state";
import { taxi, type PaymentCard } from "@/lib/taxi";
import { INTER } from "@/lib/typeface";
import { color, radius, space } from "@/theme";

export default function Cards() {
  const { t } = useApp();
  const { data, error, reload } = useLoad(taxi.cards, 0);
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const [adding, setAdding] = useState(mode === "add");
  const closeForm = () => mode === "add" ? goBack() : setAdding(false);

  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageBackground />
      <BoardHeader title={t(adding ? "addCard" : "myCards")} onBack={adding ? closeForm : goBack} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, paddingTop: 0, paddingBottom: 140, gap: space.lg }}>
        {adding ? (
          <AddCard onDone={() => {
            if (mode !== "add") reload();
            closeForm();
          }} onCancel={closeForm} />
        ) : error ? (
          <Sheet>
            <ErrorText error={error} />
            <Button label={t("retry")} onPress={reload} />
          </Sheet>
        ) : !data ? (
          <Loading />
        ) : (
          <>
            {(data ?? []).map((card) => (
              <SavedCard key={card.id} card={card} onChange={reload} />
            ))}
            <AddButton empty={(data ?? []).length === 0} onPress={() => setAdding(true)} />
            <BoardNote text={t("cardNoCharge")} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** The way in, drawn as the design draws it: one circle, one word under it. */
function AddButton({ empty, onPress }: { empty: boolean; onPress: () => void }) {
  const { t } = useApp();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t("addCard")} onPress={onPress} style={({ pressed }) => [{ alignItems: "center", gap: space.md, paddingVertical: empty ? space.xxl : space.lg }, pressed && { opacity: 0.85 }]}>
      <View
        style={{
          width: 86, height: 86, borderRadius: 43, backgroundColor: color.surface,
          alignItems: "center", justifyContent: "center",
          boxShadow: "0 10px 24px rgba(143,64,13,0.20)",
        }}
      >
        <Icon name="add" size={36} tint={color.primary} />
      </View>
      <Text style={{ fontFamily: INTER.bold, fontSize: 18, fontWeight: "700", letterSpacing: -0.5, color: color.text }}>{t("addCard")}</Text>
      {empty ? <Small>{t("noCardsYet")}</Small> : null}
    </Pressable>
  );
}

function SavedCard({ card, onChange }: { card: PaymentCard; onChange: () => void }) {
  const { t } = useApp();
  const action = useAction();
  const mm = String(card.expires_month).padStart(2, "0");
  const yy = String(card.expires_year).slice(-2);
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ minWidth: 56, paddingHorizontal: 5, height: 32, borderRadius: 8, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: INTER.bold, fontSize: 9.5, fontWeight: "800", letterSpacing: 0.3, color: color.primary }}>{BRANDS[card.brand]}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: INTER.bold, fontSize: 17, fontWeight: "700", letterSpacing: 0.5, color: color.text }}>
            •••• {card.last4}
          </Text>
          <Small>
            {mm}/{yy}
            {card.holder ? ` · ${card.holder}` : ""}
          </Small>
        </View>
        {card.is_default ? (
          <View style={{ backgroundColor: color.successSoft, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 }}>
            <Text style={{ fontFamily: INTER.bold, fontSize: 13, fontWeight: "700", color: color.success }}>{t("cardDefault")}</Text>
          </View>
        ) : null}
      </View>
      <ErrorText error={action.error} />
      <View style={{ gap: space.sm }}>
        {!card.is_default && (
          <Button
            kind="secondary"
            label={t("cardMakeDefault")}
            busy={action.busy}
            style={{ flex: 1 }}
            onPress={async () => {
              await action.run(() => taxi.defaultCard(card.id));
              onChange();
            }}
          />
        )}
        <Button
          kind="danger"
          label={t("cardRemove")}
          busy={action.busy}
          style={{ flex: 1 }}
          onPress={async () => {
            await action.run(() => taxi.removeCard(card.id));
            onChange();
          }}
        />
      </View>
    </Card>
  );
}

function AddCard({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { t } = useApp();
  const [number, setNumber] = useState("");
  const [when, setWhen] = useState("");
  const [holder, setHolder] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const action = useAction();
  const reading = read(number);
  const brand = reading.ok ? reading.brand : undefined;

  const save = async () => {
    setProblem(null);
    const card = read(number);
    if (!card.ok) return setProblem(card.reason === "short" ? t("cardShort") : t("cardChecksum"));
    const date = expiry(when);
    if (!date) return setProblem(t("cardBadDate"));
    if (expired(date.month, date.year, new Date())) return setProblem(t("cardExpiredMsg"));
    if (/\p{N}/u.test(holder)) return setProblem(t("cardNameOnly"));
    const saved = await action.run(() =>
      taxi.addCard({
        brand: card.brand,
        last4: card.last4,
        expires_month: date.month,
        expires_year: date.year,
        holder: holder.trim() || null,
        make_default: false,
      }),
    );
    if (saved) onDone();
  };

  return (
    <Sheet>
      <BoardNote text={t("cardNoCharge")} />
      <View style={{ gap: space.md }}>
        <Field
          label={t("cardNumber")}
          value={spaced(number)}
          onChangeText={(v) => setNumber(v.replace(/\D/g, "").slice(0, 19))}
          keyboardType="number-pad"
          autoComplete="off"
          placeholder="8600 0000 0000 0000"
        />
        {brand && brand !== "other" ? <Small>{BRANDS[brand]}</Small> : null}
        <View style={{ flexDirection: "row", gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Field
              label={t("cardExpiry")}
              value={when}
              onChangeText={(v) => {
                const n = v.replace(/\D/g, "").slice(0, 4);
                setWhen(n.length > 2 ? `${n.slice(0, 2)}/${n.slice(2)}` : n);
              }}
              keyboardType="number-pad"
              autoComplete="off"
              placeholder="12/30"
            />
          </View>
          <View style={{ flex: 1.4 }}>
            <Field label={t("cardHolder")} value={holder} maxLength={60} onChangeText={setHolder} autoCapitalize="characters" autoComplete="off" />
          </View>
        </View>
      </View>
      <BoardNote text={t("cardStays")} />
      {problem ? <Text style={{ fontFamily: INTER.regular, color: color.error, fontSize: 14 }}>{problem}</Text> : null}
      <ErrorText error={action.error} />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button kind="secondary" label={t("telegramCancel")} style={{ flex: 1 }} disabled={action.busy} onPress={onCancel} />
        <Button label={t("save")} icon="card-outline" busy={action.busy} style={{ flex: 1.2 }} onPress={save} />
      </View>
    </Sheet>
  );
}
