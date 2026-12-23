import { describe, expect, it } from "vitest";
import { som, tashkentDate, tashkentDay, tashkentIso, tashkentTime } from "./taxi";

describe("taxi helpers", () => {
  it("builds Tashkent times with the +05:00 offset", () => {
    expect(tashkentIso("2026-12-15", "09:30")).toBe("2026-12-15T09:30:00+05:00");
  });

  it("reads dates and times in Tashkent, whatever the browser's zone", () => {
    const iso = "2026-12-14T20:30:00Z"; // 01:30 on the 15th in Tashkent
    expect(tashkentTime(iso)).toBe("01:30");
    expect(tashkentDay(iso, "en")).toBe("15.12, Tue");
    expect(tashkentDay(iso, "uz")).toBe("15.12, Seşanba"); // the 2027 letters, as the page shows them
    expect(tashkentDay(iso, "ru")).toBe("15.12, Tue"); // a language the panel dropped falls back
    expect(tashkentDate(0, new Date(iso))).toBe("2026-12-15");
    expect(tashkentDate(1, new Date(iso))).toBe("2026-12-16");
  });

  it("groups soʻm by thousands", () => {
    expect(som(1500000)).toBe("1 500 000");
    expect(som(950)).toBe("950");
  });
});
