import { strict as assert } from "node:assert";
import { test } from "node:test";
import { brandOf, expired, expiry, luhn, read, spaced } from "./cards.ts";

test("brands are read from the opening digits", () => {
  assert.equal(brandOf("9860 1234 5678 9012"), "humo");
  assert.equal(brandOf("8600123456789012"), "uzcard");
  assert.equal(brandOf("5614000000000000"), "uzcard");
  assert.equal(brandOf("4242424242424242"), "visa");
  assert.equal(brandOf("5555555555554444"), "mastercard");
  assert.equal(brandOf("2200000000000000"), "mir");
  assert.equal(brandOf("1111111111111111"), "other");
});

test("Luhn catches a mistyped international number", () => {
  assert.equal(luhn("4242424242424242"), true);
  assert.equal(luhn("4242424242424243"), false);
  assert.equal(luhn(""), false);
});

test("a reading gives back the brand and the last four, and nothing else", () => {
  const r = read("4242 4242 4242 4242");
  assert.deepEqual(r, { ok: true, brand: "visa", last4: "4242" });
  // Nothing in the result can be used to get the number back.
  assert.deepEqual(Object.keys(r).sort(), ["brand", "last4", "ok"]);
});

test("a short number is short, and a mistyped Visa fails its checksum", () => {
  assert.deepEqual(read("4242 4242"), { ok: false, reason: "short" });
  assert.deepEqual(read("4242424242424243"), { ok: false, reason: "checksum" });
});

test("Humo and Uzcard are not held to a checksum they never promised", () => {
  // A real Humo number need not satisfy Luhn; sixteen digits of the right prefix is the test.
  assert.equal(luhn("9860123456789012"), false);
  assert.equal(read("98601234567890123").ok, false);
  assert.deepEqual(read("9860 1234 5678 9012"), { ok: true, brand: "humo", last4: "9012" });
});

test("the number is shown in fours, as it is printed on the card", () => {
  assert.equal(spaced("8600123456789012"), "8600 1234 5678 9012");
  assert.equal(spaced("86001"), "8600 1");
});

test("an expiry is read as a month and a full year", () => {
  assert.deepEqual(expiry("12/30"), { month: 12, year: 2030 });
  assert.equal(expiry("13/30"), null);
  assert.equal(expiry("1/3"), null);
});

test("a card that has run out is past, in the month it runs out it is not", () => {
  const now = new Date("2026-12-18T00:00:00Z");
  assert.equal(expired(11, 2026, now), true);
  assert.equal(expired(12, 2026, now), false);
  assert.equal(expired(1, 2027, now), false);
});
