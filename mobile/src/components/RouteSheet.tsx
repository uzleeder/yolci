/**
 * The route picker behind the bar's middle button: where you are, and where you are going.
 *
 * It is the same search the home board runs, reachable from any tab without losing your place.
 * Nothing here guesses a location: the app has no GPS permission and no device location, so the
 * starting point is the one you pick, or the one you picked last, and never a fabricated "you are
 * here". Picking a destination and tapping search hands over to the results board.
 *
 * It is an overlay in the app's own tree, not a react-native Modal: on web a Modal mounts at the
 * document root, which puts it outside the phone frame and across the whole browser window.
 */
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { BoardButton, BoardChip, BoardSegmented } from "@/components/boards";
import { MapPanel, type MapStyle } from "@/components/MapPanel";
import { Glass, PageBackground } from "@/components/Glass";
import { Icon, PlacePicker } from "@/components/ui";
import { useApp } from "@/lib/state";
import { tashkentDate } from "@/lib/taxi";
import { color, font, radius, space } from "@/theme";

export function RouteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, places } = useApp();
  // The panel tells us whether a map can be drawn; its controls follow that, never a guess.
  const [mapWorks, setMapWorks] = useState(true);
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [mapStyle, setMapStyle] = useState<MapStyle>("default");
  // Minutes and kilometres come back from the map's own directions lookup; the app never
  // estimates them, so they are absent until a route has actually been found.
  const [leg, setLeg] = useState<{ minutes: number; km: number } | null>(null);
  // Tapping a pin fills whichever end is still empty, then replaces the destination.
  const pick = useCallback(
    (id: string) =>
      setOrigin((o) => {
        if (!o) return id;
        setDestination((d) => (id === o ? d : id));
        return o;
      }),
    [],
  );

  const search = () => {
    onClose();
    router.push({
      pathname: "/results",
      params: { origin, destination, date: tashkentDate(), seats: "1", category: "", after: "" },
    });
  };

  if (!open) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { justifyContent: "flex-end", zIndex: 40 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t("close")} onPress={onClose} style={StyleSheet.absoluteFill}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color.overlay }]} />
      </Pressable>
      <View style={{ maxHeight: "86%", borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: "hidden" }}>
        <PageBackground />
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xl }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: "center", gap: space.sm }}>
            <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: color.line }} />
            <Text style={font.title}>{t("pickRoute")}</Text>
          </View>
          <View style={{ gap: space.sm }}>
            <MapPanel
              places={places}
              origin={origin}
              destination={destination}
              style={mapStyle}
              onPick={pick}
              onRoute={setLeg}
              onAvailability={setMapWorks}
            />
            {mapWorks && (
              <BoardSegmented
                value={mapStyle}
                onChange={(v) => setMapStyle(v as MapStyle)}
                options={[
                  { value: "default", label: t("mapDefault") },
                  { value: "satellite", label: t("mapSatellite") },
                  { value: "terrain", label: t("mapTerrain") },
                  { value: "dark", label: t("mapDark") },
                  { value: "minimal", label: t("mapMinimal") },
                ]}
              />
            )}
            {mapWorks && leg && (
              <View style={{ flexDirection: "row", gap: space.sm, justifyContent: "center" }}>
                <BoardChip tone="good" label={t("mapMinutes", { n: leg.minutes })} />
                <BoardChip tone="quiet" label={t("mapKm", { n: leg.km.toFixed(1) })} />
              </View>
            )}
          </View>
          <Glass style={{ padding: space.lg, gap: space.sm }} corner={radius.xl}>
            <PlacePicker label={t("from")} value={origin} onChange={setOrigin} places={places} icon="navigate" />
            <View style={{ alignItems: "flex-end" }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("swap")}
                onPress={() => {
                  setOrigin(destination);
                  setDestination(origin);
                }}
                style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center", backgroundColor: color.surface }}
              >
                <Icon name="swap-vertical" size={18} />
              </Pressable>
            </View>
            <PlacePicker label={t("to")} value={destination} onChange={setDestination} places={places} icon="location" />
          </Glass>
          <BoardButton label={t("searchTaxi")} icon="search" disabled={!origin || !destination} onPress={search} />
          <BoardButton tone="ghost" label={t("close")} icon="close" onPress={onClose} />
        </ScrollView>
      </View>
    </View>
  );
}
