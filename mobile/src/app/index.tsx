import { Redirect } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { Wordmark } from "@/components/ui";
import { useApp } from "@/lib/state";
import { color, space, themedStyles } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Splash: the brand while the saved sign-in is checked, then Home or the welcome screens. */
export default function Splash() {
  const { me, t } = useApp();
  if (me) return <Redirect href="/(tabs)" />;
  if (me === null) return <Redirect href="/welcome" />;
  return (
    <View style={styles.root} accessibilityLabel="TBOR">
      <Wordmark size={96} tint={color.white} />
      <Text style={styles.tagline}>{t("tagline")}</Text>
      <ActivityIndicator color={color.white} style={{ marginTop: space.xl }} />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: color.primary, alignItems: "center", justifyContent: "center", padding: space.xl },
  tagline: { fontFamily: INTER.regular, color: color.onDeep, fontSize: 15, textAlign: "center", marginTop: space.sm },
}));
