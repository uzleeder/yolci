/**
 * Yölçi API calls. Types match backend/app/taxi/schemas.py, backend/app/api/*.py and the admin
 * website's web/src/lib/taxi.ts.
 */
import { api, API_URL } from "./api";
import { uzOut } from "./uz";

export interface TaxiConfig {
  enabled: boolean;
  telegram_login: boolean;
  payment_methods: string[];
  home_regions: string[];
  /** True: both ends of a trip must be in a home region. False: one end is enough. */
  home_routes_only: boolean;
  /** Where place pickers start (a setting: YOLCI_TAXI_DEFAULT_ORIGIN_ID). */
  default_origin_id: string | null;
  max_days_ahead: number;
  driver_reply_minutes: number;
  payment_minutes: number;
  required_documents: string[];
  vehicle_categories: string[];
  emergency_numbers: Record<string, string>;
  sms_login: boolean;
  /** Codes go to the API log instead of SMS (development only). */
  sms_development?: boolean;
  /** The fixed development code, when one is configured. Never set in production. */
  sms_dev_code?: string | null;
  /** Digits in a sign-in code. The code box is built to this, never to a guess. */
  otp_digits?: number;
  support_phone: string | null;
  support_email: string | null;
  features: string[];
  routes_restricted: boolean;
}

export interface Place {
  id: string;
  name: string;
  region: string;
  home: boolean;
  /** Other names this place goes by, so search matches what a passenger types. */
  aliases: string[];
  /** District centre, for the map. Null where the reference data has none. */
  latitude: number | null;
  longitude: number | null;
}

export interface PickupPoint {
  id: string;
  location_id: string;
  name: string;
  note: string | null;
}

export interface Vehicle {
  id?: string | null;
  year?: number | null;
  status?: string | null;
  status_reason?: string | null;
  make_model: string;
  color: string;
  seats: number;
  category?: string;
  plate: string | null;
}

export interface Seat {
  /** A1 beside the driver, then rows B, C and D behind it. */
  label: string;
  for_women: boolean;
  taken: boolean;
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
  /** True: departs_at is the earliest this car leaves, not a promise. */
  fills_when_full: boolean;
  /** A waiting car's cutoff: it leaves or is cancelled by this hour. */
  latest_at: string | null;
  seats_total: number;
  seats_free: number;
  /** Seats kept for women. Part of seats_total, not extra. */
  women_seats: number;
  women_free: number;
  seat_price: number;
  seat_commission: number;
  pickup_point: PickupPoint | null;
  pickup_note: string | null;
  note: string | null;
  status: "draft" | "published" | "full" | "boarding" | "in_progress" | "completed" | "cancelled";
  driver: PublicDriver;
}

export type BookingStatus =
  /** The seats are this passenger's for a few minutes. Nothing is booked yet. */
  | "held"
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
  /** These seats came out of the trip's women-only block. */
  for_women: boolean;
  price: number;
  commission: number;
  total: number;
  payment_method: string;
  payment_status: "unpaid" | "pending" | "paid" | "refunded" | "failed";
  status: BookingStatus;
  status_reason: string | null;
  /** While held: when the seats go back on sale. While awaiting payment: the deadline. */
  respond_by: string | null;
  /** The seats this booking holds, e.g. ["B1", "B2"]. */
  seat_labels: string[];
  /** Shown at the pickup point. Only once the booking exists. */
  boarding_code: string | null;
  boarded_at: string | null;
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

export type CardBrand = "humo" | "uzcard" | "visa" | "mastercard" | "mir" | "other";

/**
 * A card someone has said they mean to pay with.
 *
 * There is no number here and none is ever sent: the app reads the brand and the last four from
 * what is typed and keeps the rest on the phone. Nothing in Yölçi can charge this card -- the
 * pilot takes cash in the car -- and the screens say so.
 */
export interface PaymentCard {
  id: string;
  brand: CardBrand;
  last4: string;
  expires_month: number;
  expires_year: number;
  holder: string | null;
  is_default: boolean;
}

export interface DriverProfile {
  id: string;
  full_name: string;
  status: "draft" | "submitted" | "approved" | "rejected" | "suspended";
  status_reason: string | null;
  service_region?: string | null;
  vehicle: Vehicle | null;
  documents: { id: string; kind: string; status: string; expires_on: string | null; uploaded_at: string }[];
  missing_documents: string[];
}

export interface Me {
  user: { id: string; phone?: string | null; display_name: string | null; profile_photo?: string | null; is_admin?: boolean };
}

export interface PopularRoute {
  origin_id: string;
  origin_name: string;
  destination_id: string;
  destination_name: string;
  journeys: number;
}

export interface Notice {
  id: number;
  kind: string;
  text: string;
  created_at: string;
  read: boolean;
}

