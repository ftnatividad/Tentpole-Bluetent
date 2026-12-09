import { addDays, dayOfWeek } from "./business-date";

/**
 * Grab remittance (DECISIONS.md §2.4):
 * - Mon–Thu sales: remitted the next day (before noon).
 * - Fri, Sat, Sun sales: remitted the following Monday (before noon).
 * Public holidays are ignored; the owner can edit the expected date on an order.
 */
export function expectedGrabSettlementDate(businessDate: string): string {
  const dow = dayOfWeek(businessDate); // 0 Sun … 6 Sat
  switch (dow) {
    case 1: // Mon
    case 2: // Tue
    case 3: // Wed
    case 4: // Thu
      return addDays(businessDate, 1);
    case 5: // Fri
      return addDays(businessDate, 3);
    case 6: // Sat
      return addDays(businessDate, 2);
    default: // Sun
      return addDays(businessDate, 1);
  }
}
