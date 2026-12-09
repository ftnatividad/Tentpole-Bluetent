import { customType, index, integer, jsonb, pgTable, serial, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { printJobKindEnum, printJobStatusEnum } from "./enums";
import { salesOrder } from "./sales";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/** Every print goes through this queue; a print agent claims and delivers jobs (DECISIONS §1a). */
export const printJob = pgTable(
  "print_job",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id").references(() => salesOrder.id),
    kind: printJobKindEnum("kind").notNull(),
    payload: bytea("payload").notNull(), // ESC/POS bytes
    previewText: text("preview_text").notNull(),
    status: printJobStatusEnum("status").notNull().default("queued"),
    target: text("target"), // e.g. 'ble:JP58H-UB'
    attempts: integer("attempts").notNull().default(0),
    claimedBy: text("claimed_by"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    printedAt: timestamp("printed_at", { withTimezone: true }),
  },
  (t) => [index("print_job_status_idx").on(t.status, t.createdAt)],
);

/** Key/value settings: passcode hashes, receipt header/footer, business hours. */
export const setting = pgTable("setting", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** What the seed/importers changed or skipped (never silently fix data). */
export const importLog = pgTable(
  "import_log",
  {
    id: serial("id").primaryKey(),
    runId: text("run_id").notNull(),
    source: text("source").notNull(),
    rowRef: text("row_ref"),
    action: text("action").notNull(),
    message: text("message").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("import_log_run_idx").on(t.runId)],
);