export interface Region {
  id: string;
  name: string;
  names: Record<string, string>;
}

export interface GuidePlace {
  slug: string;
  name: string;
  category: string;
  text: string;
  location: string | null;
  about: string | null;
  source: string | null;
  image: string;
}

export interface RegionGuide {
  region_id: string;
  language: string;
  intro: string;
  route: string | null;
  places: GuidePlace[];
}

/** T-AI's reply (backend/app/api/assistant_routes.py). `search` is a search to run, not a promise of a free taxi. */
export interface TaiReply {
  language: string;
  answer: string;
  search: { origin_id: string; origin_name: string; destination_id: string; destination_name: string; date: string; seats: number } | null;
  places: { name: string; area?: string | null }[];
  region_id: string | null;
  quick_replies: { label: string; text: string }[];
}

const T = "/api/v1/taxi";

export const taxi = {
  config: () => api<TaxiConfig>(`${T}/config`),
  places: () => api<Place[]>(`${T}/places`),
  pickupPoints: (locationId: string) => api<PickupPoint[]>(`${T}/pickup-points?location_id=${encodeURIComponent(locationId)}`),
  me: () => api<Me>("/api/v1/me"),
  telegramStart: () => api<{ code: string; bot_url: string; expires_at: string }>(`${T}/auth/telegram/start`, { method: "POST", body: {} }),
  telegramFinish: (code: string) =>
    api<{ status: "waiting" } | { token: string; user: Me["user"] }>(`${T}/auth/telegram/finish`, {
      method: "POST",
      body: { code, mobile: true },
    }),
  logout: () => api<void>("/api/v1/auth/logout", { method: "POST", body: {} }),
  deleteAccount: () => api<void>("/api/v1/me", { method: "DELETE" }),
  searchTrips: (origin: string, destination: string, date: string, seats: number, category?: string, after?: string) =>
    api<Trip[]>(
      `${T}/trips?origin_id=${encodeURIComponent(origin)}&destination_id=${encodeURIComponent(destination)}&date=${date}&seats=${seats}` +
        (category ? `&category=${category}` : "") +
        (after ? `&after=${after}` : ""),
    ),
  popular: () => api<PopularRoute[]>(`${T}/trips/popular`),
  smsSend: (phone: string) =>
    api<{ phone: string; expires_at: string; resend_after_seconds: number }>(`${T}/auth/sms/send`, { method: "POST", body: { phone } }),
  smsVerify: (phone: string, code: string) =>
    api<{ token: string; user: Me["user"] }>(`${T}/auth/sms/verify`, { method: "POST", body: { phone, code, mobile: true } }),
  updateProfile: (body: { display_name?: string; profile_photo?: string | null }) =>
    api<Me["user"]>("/api/v1/me", { method: "PATCH", body }),
  setName: (name: string) => api<Me["user"]>("/api/v1/me", { method: "PATCH", body: { display_name: name } }),
  notifications: () => api<{ unread: number; items: Notice[] }>(`${T}/notifications`),
  readNotifications: () => api<void>(`${T}/notifications/read`, { method: "POST", body: {} }),
  publishTrip: (id: string) => api<Trip>(`${T}/trips/${id}/publish`, { method: "POST", body: {} }),
  deleteDraft: (id: string) => api<void>(`${T}/trips/${id}`, { method: "DELETE" }),
  regions: () => api<Region[]>("/api/v1/regions"),
  regionGuide: (id: string, lang: string) => api<RegionGuide>(`/api/v1/regions/${id}/guide?lang=${lang}`),
  ask: (text: string, uiLanguage: string) => api<TaiReply>("/api/v1/assistant", { method: "POST", body: { text, ui_language: uiLanguage } }),
  trip: (id: string) => api<Trip>(`${T}/trips/${id}`),
  /** The car's seat map: which seats exist, which are for women, which are still free. */
  tripSeats: (tripId: string) => api<Seat[]>(`${T}/trips/${tripId}/seats`),
  /** Hold the chosen seats. Nothing is booked until confirmHold. */
  book: (tripId: string, seats: number, paymentMethod: string | null, forWomen = false, labels?: string[]) =>
    api<Booking>(`${T}/trips/${tripId}/bookings`, { method: "POST", body: { seats, payment_method: paymentMethod, for_women: forWomen, labels: labels ?? null } }),
  /** The passenger confirms their held seats. Confirming twice returns the same booking. */
  confirmHold: (bookingId: string) => api<Booking>(`${T}/bookings/${bookingId}/confirm`, { method: "POST" }),
  /** The driver marks a passenger present, having read their boarding code. */
  checkIn: (bookingId: string, code?: string) =>
    api<Booking>(`${T}/bookings/${bookingId}/check-in`, { method: "POST", body: { code: code ?? null } }),
  myBookings: () => api<Booking[]>(`${T}/bookings/mine`),
  bookingAction: (id: string, action: "confirm" | "reject" | "cancel" | "no-show", reason?: string) =>
    api<Booking>(`${T}/bookings/${id}/${action}`, { method: "POST", body: { reason: reason || null } }),
  pay: (id: string) =>
    api<{ payment_id: string; amount: number; method: string; checkout_url: string }>(`${T}/bookings/${id}/payments`, { method: "POST", body: {} }),
  /** Sandbox only: finish a test payment. The endpoint does not exist in production. */
  completeTestPayment: (paymentId: string, paid: boolean) =>
    api<Booking>(`${T}/payments/test/${paymentId}/complete`, { method: "POST", body: { paid } }),
  rate: (id: string, stars: number, comment: string) =>
    api(`${T}/bookings/${id}/rating`, { method: "POST", body: { stars, comment: comment || null } }),
  complain: (id: string, kind: string, text: string) => api(`${T}/bookings/${id}/complaints`, { method: "POST", body: { kind, text } }),
  createRequest: (body: {
    origin_id: string;
    destination_id: string;
    earliest_at: string;
    latest_at: string;
    seats: number;
    whole_car: boolean;
    wanted_price: number | null;
    note: string | null;
  }) => api<RideRequest>(`${T}/requests`, { method: "POST", body }),
  myRequests: () => api<RideRequest[]>(`${T}/requests/mine`),
  cancelRequest: (id: string) => api<RideRequest>(`${T}/requests/${id}/cancel`, { method: "POST", body: {} }),
  acceptOffer: (id: string, paymentMethod: string | null) =>
    api<Booking>(`${T}/offers/${id}/accept`, { method: "POST", body: { payment_method: paymentMethod } }),
  // driver mode
  driverProfile: () => api<DriverProfile | null>(`${T}/driver/profile`),
  saveDriverProfile: (body: {
    full_name: string;
    service_region: string | null;
    // Absent on the first sign-up screen: the car is asked for two screens later.
    vehicle?: { make_model: string; color: string; plate: string; seats: number; category: string; year: number | null };
  }) =>
    api<DriverProfile>(`${T}/driver/profile`, { method: "POST", body }),
  uploadDocument: (kind: string, photo: Blob, contentType: string, expiresOn: string | null) =>
    api<DriverProfile>(`${T}/driver/documents?kind=${kind}${expiresOn ? `&expires_on=${expiresOn}` : ""}`, {
      method: "POST",
      raw: photo,
      contentType,
      timeoutMs: 60_000,
    }),
  submitDriver: () => api<DriverProfile>(`${T}/driver/submit`, { method: "POST", body: {} }),
  createTrip: (body: {
    origin_id: string;
    destination_id: string;
    departs_at: string;
    seats: number;
    women_seats?: number;
    seat_price: number;
    pickup_point_id: string | null;
    pickup_note: string | null;
    note: string | null;
    publish?: boolean;
  }) => api<Trip>(`${T}/trips`, { method: "POST", body }),
  myTrips: () => api<Trip[]>(`${T}/trips/mine`),
  tripBookings: (id: string) => api<Booking[]>(`${T}/trips/${id}/bookings`),
  tripAction: (id: string, action: "board" | "start" | "complete" | "cancel") => api<Trip>(`${T}/trips/${id}/${action}`, { method: "POST", body: {} }),
  cashPaid: (bookingId: string) => api<Booking>(`${T}/bookings/${bookingId}/cash-paid`, { method: "POST", body: {} }),
  earnings: () =>
    api<{ completed_bookings: number; gross: number; platform_fees: number; net: number; paid_bookings: number; unpaid_bookings: number }>(
      `${T}/driver/earnings`,
    ),
  cards: () => api<PaymentCard[]>(`${T}/cards`),
  addCard: (body: { brand: CardBrand; last4: string; expires_month: number; expires_year: number; holder: string | null; make_default: boolean }) =>
    api<PaymentCard>(`${T}/cards`, { method: "POST", body }),
  defaultCard: (id: string) => api<PaymentCard>(`${T}/cards/${id}/default`, { method: "POST", body: {} }),
  removeCard: (id: string) => api<void>(`${T}/cards/${id}`, { method: "DELETE" }),
  openRequests: () => api<RideRequest[]>(`${T}/requests/open`),
  makeOffer: (requestId: string, price: number, departsAt: string, note: string | null) =>
    api<Offer>(`${T}/requests/${requestId}/offers`, { method: "POST", body: { price, departs_at: departsAt, note } }),
  withdrawOffer: (id: string) => api<Offer>(`${T}/offers/${id}/withdraw`, { method: "POST", body: {} }),
};

