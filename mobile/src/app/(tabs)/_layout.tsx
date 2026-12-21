import { Redirect, router, Tabs } from "expo-router";
import { BottomBar } from "@/components/BottomBar";
import { useApp } from "@/lib/state";

export default function TabsLayout() {
  const { me, t, driverStatus } = useApp();
  if (me === null) return <Redirect href="/welcome" />;

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, emitter, navigateToTab }) => (
        <BottomBar
          selected={state.routes[state.index].name === "driver" && driverStatus !== "approved" ? "profile" : state.routes[state.index].name}
          onSelect={(name) => {
            if (name === "publish") return router.push(driverStatus === "approved" ? "/publish" : "/(tabs)/driver");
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
      )}
    >
      <Tabs.Screen name="index" options={{ title: t("tabHome") }} />
      <Tabs.Screen name="trips" options={{ title: t("tabTrips") }} />
      <Tabs.Screen name="driver" options={{ title: t("tabDriver"), href: driverStatus ? undefined : null }} />
      <Tabs.Screen name="saved" options={{ title: t("savedPlaces") }} />
      <Tabs.Screen name="rides" options={{ title: t("viewMyRides") }} />
      <Tabs.Screen name="earnings" options={{ title: t("navEarnings") }} />
      <Tabs.Screen name="driver-profile" options={{ title: t("tabProfile") }} />
      <Tabs.Screen name="inbox" options={{ title: t("tabInbox") }} />
      <Tabs.Screen name="profile" options={{ title: t("tabProfile") }} />
    </Tabs>
  );
}
