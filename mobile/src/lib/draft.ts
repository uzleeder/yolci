/**
 * The ride a driver is composing, held while they walk the four screens of the chain.
 *
 * The design publishes a ride across four screens with a back arrow on each, so the answers have
 * to outlive the screen that collected them. Route params would mean threading a dozen fields
 * through every link and losing them on a back press; a tiny store keeps the chain behaving the
 * way its arrows promise.
 *
 * It is deliberately not persisted. A half-written ride restored days later, with a date now in
 * the past, is worse than an empty form -- and the server already has `publish: false` for a
 * draft somebody meant to keep.
 */
import { useSyncExternalStore } from "react";
import { tashkentDate } from "@/lib/taxi";

export interface TripDraft {
  origin: string;
  destination: string;
  pickupPointId: string | null;
  pickupNote: string;
  date: string;
  time: string;
  seats: number;
  womenSeats: number;
  price: string;
  note: string;
}

const empty = (): TripDraft => ({
  origin: "",
  destination: "",
  pickupPointId: null,
  pickupNote: "",
  date: tashkentDate(1),
  time: "08:00",
  seats: 4,
  womenSeats: 0,
  price: "",
  note: "",
});

let draft: TripDraft = empty();
const listeners = new Set<() => void>();

function tell() {
  for (const l of listeners) l();
}

/** Start a new ride. Called when the chain is entered from anywhere but its own back arrow. */
export function startDraft(origin: string) {
  draft = { ...empty(), origin };
  tell();
}

export function setDraft(patch: Partial<TripDraft>) {
  draft = { ...draft, ...patch };
  if (draft.womenSeats > draft.seats) draft.womenSeats = draft.seats;
  tell();
}

export function useDraft(): TripDraft {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => draft,
    () => draft,
  );
}

/** What the ride would bring in if every seat sold. Not a promise, and the screens say so. */
export function potentialTotal(d: TripDraft): number {
  return (Number(d.price) || 0) * d.seats;
}
