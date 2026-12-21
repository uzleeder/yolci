import { Redirect, router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { BottomBar, type TabName } from "@/components/BottomBar";
import { DriverHome, type NextRide } from "@/components/DriverHome";
import { GuestSection } from "@/components/GuestSection";
import { Button } from "@/components/ui";
import { useApp } from "@/lib/state";
import { tashkentDate, tashkentIso } from "@/lib/taxi";
import { color } from "@/theme";

/** This read-only example belongs only to the signed-out preview. Driver accounts load their own trips. */
export default function DriverPreview() {
  const { me, t } = useApp();
  const [tab, setTab] = useState<TabName>("driver");
  if (me) return <Redirect href="/(tabs)/driver" />;
  const sample: NextRide = {
    origin_name: "Sariosiyo", destination_name: "Termiz", departs_at: tashkentIso(tashkentDate(1), "08:00"),
    pickup_note: "Central Market", status: "full", seats_total: 4, seats_free: 0, seat_price: 120000,
  };
  const signIn = () => router.push("/login?returnTo=driver");
  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      {tab === "driver" && <DriverHome name="Shahruh" category="economy" plate="75 A 241 AB" next={sample} count={3} sample
        onPassengers={signIn} onEarnings={() => setTab("earnings")} onAlerts={signIn}>
        <Button label={t("becomeTitle")} kind="secondary" icon="car-outline" onPress={signIn} />
      </DriverHome>}
      {tab === "rides" && <GuestSection title={t("viewMyRides")} driver />}
      {tab === "earnings" && <GuestSection title={t("navEarnings")} driver />}
      {tab === "driver-profile" && <GuestSection title={t("tabProfile")} profile driver />}
      <BottomBar selected={tab} onSelect={name => name === "publish" ? router.push("/publish") : setTab(name)} />
    </View>
  );
}
