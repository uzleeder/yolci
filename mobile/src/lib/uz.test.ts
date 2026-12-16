import assert from "node:assert/strict";
import { test } from "node:test";
import { newUzLetters, officialUz } from "./uz.ts";

test("current official letters become the 2027 letters", () => {
  assert.equal(newUzLetters("Oʻzbekiston"), "Özbekiston");
  assert.equal(newUzLetters("Toshkent, choy, gʻisht"), "Toşkent, çoy, ğişt");
  assert.equal(newUzLetters("maʼlumot"), "maʼlumot"); // tutuq stays
});

test("look-alike apostrophes are made official first", () => {
  assert.equal(officialUz("O'zbekiston, ma'lumot"), "Oʻzbekiston, maʼlumot");
  assert.equal(newUzLetters("yo'l"), "yöl");
});

test("foreign words keep their spelling", () => {
  assert.equal(newUzLetters("Cobalt, Wi-Fi, Spark"), "Cobalt, Wi-Fi, Spark");
  assert.equal(newUzLetters("Tashkent"), "Taşkent"); // no c or w: treated as Uzbek
});
