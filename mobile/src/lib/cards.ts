/**
 * Reading a card without keeping it.
 *
 * Everything here runs on the phone and nothing it is given leaves the phone. From the digits
 * someone types it works out the brand and the last four, which is all Yölçi stores and all it is
 * allowed to store (docs/taxi-pilot-spec.md, section 15: never store raw card information). There
 * is no function here that returns the number, and none that sends anything anywhere.
 *
 * Checking is deliberately shallow. Visa, Mastercard and Mir carry a Luhn check digit, so a typo
 * can be caught before anyone is told their card is saved. Humo and Uzcard do not use Luhn
 * consistently, and refusing a real card because of a checksum it never promised would be worse
 * than accepting a typo: for those, sixteen digits of the right prefix is the whole test.
 */
export type CardBrand = "humo" | "uzcard" | "visa" | "mastercard" | "mir" | "other";

export const BRANDS: Record<CardBrand, string> = {
  humo: "HUMO",
  uzcard: "UZCARD",
  visa: "VISA",
  mastercard: "Mastercard",
  mir: "MIR",
  other: "—",
};

/** Which network a number belongs to, from its opening digits. */
export function brandOf(digits: string): CardBrand {
  const n = digits.replace(/\D/g, "");
  if (/^9860/.test(n)) return "humo";
  if (/^(8600|5614|6262)/.test(n)) return "uzcard";
  if (/^4/.test(n)) return "visa";
  if (/^220[0-4]/.test(n)) return "mir";
  if (/^(5[1-5]|2[2-7])/.test(n)) return "mastercard";
  return "other";
}

/** Humo and Uzcard are the local networks; they do not promise a Luhn check digit. */
const LOCAL: CardBrand[] = ["humo", "uzcard"];

export function luhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return false;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return digits.length > 0 && sum % 10 === 0;
}

/** Groups of four, as the number is printed on the card. */
export function spaced(digits: string): string {
  return digits
    .replace(/\D/g, "")
    .slice(0, 19)
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

export type CardReading =
  | { ok: true; brand: CardBrand; last4: string }
  | { ok: false; reason: "short" | "checksum" };

/**
 * What may be kept about a number: its brand and its last four. The number itself is read and
 * dropped; the caller gets no way to recover it from what comes back.
 */
export function read(input: string): CardReading {
  const n = input.replace(/\D/g, "");
  const brand = brandOf(n);
  if (n.length < 16 || n.length > 19 || (LOCAL.includes(brand) && n.length !== 16)) return { ok: false, reason: "short" };
  if (!LOCAL.includes(brand) && !luhn(n)) return { ok: false, reason: "checksum" };
  return { ok: true, brand, last4: n.slice(-4) };
}

/** MM/YY as typed, into the month and the four-digit year the server wants. */
export function expiry(input: string): { month: number; year: number } | null {
  const n = input.replace(/\D/g, "");
  if (n.length !== 4) return null;
  const month = Number(n.slice(0, 2));
  const year = 2000 + Number(n.slice(2));
  if (month < 1 || month > 12) return null;
  return { month, year };
}

/** Has a card with this expiry already run out, as of `now`? */
export function expired(month: number, year: number, now: Date): boolean {
  return year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1);
}
