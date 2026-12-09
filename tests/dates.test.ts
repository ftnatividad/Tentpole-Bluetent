import { describe, expect, it } from "vitest";
import { addDays, businessDateOf, dayOfWeek, formatDailyNumber, manilaMidnightUtc } from "@/lib/business-date";
import { expectedGrabSettlementDate } from "@/lib/settlement";

describe("businessDateOf (Asia/Manila)", () => {
  it("uses Manila calendar date, not UTC", () => {
    // 2026-12-09 17:30 UTC = 2026-12-10 01:30 Manila
    expect(businessDateOf(new Date("2026-12-09T17:30:00Z"))).toBe("2026-12-10");
    // 2026-12-09 04:00 UTC = 12:00 Manila same day
    expect(businessDateOf(new Date("2026-12-09T04:00:00Z"))).toBe("2026-12-09");
    // 15:59:59 UTC is still 23:59:59 Manila
    expect(businessDateOf(new Date("2026-12-09T15:59:59Z"))).toBe("2026-12-09");
  });
  it("manilaMidnightUtc is 16:00 UTC the previous day", () => {
    expect(manilaMidnightUtc("2026-09-20").toISOString()).toBe("2026-09-19T16:00:00.000Z");
  });
});

describe("date helpers", () => {
  it("day of week and adding days across months/years", () => {
    expect(dayOfWeek("2026-12-07")).toBe(1); // Monday
    expect(dayOfWeek("2026-12-13")).toBe(0); // Sunday
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("rejects invalid dates", () => {
    expect(() => dayOfWeek("2026-02-30")).toThrow();
    expect(() => dayOfWeek("12/09/2026")).toThrow();
  });
  it("formats daily numbers", () => {
    expect(formatDailyNumber(7)).toBe("007");
    expect(formatDailyNumber(123)).toBe("123");
    expect(formatDailyNumber(1000)).toBe("1000");
    expect(() => formatDailyNumber(0)).toThrow();
  });
});

describe("expectedGrabSettlementDate", () => {
  // Week of Mon 2026-12-07 … Sun 2026-12-13; next Monday 2026-12-14
  it.each([
    ["2026-12-07", "2026-12-08"], // Mon -> Tue
    ["2026-12-08", "2026-12-09"], // Tue -> Wed
    ["2026-12-09", "2026-12-10"], // Wed -> Thu
    ["2026-12-10", "2026-12-11"], // Thu -> Fri
    ["2026-12-11", "2026-12-14"], // Fri -> Mon
    ["2026-12-12", "2026-12-14"], // Sat -> Mon
    ["2026-12-13", "2026-12-14"], // Sun -> Mon
  ])("%s settles %s", (sale, settle) => {
    expect(expectedGrabSettlementDate(sale)).toBe(settle);
  });
  it("crosses month boundary", () => {
    expect(expectedGrabSettlementDate("2027-01-29")).toBe("2027-02-01"); // Fri -> Mon
  });
});
