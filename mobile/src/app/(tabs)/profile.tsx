import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Avatar } from "@/components/people";
import { Card, Icon, MenuRow, Screen, Small } from "@/components/ui";
import { useApp } from "@/lib/state";
import { color, font, space } from "@/theme";
import { INTER } from "@/lib/typeface";

/** The four drawn objects, for the four rows that are the product rather than its plumbing. */
const ART = {
  wheel: require("../../../assets/icons/wheel.webp"),
  cabin: require("../../../assets/icons/cabin.webp"),
  wallet: require("../../../assets/icons/wallet.webp"),
  calendar: require("../../../assets/icons/calendar.webp"),
};

/** Profile: the account and the menu (settings are on their own screen). */
export default function Profile() {
  return <AccountMenu driving={false} />;
}

export function AccountMenu({ driving }: { driving: boolean }) {
  const { t, me, signOut, unread, driverStatus, config } = useApp();
  const features = config?.features ?? [];
  const edit = () => router.push("/account");
  const leave = async () => {
    await signOut();
    router.replace("/welcome");
  };
  return (
    <Screen title={t("tabProfile")}>
      <LinearGradient colors={[color.headerFrom, color.btnFrom]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ alignItems: "center", gap: space.xs, borderRadius: 18, padding: space.lg }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("myAccount")} onPress={edit} style={{ borderWidth: 3, borderColor: "#FFFFFFC9", borderRadius: 50 }}>
          <Avatar photo={me?.profile_photo} name={me?.display_name ?? me?.phone} size={88} />
          <View style={{ position: "absolute", right: 0, bottom: 0, padding: 6, borderRadius: 18, backgroundColor: color.surface }}>
            <Icon name="camera" size={18} />
          </View>
        </Pressable>
        <Text style={[font.title, { color: "white" }]}>{me?.display_name ?? "Yölçi"}</Text>
        <Small style={{ color: "#FFE7D2" }}>{me?.phone ?? ""}</Small>
      </LinearGradient>
      <Card style={{ gap: 0 }}>
        {driving && <MenuRow icon="search-outline" label={t("rideAsPassenger")} onPress={() => router.navigate("/(tabs)")} />}
        <MenuRow icon="person-outline" label={t("myAccount")} onPress={edit} />
        <MenuRow icon="receipt-outline" art={ART.calendar} label={t("myTrips")} onPress={() => router.push("/(tabs)/trips")} />
        <MenuRow icon="car-sport-outline" art={ART.wheel} label={driverStatus ? t("driverMode") : t("becomeTitle")} onPress={() => router.push("/(tabs)/driver")} />
        {features.includes("stays") && <MenuRow icon="bed-outline" art={ART.cabin} label={t("sangardakHotels")} onPress={() => router.push("/stays")} />}
        <MenuRow icon="wallet-outline" art={ART.wallet} label={t("wallet")} onPress={() => router.push("/payments")} />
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
      <Text style={{ fontFamily: INTER.regular, textAlign: "center", color: color.muted, fontSize: 12 }}>Yölçi · UzLeeder</Text>
    </Screen>
  );
}
