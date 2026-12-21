import type { Property } from "./stays";

export type Search = { from: string; to: string; guests: number };
export type Filters = { staySaved: boolean; stayBudget: boolean; staySort: boolean };
export const defaults: Filters = { staySaved: false, stayBudget: false, staySort: false };

export function stayDate(value: string, lang: string) {
  if (lang === "uz") return Number(value.slice(-2)) + " " + uzMonths[Number(value.slice(5, 7)) - 1].slice(0, 3).toLowerCase();
  return new Date(value + "T00:00:00Z").toLocaleDateString(lang, { day: "numeric", month: "short", timeZone: "UTC" });
}

export const uzMonths = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];

export function after(date: string, days: number) {
  return new Date(Date.parse(date + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);
}

export function matchingHotels<T extends Pick<Property, "id" | "from_price">>(data: readonly T[], ids: string[], filters: Filters) {
  const houses = data.filter(h => (!filters.stayBudget || (h.from_price !== null && h.from_price <= 400000))
    && (!filters.staySaved || ids.includes(h.id)));
  if (filters.staySort) houses.sort((a,b) => (a.from_price ?? Infinity) - (b.from_price ?? Infinity));
  return houses;
}
