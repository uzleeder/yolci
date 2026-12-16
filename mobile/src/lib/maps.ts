/**
 * Map provider adapter. Today: Google Maps Static API (a picture with the pickup and destination
 * pins), which works the same on Android, iOS and the web preview. No route line, distance, ETA
 * or live position is drawn: those need the Directions API and real driver locations.
 *
 * EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in mobile/.env (git-ignored). Restrict the key in Google Cloud to
 * the app's identifiers and the Maps APIs: a key inside an app is readable by its users.
 */

export interface MapPoint {
  label: string; // "A", "B"
  query: string; // what Google looks up, e.g. "Sariosiyo tumani, Surxondaryo viloyati, Uzbekistan"
}

const KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || "";

export const mapsEnabled = KEY.length > 0;

/** A static map with the given pins, or null when no map provider is configured. */
export function staticMapUrl(points: MapPoint[], width = 640, height = 320): string | null {
  if (!mapsEnabled || points.length === 0) return null;
  const markers = points
    .map((p, i) => `markers=${encodeURIComponent(`color:${i === 0 ? "0x1769E8" : "0xD94B4B"}|label:${p.label}|${p.query}`)}`)
    .join("&");
  return `https://maps.googleapis.com/maps/api/staticmap?size=${width}x${height}&scale=2&maptype=roadmap&${markers}&key=${KEY}`;
}

/** How Google should look a place up: its name, its region and the country. */
export function placeQuery(name: string, region: string | undefined): string {
  return [name, region, "Uzbekistan"].filter(Boolean).join(", ");
}
