import { useState } from "react";
import { Image, View } from "react-native";
import { useApp } from "@/lib/state";
import { placeQuery, staticMapUrl } from "@/lib/maps";
import { radius } from "@/theme";

/** Pickup and destination pins on a Google map; nothing at all when maps are not configured. */
export function RouteMap({ originId, destinationId, height = 170 }: { originId: string; destinationId: string; height?: number }) {
  const { places } = useApp();
  const [broken, setBroken] = useState(false);
  const o = places.find((p) => p.id === originId);
  const d = places.find((p) => p.id === destinationId);
  const url = o && d ? staticMapUrl([{ label: "A", query: placeQuery(o.name, o.region) }, { label: "B", query: placeQuery(d.name, d.region) }]) : null;
  if (!url || broken) return null;
  return (
    <View style={{ borderRadius: radius.lg, overflow: "hidden", height }}>
      <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" onError={() => setBroken(true)} accessibilityLabel={`${o?.name} → ${d?.name}`} />
    </View>
  );
}
