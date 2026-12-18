/**
 * The interactive map on a real device.
 *
 * Panning and tapping a map natively needs `react-native-maps`, a native module, which means a
 * development build rather than Expo Go. Until that build exists this renders nothing and reports
 * `mapAvailable: false`, so a screen that offers the map falls back to the place list rather than
 * showing an empty box. The web version (MapPanel.web.tsx) is the real thing and is what the
 * browser preview runs. The static RouteMap, which is a picture, works on every platform today.
 */
import type { Place } from "@/lib/taxi";

export type MapStyle = "default" | "satellite" | "terrain" | "dark" | "minimal";

export function MapPanel(_: {
  places: Place[];
  origin: string;
  destination: string;
  style?: MapStyle;
  height?: number;
  onPick?: (placeId: string) => void;
  onRoute?: (leg: { minutes: number; km: number } | null) => void;
  onAvailability?: (ok: boolean) => void;
}) {
  return null;
}

/** Never on a device yet: there is no native map until a development build exists. */
export function useMapWorks(): boolean {
  return false;
}

export const mapAvailable = false;
