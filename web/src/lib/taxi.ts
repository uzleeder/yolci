/**
 * Yölçi (docs/taxi-pilot-spec.md): API types, calls and time helpers for the admin website.
 * All times are shown and entered in Tashkent time (UTC+5, no daylight saving).
 */

import { clientApi } from "./api";
import { uzOut } from "./uz-alphabet";

/** What Telegram's login button hands the page. Telegram signs every field; the API checks it. */
export interface TelegramUser {
  id: number;
  auth_date: number;
  hash: string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export interface TaxiConfig {
  enabled: boolean;
  telegram_login: boolean;
  /** Bot username, for Telegram's login button. Null when no bot is configured. */
  telegram_bot?: string | null;
  /** SMS sign-in is set up; `sms_development` = codes go to the API log (development only). */
  sms_login: boolean;
  sms_development?: boolean;
  /** The fixed development code, when one is configured. Never set in production. */
  sms_dev_code?: string | null;
  /** Digits in a sign-in code. The code box is built to this, never to a guess. */
  otp_digits?: number;
  payment_methods: string[];
  home_regions: string[];
  /** Where place pickers start (a setting: YOLCI_TAXI_DEFAULT_ORIGIN_ID). */
  default_origin_id: string | null;
  max_days_ahead: number;
  driver_reply_minutes: number;
  payment_minutes: number;
  required_documents: string[];
}

export interface Place {
  id: string;
  name: string;
  region: string;
  home: boolean;
}

export interface PickupPoint {
  id: string;
  location_id: string;
  name: string;
  note: string | null;
}

export interface Vehicle {
  id?: string | null;
  make_model: string;
  color: string;
  seats: number;
  plate: string | null;
  category?: string;
  year?: number | null;
  /** submitted, approved or rejected (owner and admins only). */
  status?: string | null;
  status_reason?: string | null;
}

export interface PublicDriver {
  name: string;
  rating: number | null;
  ratings_count: number;
  vehicle: Vehicle;
}

export interface Trip {
  id: string;
  origin_id: string;
  origin_name: string;
  destination_id: string;
  destination_name: string;
  departs_at: string;
  seats_total: number;
  seats_free: number;
  seat_price: number;
  seat_commission: number;
  pickup_point: PickupPoint | null;
  pickup_note: string | null;
  note: string | null;
  status: "published" | "full" | "in_progress" | "completed" | "cancelled";
  driver: PublicDriver;
}

export type BookingStatus =
  | "pending"
  | "awaiting_payment"
  | "confirmed"
  | "completed"
  | "rejected"
  | "expired"
  | "cancelled_by_passenger"
  | "cancelled_by_driver"
  | "no_show";

export interface Booking {
  id: string;
  role: "passenger" | "driver";
  source: "trip" | "request";
  trip: Trip;
  seats: number;
  price: number;
  commission: number;
  total: number;
  payment_method: string;
  status: BookingStatus;
  status_reason: string | null;
  respond_by: string | null;
  created_at: string;
  other: { name: string | null; phone: string | null; rating: number | null; ratings_count: number };
  can_rate: boolean;
  can_cancel: boolean;
}

export interface Offer {
  id: string;
  price: number;
  departs_at: string;
  note: string | null;
  status: "sent" | "accepted" | "declined" | "expired" | "withdrawn";
  expires_at: string;
  driver: PublicDriver;
}

export interface RideRequest {
  id: string;
  origin_id: string;
  origin_name: string;
  destination_id: string;
  destination_name: string;
  earliest_at: string;
  latest_at: string;
  seats: number;
  whole_car: boolean;
  wanted_price: number | null;
  note: string | null;
  status: "open" | "accepted" | "expired" | "cancelled";
  created_at: string;
  offers: Offer[];
  offers_count: number;
  my_offer: Offer | null;
}

export interface DriverProfile {
  id: string;
  full_name: string;
  status: "draft" | "submitted" | "approved" | "rejected" | "suspended";
  status_reason: string | null;
  vehicle: Vehicle | null;
  documents: { id: string; kind: string; status: string; expires_on: string | null; uploaded_at: string }[];
  missing_documents: string[];
}

const BASE = "/api/v1/taxi";

const post = <T>(path: string, body: unknown = {}) =>
  clientApi<T>(`${BASE}${path}`, { method: "POST", body: JSON.stringify(body) });

export const taxiApi = {
  config: () => clientApi<TaxiConfig>(`${BASE}/config`),
  places: () => clientApi<Place[]>(`${BASE}/places`),
  pickupPoints: (locationId: string) =>
    clientApi<PickupPoint[]>(`${BASE}/pickup-points?location_id=${encodeURIComponent(locationId)}`),
  smsSend: (phone: string) => post<{ phone: string; expires_at: string; resend_after_seconds: number }>("/auth/sms/send", { phone }),
  smsVerify: (phone: string, code: string) => post<{ user: { is_admin?: boolean } }>("/auth/sms/verify", { phone, code }),
  telegramStart: () => post<{ code: string; bot_url: string; expires_at: string }>("/auth/telegram/start"),
  /** Telegram's login button. Signs in an account already tied to that Telegram; never makes one. */
  telegramWidget: (user: TelegramUser) => post<{ user: { is_admin?: boolean } }>("/auth/telegram/widget", user),
  telegramFinish: async (code: string): Promise<"waiting" | "done"> => {
    const res = await fetch(`${BASE}/auth/telegram/finish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
      credentials: "same-origin",
    });
    if (res.status === 202) return "waiting";
    if (res.ok) return "done";
    throw Object.assign(new Error("finish failed"), { status: res.status });
  },
  searchTrips: (origin: string, destination: string, date: string, seats: number) =>
    clientApi<Trip[]>(
      `${BASE}/trips?origin_id=${encodeURIComponent(origin)}&destination_id=${encodeURIComponent(destination)}&date=${date}&seats=${seats}`,
    ),
  trip: (id: string) => clientApi<Trip>(`${BASE}/trips/${id}`),
  book: (tripId: string, seats: number, paymentMethod: string | null) =>
    post<Booking>(`/trips/${tripId}/bookings`, { seats, payment_method: paymentMethod }),
  myBookings: () => clientApi<Booking[]>(`${BASE}/bookings/mine`),
  bookingAction: (id: string, action: "confirm" | "reject" | "cancel" | "no-show", reason?: string) =>
    post<Booking>(`/bookings/${id}/${action}`, { reason: reason || null }),
  pay: (id: string) =>
    post<{ payment_id: string; amount: number; method: string; checkout_url: string }>(`/bookings/${id}/payments`),
  completeTestPayment: (paymentId: string, paid: boolean) =>
    post<Booking>(`/payments/test/${paymentId}/complete`, { paid }),
  rate: (id: string, stars: number, comment: string) => post(`/bookings/${id}/rating`, { stars, comment: comment || null }),
  complain: (id: string, kind: string, text: string) => post(`/bookings/${id}/complaints`, { kind, text }),
  createRequest: (body: {
    origin_id: string;
    destination_id: string;
    earliest_at: string;
    latest_at: string;
    seats: number;
    whole_car: boolean;
    wanted_price: number | null;
    note: string | null;
  }) => post<RideRequest>("/requests", body),
  myRequests: () => clientApi<RideRequest[]>(`${BASE}/requests/mine`),
  cancelRequest: (id: string) => post<RideRequest>(`/requests/${id}/cancel`),
  acceptOffer: (id: string, paymentMethod: string | null) =>
    post<Booking>(`/offers/${id}/accept`, { payment_method: paymentMethod }),
  // driver
  driverProfile: () => clientApi<DriverProfile | null>(`${BASE}/driver/profile`),
  saveDriverProfile: (body: { full_name: string; vehicle: { make_model: string; color: string; plate: string; seats: number } }) =>
    post<DriverProfile>("/driver/profile", body),
  uploadDocument: (kind: string, file: Blob, expiresOn: string | null) =>
    clientApi<DriverProfile>(
      `${BASE}/driver/documents?kind=${kind}${expiresOn ? `&expires_on=${expiresOn}` : ""}`,
      { method: "POST", body: file, headers: { "Content-Type": file.type } },
    ),
  submitDriver: () => post<DriverProfile>("/driver/submit"),
  createTrip: (body: {
    origin_id: string;
    destination_id: string;
    departs_at: string;
    seats: number;
    seat_price: number;
    pickup_point_id: string | null;
    pickup_note: string | null;
    note: string | null;
  }) => post<Trip>("/trips", body),
  myTrips: () => clientApi<Trip[]>(`${BASE}/trips/mine`),
  tripBookings: (id: string) => clientApi<Booking[]>(`${BASE}/trips/${id}/bookings`),
  tripAction: (id: string, action: "start" | "complete" | "cancel") => post<Trip>(`/trips/${id}/${action}`),
  openRequests: () => clientApi<RideRequest[]>(`${BASE}/requests/open`),
  makeOffer: (requestId: string, price: number, departsAt: string, note: string | null) =>
    post<Offer>(`/requests/${requestId}/offers`, { price, departs_at: departsAt, note }),
  withdrawOffer: (id: string) => post<Offer>(`/offers/${id}/withdraw`),
};

// --- time and money ----------------------------------------------------------------------------
const TZ = "Asia/Tashkent";

/** "2026-12-15" + "09:30" in Tashkent time → ISO with the +05:00 offset the API expects. */
export function tashkentIso(date: string, time: string): string {
  return `${date}T${time}:00+05:00`;
}

/** Today in Tashkent as YYYY-MM-DD (plus `days`). */
export function tashkentDate(days = 0, now = new Date()): string {
  return new Date(now.getTime() + 5 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
}

export function tashkentTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

const WEEKDAYS: Record<string, string[]> = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  uz: ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"],
  ru: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"],
};

/** "15.12, Tue" in Tashkent time (the same day/month order in all three languages). */
export function tashkentDay(iso: string, lang: string): string {
  const local = new Date(new Date(iso).getTime() + 5 * 3_600_000);
  const dd = String(local.getUTCDate()).padStart(2, "0");
  const mm = String(local.getUTCMonth() + 1).padStart(2, "0");
  const name = (WEEKDAYS[lang] ?? WEEKDAYS.en)[local.getUTCDay()];
  return `${dd}.${mm}, ${lang === "uz" ? uzOut(name) : name}`;
}

/** 150000 → "150 000". */
export function som(amount: number): string {
  return String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/**
 * Phone camera photos are often larger than the API's 2048 px / 1.5 MB limit: draw them smaller as
 * JPEG in the browser before uploading.
 */
export async function shrinkPhoto(file: File, maxSide = 2000, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", quality),
  );
}

// --- admin (docs/taxi-pilot-spec.md, section 11) --------------------------------------------------
export interface AdminDriver extends DriverProfile {
  phone: string | null;
  telegram_name: string | null;
  created_at: string;
  rating: number | null;
  ratings_count: number;
}

export interface AdminBooking {
  id: string;
  status: BookingStatus;
  status_reason: string | null;
  source: string;
  route: string;
  departs_at: string;
  seats: number;
  total: number;
  payment_method: string;
  passenger_phone: string | null;
  driver_name: string;
  created_at: string;
}

export interface FareRule {
  id?: string;
  origin: string;
  destination: string;
  seat_min: number;
  seat_max: number;
  car_min: number;
  car_max: number;
  commission_percent: number;
  /** Off: with route restriction on (YOLCI_TAXI_ROUTES_RESTRICTED), this route takes no trips. */
  enabled: boolean;
}

export interface Complaint {
  id: string;
  booking_id: string;
  author_phone: string | null;
  kind: string;
  text: string;
  status: "open" | "in_review" | "resolved" | "dismissed";
  resolution: string | null;
  /** The admin who took it. */
  assigned_phone: string | null;
  created_at: string;
}

export interface Payment {
  id: string;
  booking_id: string;
  method: string;
  amount: number;
  refunded_amount: number;
  status: string;
  paid_at: string | null;
  created_at: string;
}

export interface TaxiStats {
  drivers: Record<string, number>;
  trips_published: number;
  requests: number;
  requests_with_offers: number;
  bookings: Record<string, number>;
  paid_total: number;
  refund_needed: number;
  average_rating: number | null;
  complaints_open: number;
}

const ADMIN = `${BASE}/admin`;
const q = (status: string) => (status ? `?status=${encodeURIComponent(status)}` : "?status=");

export const adminApi = {
  drivers: (status: string) => clientApi<AdminDriver[]>(`${ADMIN}/drivers${q(status)}`),
  documentUrl: (id: string) => `${ADMIN}/documents/${id}`,
  review: (id: string, decision: "approve" | "reject" | "suspend", reason: string | null) =>
    post<AdminDriver>(`/admin/drivers/${id}/review`, { decision, reason }),
  bookings: (status: string) => clientApi<AdminBooking[]>(`${ADMIN}/bookings${status ? `?status=${status}` : ""}`),
  fareRules: () => clientApi<FareRule[]>(`${ADMIN}/fare-rules`),
  saveFareRule: (rule: FareRule) => post<FareRule>("/admin/fare-rules", rule),
  deleteFareRule: (id: string) => clientApi<void>(`${ADMIN}/fare-rules/${id}`, { method: "DELETE" }),
  pickupPoints: () => clientApi<PickupPoint[]>(`${ADMIN}/pickup-points`),
  addPickupPoint: (body: { location_id: string; name: string; note: string | null }) =>
    post<PickupPoint>("/admin/pickup-points", body),
  removePickupPoint: (id: string) => clientApi<void>(`${ADMIN}/pickup-points/${id}`, { method: "DELETE" }),
  complaints: (status: string) => clientApi<Complaint[]>(`${ADMIN}/complaints${status ? `?status=${status}` : ""}`),
  updateComplaint: (id: string, status: string, resolution: string | null) =>
    post<Complaint>(`/admin/complaints/${id}`, { status, resolution }),
  payments: (status: string) => clientApi<Payment[]>(`${ADMIN}/payments${status ? `?status=${status}` : ""}`),
  refund: (id: string, amount: number, reason: string) => post<Payment>(`/admin/payments/${id}/refund`, { amount, reason }),
  stats: () => clientApi<TaxiStats>(`${ADMIN}/stats`),
  journeys: () => clientApi<Record<string, unknown>[]>(`${ADMIN}/journeys`),
  suspendJourney: (id: string, reason: string) => post<Record<string, unknown>>(`/admin/journeys/${id}/suspend`, { reason }),
  users: () => clientApi<Record<string, unknown>[]>(`${ADMIN}/users`),
  blockUser: (id: string, reason: string) => post<Record<string, unknown>>(`/admin/users/${id}/block`, { reason }),
  unblockUser: (id: string) => post<Record<string, unknown>>(`/admin/users/${id}/unblock`),
  reviewVehicle: (id: string, decision: "approve" | "reject", reason: string | null) =>
    post<AdminDriver>(`/admin/vehicles/${id}/review`, { decision, reason }),
  history: () => clientApi<Record<string, unknown>[]>(`${ADMIN}/history`),
  analytics: () => clientApi<Record<string, unknown>>(`${ADMIN}/analytics`),
  myAccess: () => clientApi<MyAccess>(`${ADMIN}/me/access`),
  roles: () => clientApi<Record<StaffRole, string[]>>(`${ADMIN}/roles`),
  staff: () => clientApi<StaffMember[]>(`${ADMIN}/staff`),
  grantRole: (body: { phone: string; role: StaffRole; scope: string[]; note: string | null }) =>
    post<StaffMember>("/admin/staff", body),
  revokeRole: (id: string) => clientApi<void>(`${ADMIN}/staff/${id}`, { method: "DELETE" }),
  audit: () => clientApi<AuditEntry[]>(`${ADMIN}/audit`),
};

// --- staff roles and the audit trail (backend: app/taxi/access.py) --------------------------
export type StaffRole =
  | "super_admin"
  | "platform_admin"
  | "regional_admin"
  | "district_operator"
  | "verification_officer"
  | "support_agent";

/** Roles that work across the whole platform; the others must name regions or places. */
export const PLATFORM_WIDE_ROLES: StaffRole[] = ["super_admin", "platform_admin"];

export interface MyAccess {
  role: StaffRole | null;
  scope: string[];
  everywhere: boolean;
  permissions: string[];
  regions: string[];
}

export interface StaffMember {
  id: string;
  user_id: string;
  phone: string | null;
  display_name: string | null;
  role: StaffRole;
  scope: string[];
  permissions: string[];
  granted_by_phone: string | null;
  granted_at: string;
  note: string | null;
}

export interface AuditEntry {
  id: number;
  actor_phone: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  reason: string | null;
  at: string;
}

/** True when the signed-in staff member holds this permission. The server checks again. */
export function can(access: MyAccess | null, permission: string): boolean {
  return !!access && access.permissions.includes(permission);
}
