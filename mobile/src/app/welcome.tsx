import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Icon, Wordmark, type IconName } from "@/components/ui";
import { useApp } from "@/lib/state";
import type { Lang, TxKey } from "@/lib/strings";
import { color, font, space, themedStyles } from "@/theme";
import { INTER } from "@/lib/typeface";

const SLIDES: [TxKey, TxKey, IconName][] = [
  ["onb1Title", "onb1", "car-sport"],
  ["onb2Title", "onb2", "pricetags"],
  ["onb4Title", "onb4", "people"],
  ["onb5Title", "onb5", "call"],
  ["onb3Title", "onb3", "shield-checkmark"],
];

/** Onboarding: what TBOR does, in five short steps; Skip goes straight to sign-in. */
export default function Welcome() {
  const { t, lang, setLang } = useApp();
  const [i, setI] = useState(0);
  const [title, text, icon] = SLIDES[i];
  const last = i === SLIDES.length - 1;
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.top}>
        <Wordmark size={30} />
        <View style={{ flex: 1 }} />
        {(["uz", "ru", "en"] as Lang[]).map((l) => (
          <Pressable key={l} accessibilityRole="button" accessibilityState={{ selected: lang === l }} onPress={() => setLang(l)} style={[styles.lang, lang === l && styles.langOn]}>
            <Text style={[styles.langText, lang === l && { color: color.white }]}>{l.toUpperCase()}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.art}>
        <View style={styles.ring}>
          <View style={[styles.pin, { top: 18, left: 30 }]}>
            <Icon name="location" size={30} />
          </View>
          <View style={[styles.pin, { top: 10, right: 34 }]}>
            <Icon name="location" size={30} tint={color.error} />
          </View>
          <Icon name={icon} size={96} />
        </View>
      </View>
      <View style={{ paddingHorizontal: space.xl, gap: space.md, alignItems: "center" }}>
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
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: color.surface },
  top: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.lg },
  lang: { minWidth: 40, minHeight: 32, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: color.line },
  langOn: { backgroundColor: color.primary, borderColor: color.primary },
  langText: { fontFamily: INTER.bold, fontWeight: "800", color: color.navy, fontSize: 12 },
  art: { alignItems: "center", justifyContent: "center", paddingVertical: space.xl },
  ring: { width: 240, height: 240, borderRadius: 120, backgroundColor: color.ice, alignItems: "center", justifyContent: "center" },
  pin: { position: "absolute" },
  dots: { flexDirection: "row", gap: space.sm, marginTop: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.line },
  dotOn: { width: 24, backgroundColor: color.primary },
}));
