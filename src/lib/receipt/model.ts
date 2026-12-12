import type { Cents } from "../money";
import type { Channel } from "../pricing";

/** Store orders: optional Dine-in / Take-out tick on the POS. */
export type ServiceType = "dine_in" | "take_out";
export const SERVICE_LABEL: Record<ServiceType, string> = { dine_in: "Dine-in", take_out: "Take-out" };

/** Everything a receipt shows. Built from an order (or a test sample); rendered by layout32 for every print target. */
export interface ReceiptModel {
  /** Address/contact lines under the logo (setting 'receipt.header'). */
  header: string[];
  footer: string[];
  showLogo: boolean;
  channel: Channel;
  /** 'GF-12345' for Grab orders. */
  grabRef: string | null;
  /** Store orders only, optional: printed big where Grab orders show the GF- number. */
  service: ServiceType | null;
  /** '007' */
  orderNumber: string;
  /** Manila local date/time strings, already formatted: '2026-12-09', '13:05'. */
  date: string;
  time: string;
  /** Pre-order pick-up time, Manila 'HH:MM', if any. */
  pickupTime: string | null;
  lines: { qty: number; name: string; lineTotalCents: Cents }[];
  totalCents: Cents;
  isReprint: boolean;
  isTest: boolean;
}
