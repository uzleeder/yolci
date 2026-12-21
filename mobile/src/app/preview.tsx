import { Redirect } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import Home from "./(tabs)/index";
import Saved from "./(tabs)/saved";
import { BottomBar, type TabName } from "@/components/BottomBar";
import { GuestSection } from "@/components/GuestSection";
import { useApp } from "@/lib/state";
import { color } from "@/theme";

export default function PassengerPreview() {
  const { me, t } = useApp();
  const [tab, setTab] = useState<TabName>("index");
  if (me) return <Redirect href="/(tabs)" />;
  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <View style={{ flex: 1, display: tab === "index" ? "flex" : "none" }}><Home /></View>
      {tab === "saved" && <Saved />}
      {tab === "profile" && <GuestSection title={t("tabProfile")} profile />}
      {tab === "trips" && <GuestSection title={t("myTrips")} />}
      {tab === "inbox" && <GuestSection title={t("notifications")} />}
      <BottomBar selected={tab} onSelect={setTab} />
    </View>
  );
}
