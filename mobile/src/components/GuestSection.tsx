import { router } from "expo-router";
import { Text, View } from "react-native";
import { useApp } from "@/lib/state";
import { Button, Card, MenuRow, Screen, Wordmark } from "./ui";
import { font } from "@/theme";

/** Account-only destinations keep the bar available until the visitor chooses to sign in. */
export function GuestSection({ title, profile, driver }: { title: string; profile?: boolean; driver?: boolean }) {
  const { t, config } = useApp();
  return (
    <Screen title={title}>
      <Card>
        <View style={{ alignItems: "center", gap: 16, paddingVertical: 20 }}>
          <Wordmark size={46} />
          <Text style={font.h3}>{t("signInNeeded")}</Text>
        </View>
        <Button label={t("signIn")} icon="person-outline" onPress={() => router.push(driver ? "/login?returnTo=driver" : "/login")} />
      </Card>
      {profile && <Card style={{ gap: 0 }}>
        <MenuRow icon={driver ? "search-outline" : "car-outline"} label={t(driver ? "rideAsPassenger" : "driverMode")}
          onPress={() => router.push(driver ? "/preview" : "/preview-driver")} />
        {config?.features.includes("tai") && <MenuRow icon="sparkles-outline" label={t("taiTitle")} onPress={() => router.push("/tai")} />}
        <MenuRow icon="settings-outline" label={t("settings")} onPress={() => router.push("/settings")} />
        <MenuRow icon="help-buoy-outline" label={t("help")} onPress={() => router.push("/support")} />
      </Card>}
    </Screen>
  );
}
