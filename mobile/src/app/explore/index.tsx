import { LinearGradient } from "expo-linear-gradient";
import { router, Stack } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";
import { ErrorText, Loading, Screen, Small, Title, TopBar, goBack } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { REGION_ART, taxi } from "@/lib/taxi";
import { uzOut } from "@/lib/uz";
import { color, radius, shadow, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Explore Uzbekistan: the 14 regions of the guide. */
export default function Explore() {
  const { t, lang } = useApp();
  const { data, error } = useLoad(taxi.regions, 0);
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title={t("exploreTitle")} onBack={goBack} />
      <Title>{t("exploreTitle")}</Title>
      <Small>{t("exploreSub")}</Small>
      <ErrorText error={error} />
      {!data && !error && <Loading />}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
        {data?.map((r) => {
          const name = r.names[lang] ?? r.name;
          return (
            <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push(`/explore/${r.id}`)} style={[{ width: "47%", height: 150, borderRadius: radius.lg, overflow: "hidden" }, shadow]}>
              {REGION_ART[r.id] && <Image source={REGION_ART[r.id]} style={{ width: "100%", height: "100%" }} resizeMode="cover" accessibilityIgnoresInvertColors />}
              <LinearGradient colors={["rgba(16,42,86,0)", "rgba(16,42,86,0.8)"]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 80 }} />
              <Text style={{ fontFamily: INTER.bold, position: "absolute", left: space.md, right: space.md, bottom: space.md, color: color.white, fontWeight: "800", fontSize: 15 }}>
                {lang === "uz" ? uzOut(name) : name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Small>{t("artCredit")}</Small>
    </Screen>
  );
}