// --- time and money (Tashkent, UTC+5, no daylight saving) -------------------------------------------
const H5 = 5 * 3_600_000;

export function tashkentIso(date: string, time: string): string {
  return `${date}T${time}:00+05:00`;
}

export function tashkentDate(days = 0, now = new Date()): string {
  return new Date(now.getTime() + H5 + days * 86_400_000).toISOString().slice(0, 10);
}

export function tashkentTime(iso: string): string {
  return new Date(new Date(iso).getTime() + H5).toISOString().slice(11, 16);
}

const WEEKDAYS: Record<string, string[]> = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  uz: ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"],
  ru: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"],
};

// Months are written out here for the same reason the weekdays are: Intl has no Uzbek month
// names on the platforms this runs on, and asks for "uz-UZ" come back as "M12", which is not a
// date anybody in Sariosiyo reads.
const MONTHS: Record<string, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  ru: ["янв.", "февр.", "мар.", "апр.", "мая", "июн.", "июл.", "авг.", "сент.", "окт.", "нояб.", "дек."],
};

/** "12-may" in Uzbek, "12 May" in English, "12 мая" in Russian, from a plain YYYY-MM-DD. */
export function dayMonth(day: string, lang: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  const name = (MONTHS[lang] ?? MONTHS.en)[m - 1];
  if (lang === "uz") return uzOut(`${d}-${name}`);
  return `${d} ${name}`;
}

