import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Wordmark } from "@/components/ui";
import { useApp } from "@/lib/state";
import type { Lang, TxKey } from "@/lib/strings";
import { color, font, space, themedStyles } from "@/theme";
import { INTER } from "@/lib/typeface";

const SLIDES: [TxKey, TxKey, number][] = [
  ["onb1Title", "onb1", require("../../assets/sangardak/guide.webp")],
  ["onb2Title", "onb2", require("../../assets/sangardak/booking.webp")],
  ["onb4Title", "onb4", require("../../assets/sangardak/travel.webp")],
  ["onb5Title", "onb5", require("../../assets/sangardak/support.webp")],
  ["onb3Title", "onb3", require("../../assets/sangardak/confirm.webp")],
];

/** Onboarding: what TBOR does, in five short steps; Skip goes straight to sign-in. */
export default function Welcome() {
  const { t, lang, setLang } = useApp();
  const [i, setI] = useState(0);
  const [title, text, art] = SLIDES[i];
  const last = i === SLIDES.length - 1;
  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
      <LinearGradient colors={[color.headerFrom, color.headerTo, color.btnFrom, color.electric]}
        start={{x:0,y:0}} end={{x:1,y:1}} style={{ flexGrow: 1 }}>
      <View style={styles.top}>
        <Wordmark size={30} tint="white" />
        <View style={{ flex: 1 }} />
        {(["uz", "ru", "en"] as Lang[]).map((l) => (
          <Pressable key={l} accessibilityRole="button" accessibilityState={{ selected: lang === l }} onPress={() => setLang(l)} style={[styles.lang, lang === l && styles.langOn]}>
            <Text style={[styles.langText, lang === l && { color: color.white }]}>{l.toUpperCase()}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.art}>
        <Image alt="" source={art} resizeMode="contain" style={{ width: "88%", height: "100%" }} />
      </View>
      </LinearGradient>
      <View style={{ marginTop: -30, paddingTop: 28, borderTopLeftRadius: 34, borderTopRightRadius: 34, backgroundColor: color.surface, paddingHorizontal: space.xl, gap: space.md, alignItems: "center" }}>
        <Text style={[font.title, { textAlign: "center" }]} accessibilityRole="header">
          {t(title)}
        </Text>
        <Text style={[font.body, { textAlign: "center", color: color.muted }]}>{t(text)}</Text>
        <View style={styles.dots}>
          {SLIDES.map((_, n) => (
            <View key={n} style={[styles.dot, n === i && styles.dotOn]} />
          ))}
        </View>
      </View>
      <View style={{ padding: space.xl, gap: space.sm, marginTop: "auto" }}>
        <Button label={last ? t("getStarted") : t("next")} icon="arrow-forward" onPress={() => (last ? router.push("/login") : setI(i + 1))} />
        <Pressable accessibilityRole="button" onPress={() => router.push("/login")} style={{ minHeight: 48, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "700", fontSize: 16 }}>{t("skip")}</Text>
        </Pressable>
      </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: color.surface },
  top: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.lg },
  lang: { minWidth: 40, minHeight: 32, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FFFFFF55" },
  langOn: { backgroundColor: "#FFFFFF3A", borderColor: "white" },
  langText: { fontFamily: INTER.bold, fontWeight: "800", color: "white", fontSize: 12 },
  art: { height: 278, flexGrow: 1, alignItems: "center", justifyContent: "flex-end", paddingBottom: 30 },
  dots: { flexDirection: "row", gap: space.sm, marginTop: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.line },
  dotOn: { width: 24, backgroundColor: color.primary },
}));
