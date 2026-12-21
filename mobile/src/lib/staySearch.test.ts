import { strict as assert } from "node:assert";
import { test } from "node:test";
import { after, defaults, matchingHotels, stayDate } from "./staySearch.ts";

const hotels = [
  { id: "a", from_price: null },
  { id: "b", from_price: 400000 },
  { id: "c", from_price: 420000 },
  { id: "d", from_price: 350000 },
];

test("arrival and departure dates cross months, leap days and years", () => {
  assert.equal(after("2028-02-28", 1), "2028-02-29");
  assert.equal(after("2026-12-31", 14), "2027-01-14");
  assert.equal(after("2027-03-01", -1), "2027-02-28");
});

test("Uzbek labels use month names even on devices without Uzbek locale data", () => {
  assert.equal(stayDate("2026-12-19", "uz"), "19 dek");
  assert.equal(stayDate("2026-01-01", "uz"), "1 yan");
});

test("saved and budget filters intersect and skip unavailable rooms", () => {
  assert.deepEqual(matchingHotels(hotels, ["a", "b", "c"], { ...defaults, staySaved: true, stayBudget: true }), [hotels[1]]);
});

test("sorting puts unavailable rooms last without changing the original order", () => {
  assert.deepEqual(matchingHotels(hotels, [], { ...defaults, staySort: true }).map(h => h.id), ["d", "b", "c", "a"]);
  assert.deepEqual(matchingHotels(hotels, [], defaults).map(h => h.id), ["a", "b", "c", "d"]);
});
