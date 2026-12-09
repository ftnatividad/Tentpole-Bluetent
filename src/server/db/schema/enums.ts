import { pgEnum } from "drizzle-orm/pg-core";

export const channelEnum = pgEnum("channel", ["store", "grab"]);
export const ingredientKindEnum = pgEnum("ingredient_kind", ["raw", "packaging"]);
export const stdUnitEnum = pgEnum("std_unit", ["g", "mL", "piece"]);
export const aliasSourceEnum = pgEnum("alias_source", ["mapping_csv", "mapping_xlsx", "kyte_lines", "manual"]);
export const purchaseCategoryEnum = pgEnum("purchase_category", ["business", "household"]);
export const purchaseSourceEnum = pgEnum("purchase_source", ["receipt", "wet_market", "legacy_import"]);
export const orderSourceEnum = pgEnum("order_source", ["app", "kyte_import"]);
export const orderStatusEnum = pgEnum("order_status", ["placed", "voided"]);
export const printJobKindEnum = pgEnum("print_job_kind", ["receipt", "reprint", "test"]);
export const printJobStatusEnum = pgEnum("print_job_status", ["queued", "claimed", "done", "failed"]);
