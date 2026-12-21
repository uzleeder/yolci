import * as Linking from "expo-linking";
import { LinearGradient } from "expo-linear-gradient";
import { router, Stack } from "expo-router";
import { Image, Text } from "react-native";
import { Button, Card, Icon, Screen, Small } from "@/components/ui";
import { useApp } from "@/lib/state";
import { color, font, radius, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Support: Need help? Contact support (when Yölçi has set a number or email), FAQs, call us. */
export default function Support() {
  const { t, config } = useApp();
  return (
    <Screen title={t("help")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))}>
      <Stack.Screen options={{ headerShown: false }} />
      <LinearGradient colors={[color.ice, color.surface]} style={{ borderRadius: radius.lg, padding: space.xl, alignItems: "center", gap: space.md }}>
        <Image alt="" source={require("../../assets/sangardak/support.webp")} resizeMode="contain" style={{ width: 190, height: 168 }} />
        <Text style={[font.title, { textAlign: "center" }]}>{t("needHelp")}</Text>
        <Small style={{ textAlign: "center" }}>{t("supportSub")}</Small>
      </LinearGradient>
      {config?.support_phone && <Button label={t("contactSupport")} icon="call" onPress={() => Linking.openURL(`tel:${config.support_phone}`)} />}
      {config?.support_email && <Button kind="secondary" icon="mail" label={t("emailSupport")} onPress={() => Linking.openURL(`mailto:${config.support_email}`)} />}
      <Button kind="secondary" icon="help-circle-outline" label={t("faqs")} onPress={() => router.push("/faq")} />
      {config?.support_phone && (
        <Card style={{ alignItems: "center" }}>
          <Icon name="call" />
          <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700" }]}>{t("callUs")}</Text>
          <Text style={font.body}>{config.support_phone}</Text>
        </Card>
      )}
      <Card>
        <Text style={[font.body, { fontFamily: INTER.bold, fontWeight: "700" }]}>{t("about")}</Text>
        <Text style={font.body}>{t("aboutText")}</Text>
        <Small>{t("emergency")}</Small>
      </Card>
    </Screen>
  );
}