/** "15.12, Tue" in Tashkent time. */
export function tashkentDay(iso: string, lang: string): string {
  const local = new Date(new Date(iso).getTime() + H5);
  const dd = String(local.getUTCDate()).padStart(2, "0");
  const mm = String(local.getUTCMonth() + 1).padStart(2, "0");
  const name = (WEEKDAYS[lang] ?? WEEKDAYS.en)[local.getUTCDay()];
  return `${dd}.${mm}, ${lang === "uz" ? uzOut(name) : name}`;
}

/** 150000 -> "150 000". */
export function som(amount: number): string {
  return String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Region illustrations shipped with the app (Art · UzLeeder Studio). */
export const REGION_ART: Record<string, number> = {
  andijan: require("../../assets/regions/andijan.webp"),
  bukhara: require("../../assets/regions/bukhara.webp"),
  fergana: require("../../assets/regions/fergana.webp"),
  jizzakh: require("../../assets/regions/jizzakh.webp"),
  karakalpakstan: require("../../assets/regions/karakalpakstan.webp"),
  kashkadarya: require("../../assets/regions/kashkadarya.webp"),
  khorezm: require("../../assets/regions/khorezm.webp"),
  namangan: require("../../assets/regions/namangan.webp"),
  navoi: require("../../assets/regions/navoi.webp"),
  samarkand: require("../../assets/regions/samarkand.webp"),
  surkhandarya: require("../../assets/regions/surkhandarya.webp"),
  syrdarya: require("../../assets/regions/syrdarya.webp"),
  "tashkent-city": require("../../assets/regions/tashkent-city.webp"),
  "tashkent-region": require("../../assets/regions/tashkent-region.webp"),
};

/** Region key for a place's region name (Uzbek administrative names and the English city names). */
export function regionKey(region: string | undefined): string | null {
  if (!region) return null;
  const r = region.toLowerCase();
  const pairs: [string, string][] = [
    ["toshkent shahri", "tashkent-city"], ["tashkent city", "tashkent-city"], ["toshkent viloyati", "tashkent-region"],
    ["tashkent region", "tashkent-region"], ["samarqand", "samarkand"], ["samarkand", "samarkand"], ["buxoro", "bukhara"],
    ["bukhara", "bukhara"], ["xorazm", "khorezm"], ["khorezm", "khorezm"], ["fargʻona", "fergana"], ["fergana", "fergana"],
    ["andijon", "andijan"], ["andijan", "andijan"], ["namangan", "namangan"], ["qashqadaryo", "kashkadarya"],
    ["kashkadarya", "kashkadarya"], ["surxondaryo", "surkhandarya"], ["surkhandarya", "surkhandarya"], ["jizzax", "jizzakh"],
    ["jizzakh", "jizzakh"], ["sirdaryo", "syrdarya"], ["syrdarya", "syrdarya"], ["navoiy", "navoi"], ["navoi", "navoi"],
    ["qoraqalpogʻiston", "karakalpakstan"], ["karakalpakstan", "karakalpakstan"],
  ];
  return pairs.find(([name]) => r.startsWith(name))?.[1] ?? null;
}

/** Guide pictures are served by the Yölçi API (/media/guide/...). */
export const mediaUrl = (path: string) => `${API_URL}${path}`;
