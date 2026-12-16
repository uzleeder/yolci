import { Ionicons } from "@expo/vector-icons";
import { Redirect, Tabs } from "expo-router";
import { Text, View, type ColorValue } from "react-native";
import { useApp } from "@/lib/state";
import { color } from "@/theme";

type Glyph = keyof typeof Ionicons.glyphMap;

const icon = (on: Glyph, off: Glyph, badge = 0) =>
  function TabIcon({ color: c, focused }: { color: ColorValue; focused: boolean }) {
    return (
      <View>
        <Ionicons name={focused ? on : off} size={24} color={c as string} />
        {badge > 0 && (
          <View style={{ position: "absolute", top: -4, right: -8, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: color.error, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
            <Text style={{ color: color.white, fontSize: 10, fontWeight: "800" }}>{badge > 9 ? "9+" : badge}</Text>
          </View>
        )}
      </View>
    );
  };

/** Passengers: Home, Trips, Notifications, Profile. Drivers also get the Driver tab. */
export default function TabsLayout() {
  const { me, t, unread, driverStatus } = useApp();
  if (me === null) return <Redirect href="/welcome" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.primary,
        tabBarInactiveTintColor: color.muted,
        tabBarStyle: { backgroundColor: color.surface, borderTopColor: color.line, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "700" },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("tabHome"), tabBarIcon: icon("home", "home-outline") }} />
      <Tabs.Screen name="trips" options={{ title: t("tabTrips"), tabBarIcon: icon("receipt", "receipt-outline") }} />
      <Tabs.Screen
        name="driver"
        options={{ title: t("tabDriver"), tabBarIcon: icon("car-sport", "car-sport-outline"), href: driverStatus ? undefined : null }}
      />
      <Tabs.Screen name="inbox" options={{ title: t("tabInbox"), tabBarIcon: icon("notifications", "notifications-outline", unread) }} />
      <Tabs.Screen name="profile" options={{ title: t("tabProfile"), tabBarIcon: icon("person", "person-outline") }} />
    </Tabs>
  );
}
