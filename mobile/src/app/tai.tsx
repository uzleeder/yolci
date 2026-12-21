import { router, Stack } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PageBackground, Sheet } from "@/components/Glass";
import { ErrorText, Icon, BrandMark, PageHeader, goBack } from "@/components/ui";
import { useAction } from "@/hooks/useLoad";
import { canListen } from "@/lib/speech";
import { useApp } from "@/lib/state";
import { taxi, type TaiReply } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

interface Line {
  id: number;
  from: "me" | "tai";
  text: string;
  extra?: string[];
  reply?: TaiReply;
}

/** T-AI: write a trip in your own words and it sets up the taxi search; also answers from the region guide. */
export default function Tai() {
  const { t, lang } = useApp();
  const [lines, setLines] = useState<Line[]>([{ id: 0, from: "tai", text: t("taiHello") }]);
  const [text, setText] = useState("");
  const [chips, setChips] = useState<{ label: string; text: string }[]>([]);
  const action = useAction();
  const list = useRef<FlatList<Line>>(null);

  async function ask(question: string) {
    const q = question.trim();
    if (!q) return;
    setText("");
    setChips([]);
    setLines((l) => [...l, { id: Date.now(), from: "me", text: q }]);
    const reply = await action.run(() => taxi.ask(q, lang));
    if (!reply) return;
    const extra = reply.places.map((p) => `• ${p.name}${p.area ? ` — ${p.area}` : ""}`);
    setLines((l) => [...l, { id: Date.now() + 1, from: "tai", text: reply.answer, extra, reply }]);
    setChips(reply.quick_replies.slice(0, 4));
    setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
  }

  function openSearch(r: TaiReply) {
    const s = r.search;
    if (!s) return;
    router.push({ pathname: "/results", params: { origin: s.origin_id, destination: s.destination_id, date: s.date, seats: String(s.seats) } });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.headerFrom }} edges={["top", "bottom"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageBackground sheet={false} />
      <PageHeader title={t("taiTitle")} onBack={goBack} />
      <Sheet>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={0}>
        <FlatList
          ref={list}
          ListHeaderComponent={lines.length === 1 ? <View style={{ alignItems: "center", paddingVertical: 28 }}><BrandMark size={74} /></View> : undefined}
          data={lines}
          keyExtractor={(l) => String(l.id)}
          contentContainerStyle={{ padding: space.lg, gap: space.md }}
          renderItem={({ item }) => (
            <View style={{ alignSelf: item.from === "me" ? "flex-end" : "flex-start", maxWidth: "88%", backgroundColor: item.from === "me" ? color.primary : color.surface, borderRadius: radius.lg, padding: space.md, gap: space.xs, borderWidth: item.from === "me" ? 0 : 1, borderColor: color.line }}>
              <Text style={[font.body, item.from === "me" && { color: color.white }]}>{item.text}</Text>
              {item.extra?.map((e, i) => (
                <Text key={i} style={[font.small, { color: color.navy }]}>
                  {e}
                </Text>
              ))}
              {item.reply?.search && (
                <Pressable accessibilityRole="button" onPress={() => openSearch(item.reply!)} style={{ marginTop: space.sm, flexDirection: "row", alignItems: "center", gap: space.sm, alignSelf: "flex-start", backgroundColor: color.primary, borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: space.sm }}>
                  <Icon name="search" size={16} tint={color.white} />
                  <Text style={{ fontFamily: INTER.bold, color: color.white, fontWeight: "700" }}>{t("taiSearch")}</Text>
                </Pressable>
              )}
              {item.reply?.region_id && (
                <Pressable accessibilityRole="button" onPress={() => router.push(`/explore/${item.reply!.region_id}`)} style={{ marginTop: space.sm, alignSelf: "flex-start", backgroundColor: color.ice, borderRadius: 999, paddingHorizontal: space.lg, paddingVertical: space.sm }}>
                  <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700" }}>{t("taiExplore")}</Text>
                </Pressable>
              )}
            </View>
          )}
        />
        <ErrorText error={action.error} />
        {chips.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingHorizontal: space.lg }}>
            {chips.map((c) => (
              <Pressable key={c.text} accessibilityRole="button" onPress={() => ask(c.text)} style={{ paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: 999, backgroundColor: color.ice }}>
                <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "600" }}>{c.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <View style={{ flexDirection: "row", gap: space.sm, padding: space.lg, alignItems: "center" }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t("taiPlaceholder")}
            placeholderTextColor={color.muted}
            accessibilityLabel={t("taiPlaceholder")}
            onSubmitEditing={() => ask(text)}
            returnKeyType="send"
            maxLength={500}
            style={{ fontFamily: INTER.regular, flex: 1, minWidth: 0, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, paddingHorizontal: space.lg, fontSize: 16, color: color.text }}
          />
          {/* Only where the device can really hear: a microphone that cannot listen is worse
              than no microphone. lib/speech.ts decides. */}
          {canListen && (
            <Pressable accessibilityRole="button" accessibilityLabel={t("taiSpeak")} onPress={() => router.push("/tai-speech")} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, alignItems: "center", justifyContent: "center" }}>
              <Icon name="mic" size={20} tint={color.primary} />
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => ask(text)} disabled={action.busy} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color.primary, alignItems: "center", justifyContent: "center", opacity: action.busy ? 0.5 : 1 }}>
            <Icon name="send" size={20} tint={color.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      </Sheet>
    </SafeAreaView>
  );
}
