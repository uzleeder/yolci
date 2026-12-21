/**
 * The interactive map, on web: OpenStreetMap through Leaflet, with the pilot's districts as pins
 * and the real road route between the two you pick.
 *
 * Why not Google: the Maps JavaScript API refuses every request until the Cloud project has a
 * billing account, which the pilot does not. OSM tiles and OSRM need no key and no card. The older
 * RouteMap (a static Google picture of a chosen trip) is unaffected and still needs that billing.
 *
 * What is real here, and what is deliberately absent:
 *  - Pins come from the reference data's district centres, looked up from OpenStreetMap. A place
 *    with no coordinates is left off rather than pinned somewhere plausible.
 *  - The line, the minutes and the kilometres come from OSRM's routing for the pair you chose.
 *    Nothing is estimated in the app; when routing fails, no figures are shown at all.
 *  - There is no car moving along the line and no "you are here". Yölçi holds no driver position and
 *    the app asks for no location permission, so neither can be shown honestly.
 *
 * Every tile source below carries the attribution its licence requires; Leaflet prints it in the
 * corner. Do not remove it.
 */
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Place } from "@/lib/taxi";

export type MapStyle = "default" | "satellite" | "terrain" | "dark" | "minimal";

const SARIOSIYO: [number, number] = [38.7211, 67.8314];
const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const TILES: Record<MapStyle, { url: string; attribution: string; maxZoom: number }> = {
  default: { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: OSM, maxZoom: 19 },
  minimal: {
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    attribution: `${OSM} &copy; <a href="https://carto.com/attributions">CARTO</a>`,
    maxZoom: 20,
  },
  dark: {
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution: `${OSM} &copy; <a href="https://carto.com/attributions">CARTO</a>`,
    maxZoom: 20,
  },
  terrain: {
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: `${OSM}, SRTM | &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)`,
    maxZoom: 17,
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri, Maxar, Earthstar Geographics",
    maxZoom: 19,
  },
};

/** OSRM's public demo server: fine for the pilot, but it asks not to be leaned on in production. */
const OSRM = "https://router.project-osrm.org/route/v1/driving";

function pin(colour: string, big: boolean) {
  const size = big ? 16 : 11;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${colour};border:${big ? 3 : 2}px solid #fff;box-shadow:0 1px 4px rgba(10,22,46,.45)"></div>`,
  });
}

export function MapPanel({
  places,
  origin,
  destination,
  style = "default",
  height = 230,
  onPick,
  onRoute,
  onAvailability,
}: {
  places: Place[];
  origin: string;
  destination: string;
  style?: MapStyle;
  height?: number;
  onPick?: (placeId: string) => void;
  onRoute?: (leg: { minutes: number; km: number } | null) => void;
  /** Told whether a map can actually be drawn, so the caller can hide map-only controls. */
  onAvailability?: (ok: boolean) => void;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const marks = useRef<L.Marker[]>([]);
  const line = useRef<L.Polyline | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onAvailability?.(true); // OSM needs no key, so the map is always available on web
  }, [onAvailability]);

  useEffect(() => {
    if (!box.current || map.current) return;
    map.current = L.map(box.current, { center: SARIOSIYO, zoom: 8, zoomControl: true, attributionControl: true });
    setReady(true);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // the tiles, swapped when the style changes
  useEffect(() => {
    if (!ready || !map.current) return;
    const spec = TILES[style];
    tiles.current?.remove();
    tiles.current = L.tileLayer(spec.url, { attribution: spec.attribution, maxZoom: spec.maxZoom }).addTo(map.current);
  }, [ready, style]);

  // the pins
  useEffect(() => {
    if (!ready || !map.current) return;
    marks.current.forEach((m) => m.remove());
    marks.current = [];
    for (const p of places) {
      if (p.latitude == null || p.longitude == null) continue;
      const chosen = p.id === origin || p.id === destination;
      const colour = p.id === destination ? "#E0314B" : p.id === origin ? "#1769D8" : "#7D8DA6";
      const m = L.marker([p.latitude, p.longitude], { icon: pin(colour, chosen), title: p.name }).addTo(map.current);
      if (onPick) m.on("click", () => onPick(p.id));
      marks.current.push(m);
    }
  }, [ready, places, origin, destination, onPick]);

  // the road between them, from OSRM
  useEffect(() => {
    if (!ready || !map.current) return;
    const from = places.find((p) => p.id === origin);
    const to = places.find((p) => p.id === destination);
    line.current?.remove();
    line.current = null;
    if (from?.latitude == null || to?.latitude == null) {
      onRoute?.(null);
      return;
    }
    let gone = false;
    const url = `${OSRM}/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?overview=full&geometries=geojson`;
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { routes?: { duration: number; distance: number; geometry: { coordinates: [number, number][] } }[] }) => {
        if (gone || !map.current) return;
        const route = data.routes?.[0];
        if (!route) {
          onRoute?.(null);
          return;
        }
        // GeoJSON is lon,lat; Leaflet wants lat,lon.
        const path = route.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]);
        line.current = L.polyline(path, { color: "#1769D8", weight: 5, opacity: 0.95 }).addTo(map.current);
        map.current.fitBounds(line.current.getBounds(), { padding: [28, 28] });
        onRoute?.({ minutes: Math.round(route.duration / 60), km: route.distance / 1000 });
      })
      .catch(() => {
        if (!gone) onRoute?.(null); // no figures rather than invented ones
      });
    return () => {
      gone = true;
    };
  }, [ready, origin, destination, places, onRoute]);

  return (
    <View style={{ height, borderRadius: 20, overflow: "hidden", backgroundColor: "#DCE4F0" }}>
      {/* react-native-web renders the View as a div; Leaflet needs a real element to attach to. */}
      <div ref={box} style={{ width: "100%", height: "100%" }} />
    </View>
  );
}

export const mapAvailable = true;
