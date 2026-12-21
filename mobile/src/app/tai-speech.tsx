import { router, Stack } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon, PageHeader, goBack } from "@/components/ui";
import { TaiOrb, type OrbState } from "@/components/TaiOrb";
import { useApp } from "@/lib/state";
import { canListen, canSpeak, hush, listen, speak, type Listener } from "@/lib/speech";
import { taxi, type TaiReply } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/**
 * T-AI's speech mode: the orb, what it heard, and what it answered.
 *
 * It asks the same rule-based assistant the written screen does, so it invents nothing: where it
 * offers a search, that search is what drivers have actually published. The screen is only ever
 * reached where the device can really hear (lib/speech.ts), so the microphone is never a button
 * that does nothing.
 *
 * The colours here are fixed rather than themed: the orb is lit dots, and they need the dark
 * behind them in all three themes.
 */
const INK = "#201E20";
const DIM = "rgba(255,255,255,0.62)";

export default function TaiSpeech() {
  const { t, lang } = useApp();
  const [state, setState] = useState<OrbState>("idle");
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState<TaiReply | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const session = useRef<Listener | null>(null);
  // The last words heard, kept out of state so the end-of-turn callback is not stale.
  const words = useRef("");

  const ask = useCallback(
    async (question: string) => {
      setState("thinking");
      try {
        const answer = await taxi.ask(question, lang);
        setReply(answer);
        speak(answer.answer, lang);
      } catch {
        setProblem(t("error"));
      } finally {
        setState("idle");
      }
    },
    [lang, t],
  );

  const start = useCallback(() => {
    hush();
    setProblem(null);
    setReply(null);
    setHeard("");
    words.current = "";
    setState("listening");
    session.current = listen(
      lang,
      (text, final) => {
        words.current = text;
        setHeard(text);
        if (final) session.current?.stop();
      },
      (error) => {
        session.current = null;
        const said = words.current.trim();
        if (said) return void ask(said);
        setState("idle");
        setProblem(error === "not-allowed" || error === "service-not-allowed" ? t("taiNoMic") : t("taiHeardNothing"));
      },
    );
  }, [ask, lang, t]);

  useEffect(() => () => {
    session.current?.stop();
    hush();
  }, []);

  const label = state === "listening" ? t("taiListening") : state === "thinking" ? t("taiThinking") : t("taiTapToTalk");

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: INK }} edges={["top", "bottom"]}>
      <Stack.Screen options={{ headerShown: false }} />
      <PageHeader title={t("taiSpeak")} onBack={goBack} />
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.lg, gap: space.lg }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ busy: state !== "idle" }}
          onPress={state === "idle" ? start : () => session.current?.stop()}
          disabled={state === "thinking"}
        >
          <TaiOrb size={280} state={state} />
        </Pressable>

        <Text style={[font.body, { color: DIM, textAlign: "center" }]}>{label}</Text>

        {heard.length > 0 && (
          <Text style={{ fontFamily: INTER.bold, color: "#FFFFFF", fontSize: 22, fontWeight: "700", textAlign: "center" }}>{heard}</Text>
        )}

        {problem && <Text style={[font.body, { color: "#FCA5A5", textAlign: "center" }]}>{problem}</Text>}

        {reply && (
          <ScrollView style={{ maxHeight: 210, alignSelf: "stretch" }} contentContainerStyle={{ gap: space.md }}>
            <Text style={[font.body, { color: "#FFFFFF", textAlign: "center" }]}>{reply.answer}</Text>
            {reply.places.map((p, i) => (
              <Text key={i} style={[font.small, { color: DIM, textAlign: "center" }]}>
                {p.name}
                {p.area ? ` — ${p.area}` : ""}
              </Text>
            ))}
            {reply.search && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  hush();
                  const s = reply.search!;
                  router.push({ pathname: "/results", params: { origin: s.origin_id, destination: s.destination_id, date: s.date, seats: String(s.seats) } });
                }}
                style={{ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: color.primary, borderRadius: radius.pill, paddingHorizontal: space.xl, paddingVertical: space.md }}
              >
                <Icon name="search" size={16} tint="#FFFFFF" />
                <Text style={{ fontFamily: INTER.bold, color: "#FFFFFF", fontWeight: "700" }}>{t("taiSearch")}</Text>
              </Pressable>
            )}
          </ScrollView>
        )}

        <Pressable accessibilityRole="button" onPress={() => { hush(); router.replace("/tai"); }} style={{ paddingVertical: space.md, paddingHorizontal: space.lg }}>
          <Text style={{ fontFamily: INTER.bold, color: DIM, fontWeight: "700" }}>{t("taiType")}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** Exported so the written screen can hide its microphone where there is nothing to hear. */
export const speechReady = canListen;
export const voiceReady = canSpeak;
