import * as Linking from "expo-linking";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { Card, ErrorText, H2, Loading, Screen, Small, TopBar, goBack } from "@/components/ui";
import { useLoad } from "@/hooks/useLoad";
import { useApp } from "@/lib/state";
import { mediaUrl, REGION_ART, taxi } from "@/lib/taxi";
import { uzOut } from "@/lib/uz";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** A region from the guide: introduction, suggested route, and its places with their sources. */
export default function RegionGuide() {
  const { t, lang } = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(() => taxi.regionGuide(id, lang), [id, lang]);
  const { data, error } = useLoad(load, 0);
  const show = (s: string) => (lang === "uz" ? uzOut(s) : s);
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: false }} />
      <TopBar title={t("exploreTitle")} onBack={goBack} />
      {REGION_ART[id] && (
        <View>
          <Image source={REGION_ART[id]} style={{ width: "100%", height: 180, borderRadius: radius.lg }} resizeMode="cover" accessibilityIgnoresInvertColors />
          <Small style={{ textAlign: "right", marginTop: 4 }}>{t("artCredit")}</Small>
        </View>
      )}
      <ErrorText error={error} />
      {!data ? (
        !error && <Loading />
      ) : (
        <>
          <Text style={font.body}>{show(data.intro)}</Text>
          {data.route && (
            <Card>
              <H2>{t("suggestedRoute")}</H2>
              <Text style={font.body}>{data.route}</Text>
            </Card>
          )}
          <H2>{t("places")}</H2>
          {data.places.map((p) => (
            <Place key={p.slug} name={show(p.name)} text={show(p.text)} location={p.location ? show(p.location) : null} image={mediaUrl(p.image)} source={p.source} sourceLabel={t("source")} />
          ))}
        </>
      )}
    </Screen>
  );
}

function Place({ name, text, location, image, source, sourceLabel }: { name: string; text: string; location: string | null; image: string; source: string | null; sourceLabel: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <Card style={{ padding: 0, overflow: "hidden", gap: 0 }}>
      {!broken && <Image source={{ uri: image }} style={{ width: "100%", height: 160 }} resizeMode="cover" onError={() => setBroken(true)} accessibilityIgnoresInvertColors />}
      <View style={{ padding: space.lg, gap: space.xs }}>
        <Text style={font.h2}>{name}</Text>
        {location && <Small>{location}</Small>}
        <Text style={font.body}>{text}</Text>
        {source && (
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(source)}>
            <Text style={{ fontFamily: INTER.bold, color: color.primary, fontWeight: "600" }}>
              {sourceLabel}: {source.replace(/^https?:\/\//, "").split("/")[0]}
            </Text>
          </Pressable>
        )}
      </View>
    </Card>
  );
}
