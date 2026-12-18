import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Avatar } from "@/components/people";
import { Card, Icon, MenuRow, Screen, Small } from "@/components/ui";
import { useApp } from "@/lib/state";
import { color, font, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** Profile: the account and the menu (settings are on their own screen). */
export default function Profile() {
  const { t, me, signOut, unread, driverStatus, config } = useApp();
  const features = config?.features ?? [];
  const edit = () => router.push("/account");
  const leave = async () => {
    await signOut();
    router.replace("/welcome");
  };
  return (
    <Screen>
      <View style={{ alignItems: "center", gap: space.xs, marginTop: space.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("myAccount")} onPress={edit}>
          <Avatar photo={me?.profile_photo} name={me?.display_name ?? me?.phone} size={88} />
          <View style={{ position: "absolute", right: 0, bottom: 0, padding: 6, borderRadius: 18, backgroundColor: color.surface }}>
            <Icon name="camera" size={18} />
          </View>
        </Pressable>
        <Text style={font.title}>{me?.display_name ?? "TBOR"}</Text>
        <Small>{me?.phone ?? ""}</Small>
      </View>
      <Card style={{ gap: 0 }}>
        <MenuRow icon="person-outline" label={t("myAccount")} onPress={edit} />
        <MenuRow icon="receipt-outline" label={t("myTrips")} onPress={() => router.push("/(tabs)/trips")} />
        <MenuRow icon="car-sport-outline" label={driverStatus ? t("driverMode") : t("becomeTitle")} onPress={() => router.push("/(tabs)/driver")} />
        <MenuRow icon="wallet-outline" label={t("wallet")} onPress={() => router.push("/payments")} />
        <MenuRow icon="notifications-outline" label={t("notifications")} badge={unread} onPress={() => router.push("/(tabs)/inbox")} />
        {features.includes("explore") && <MenuRow icon="compass-outline" label={t("exploreTitle")} onPress={() => router.push("/explore")} />}
        {features.includes("tai") && <MenuRow icon="sparkles-outline" label={t("taiTitle")} onPress={() => router.push("/tai")} />}
        <MenuRow icon="help-buoy-outline" label={t("help")} onPress={() => router.push("/support")} />
        <MenuRow icon="help-circle-outline" label={t("faqs")} onPress={() => router.push("/faq")} />
      </Card>
      <Card style={{ gap: 0 }}>
        <MenuRow icon="settings-outline" label={t("settings")} onPress={() => router.push("/settings")} />
        <MenuRow icon="information-circle-outline" label={t("about")} onPress={() => router.push("/support")} />
        <MenuRow icon="log-out-outline" label={t("signOut")} danger onPress={leave} />
      </Card>
      <Text style={{ fontFamily: INTER.regular, textAlign: "center", color: color.muted, fontSize: 12 }}>TBOR · UzLeeder</Text>
    </Screen>
  );
}
