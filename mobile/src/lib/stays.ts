/**
 * Places to stay. Types match backend/app/stays/schemas.py.
 *
 * Two fields are easy to misread, so they are spelled out here as well as there. `free` is null
 * when no dates were given -- it means "not looked up", never "plenty". And `from_price` is the
 * cheapest room that is genuinely free for those nights, so when it is null the house has nothing
 * to offer rather than nothing to say.
 */
import { api, API_URL } from "./api";

export interface Room {
  id: string;
  name: string;
  price: number;
  capacity: number;
  free: number | null;
}

export interface Property {
  id: string;
  name: string;
  area: string | null;
  location_id: string;
  about: string | null;
  phone: string;
  amenities: string[];
  check_in_from: string | null;
  check_out_by: string | null;
  free_cancel_days: number | null;
  photo_ids: string[];
  from_price: number | null;
  /** Set when the row is demo data; the screens show it so a demo house is never mistaken. */
  note: string | null;
}

export interface PropertyDetail extends Property {
  rooms: Room[];
}

export type StayStatus = "requested" | "confirmed" | "declined" | "cancelled" | "completed" | "expired";

export interface Stay {
  id: string;
  status: StayStatus;
  property_id: string;
  property_name: string;
  area: string | null;
  phone: string;
  room_name: string;
  from_date: string;
  to_date: string;
  nights: number;
  guests: number;
  price: number;
  total: number;
  pay_method: string;
  card_last4: string | null;
  free_cancel_until: string | null;
  note: string | null;
}

const S = "/api/v1/stays";

const dates = (from?: string, to?: string, guests?: number) => {
  const q = new URLSearchParams();
  if (from && to) {
    q.set("from_date", from);
    q.set("to_date", to);
  }
  if (guests) q.set("guests", String(guests));
  const s = q.toString();
  return s ? `?${s}` : "";
};

export const stays = {
  properties: (from?: string, to?: string, guests?: number) =>
    api<Property[]>(`${S}/properties${dates(from, to, guests)}`),
  property: (id: string, from?: string, to?: string, guests?: number) =>
    api<PropertyDetail>(`${S}/properties/${id}${dates(from, to, guests)}`),
  ask: (body: {
    room_id: string;
    from_date: string;
    to_date: string;
    guests: number;
    pay_method: "cash" | "card";
    card_id: string | null;
    note: string | null;
  }) => api<Stay>(S, { method: "POST", body }),
  mine: () => api<Stay[]>(`${S}/mine`),
  cancel: (id: string) => api<Stay>(`${S}/${id}/cancel`, { method: "POST", body: {} }),
};

/** Where a house's photograph is served from. */
export const photoUrl = (id: string) => `${API_URL}${S}/photos/${id}`;

/** An ISO date, the way a date input and the API both want it. */
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Nights between two ISO days; 0 when either is missing or the order is wrong. */
export function nightsBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.round((b - a) / 86_400_000);
}
