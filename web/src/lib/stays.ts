/**
 * The host's side of /api/v1/stays: the houses an account runs, what guests have asked of
 * them, and the figures on the first screen.
 *
 * Only the host of a room is served any of this. The guest's name and number appear here and
 * in no other response, because the house cannot receive somebody it cannot call.
 */
import { clientApi } from "./api";

const BASE = "/api/v1/stays";

export interface HostRoom {
  id: string;
  name: string;
  /** One night, in whole soʻm, as the house set it. */
  price: number;
  capacity: number;
  /** How many of this room the house has. */
  count: number;
  is_active: boolean;
  free_tonight: number;
}

export interface HostProperty {
  id: string;
  name: string;
  area: string | null;
  region: string;
  phone: string;
  is_active: boolean;
  check_in_from: string | null;
  check_out_by: string | null;
  free_cancel_days: number | null;
  /** The demo label, when this row is demo data. */
  note: string | null;
  rooms: HostRoom[];
}

export type StayStatus = "requested" | "confirmed" | "declined" | "cancelled" | "completed" | "expired";

export interface HostStay {
  id: string;
  status: StayStatus;
  property_id: string;
  property_name: string;
  area: string | null;
  room_name: string;
  from_date: string;
  to_date: string;
  nights: number;
  guests: number;
  /** Per night, as it stood when the guest asked. */
  price: number;
  total: number;
  pay_method: string;
  note: string | null;
  guest_name: string | null;
  guest_phone: string;
  asked_at: string;
  answered_at: string | null;
}

export interface HostSummary {
  properties: number;
  rooms: number;
  awaiting: number;
  arrivals_today: number;
  requests: number;
  requests_before: number;
  /** What guests owe the house for stays it confirmed. Yölçi holds none of this money. */
  confirmed_value: number;
  confirmed_value_before: number;
  rooms_let_tonight: number;
  rooms_tonight: number;
  daily: { day: string; count: number }[];
}

const post = <T>(path: string) => clientApi<T>(`${BASE}${path}`, { method: "POST", body: "{}" });

export const staysApi = {
  summary: (days = 14) => clientApi<HostSummary>(`${BASE}/host/summary?days=${days}`),
  properties: () => clientApi<HostProperty[]>(`${BASE}/host/properties`),
  requests: () => clientApi<HostStay[]>(`${BASE}/host/requests`),
  confirm: (id: string) => post<HostStay>(`/host/requests/${id}/confirm`),
  decline: (id: string) => post<HostStay>(`/host/requests/${id}/decline`),
};
