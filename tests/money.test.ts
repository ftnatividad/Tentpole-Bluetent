import { describe, expect, it } from "vitest";
import {
  formatPHP,
  formatReceiptAmount,
  lineTotal,
  pesosToCents,
  pesosToCentsRounded,
  suggestGrabPriceCents,
  sumCents,
} from "@/lib/money";

describe("pesosToCents", () => {
  it("converts exact amounts without float error", () => {
    expect(pesosToCents("68.25")).toBe(6825);
    expect(pesosToCents(80)).toBe(8000);
    expect(pesosToCents("80.0")).toBe(8000);
    expect(pesosToCents("0.1")).toBe(10);
    expect(pesosToCents(0.3)).toBe(30);
    expect(pesosToCents("1,234.50")).toBe(123450);
  });
  it("rejects sub-centavo precision and empty input", () => {
    expect(() => pesosToCents("1.005")).toThrow();
    expect(() => pesosToCents("")).toThrow();
  });
  it("rounded variant reports rounding", () => {
    expect(pesosToCentsRounded("73354.185")).toEqual({ cents: 7335419, rounded: true });
    expect(pesosToCentsRounded("39.0")).toEqual({ cents: 3900, rounded: false });
  });
});

describe("totals", () => {
  it("multiplies and sums integer cents", () => {
    expect(lineTotal(19500, 3)).toBe(58500);
    expect(sumCents([8000, 14000, 19500])).toBe(41500);
  });
  it("rejects bad quantities and non-integer cents", () => {
    expect(() => lineTotal(100, 0)).toThrow();
    expect(() => lineTotal(100, 1.5)).toThrow();
    expect(() => sumCents([1.5])).toThrow();
  });
});

describe("formatting", () => {
  it("formats pesos for screen and receipt", () => {
    expect(formatPHP(123450)).toBe("₱1,234.50");
    expect(formatPHP(8000)).toBe("₱80.00");
    expect(formatPHP(-500)).toBe("-₱5.00");
    expect(formatReceiptAmount(65000)).toBe("650.00");
  });
});

describe("suggestGrabPriceCents (admin helper only)", () => {
  it("applies markup and rounds to nearest 5 pesos", () => {
    // 80 * 1.3 = 104 -> 105
    expect(suggestGrabPriceCents(8000, 30)).toBe(10500);
    // 195 * 1.28 = 249.6 -> 250
    expect(suggestGrabPriceCents(19500, "28")).toBe(25000);
    // 102.5 rounds half-up to 105
    expect(suggestGrabPriceCents(10250, 0)).toBe(10500);
  });
});
