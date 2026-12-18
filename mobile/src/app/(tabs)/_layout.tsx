import { useState } from "react";
import { Redirect, router, Tabs } from "expo-router";
import { Platform, View } from "react-native";
import { BottomBar } from "@/components/BottomBar";
import { RouteSheet } from "@/components/RouteSheet";
import { useApp } from "@/lib/state";
import { color } from "@/theme";

export default function TabsLayout() {
  const { me, t, driverStatus } = useApp();
  // The bar's middle button opens the route picker over whichever tab you are on.
  const [routeOpen, openRoute] = useState(false);
  if (me === null) return <Redirect href="/welcome" />;

  return (
    <View style={{ flex: 1 }}>
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, insets, emitter, navigateToTab }) => (
        <View
          style={{
            backgroundColor: color.background,
            paddingTop: 8,
            paddingLeft: 12 + insets.left,
            paddingRight: 12 + insets.right,
            paddingBottom: Math.max(insets.bottom, Platform.OS === "web" ? 22 : 10),
          }}
        >
          <BottomBar
            selected={state.routes[state.index].name}
            onSelect={(name) => {
              if (name === "route") return driverStatus === "approved" ? router.push("/publish") : openRoute(true);
              const route = state.routes.find((item) => item.name === name);
              if (!route) return;
              const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!event.defaultPrevented && route !== state.routes[state.index]) navigateToTab(route.key);
            }}
            onLongPress={(name) => {
              const route = state.routes.find((item) => item.name === name);
              if (route) emitter.emit({ type: "tabLongPress", target: route.key });
            }}
          />
        </View>
      )}
    >
      <Tabs.Screen name="index" options={{ title: t("tabHome") }} />
      <Tabs.Screen name="trips" options={{ title: t("tabTrips") }} />
      <Tabs.Screen name="driver" options={{ title: t("tabDriver"), href: driverStatus ? undefined : null }} />
      <Tabs.Screen name="inbox" options={{ title: t("tabInbox") }} />
      <Tabs.Screen name="profile" options={{ title: t("tabProfile") }} />
    </Tabs>
    <RouteSheet open={routeOpen} onClose={() => openRoute(false)} />
    </View>
  );
}
