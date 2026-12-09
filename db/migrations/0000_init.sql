CREATE TYPE "public"."alias_source" AS ENUM('mapping_csv', 'mapping_xlsx', 'kyte_lines', 'manual');--> statement-breakpoint
CREATE TYPE "public"."channel" AS ENUM('store', 'grab');--> statement-breakpoint
CREATE TYPE "public"."ingredient_kind" AS ENUM('raw', 'packaging');--> statement-breakpoint
CREATE TYPE "public"."order_source" AS ENUM('app', 'kyte_import');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('placed', 'voided');--> statement-breakpoint
CREATE TYPE "public"."print_job_kind" AS ENUM('receipt', 'reprint', 'test');--> statement-breakpoint
CREATE TYPE "public"."print_job_status" AS ENUM('queued', 'claimed', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."purchase_category" AS ENUM('business', 'household');--> statement-breakpoint
CREATE TYPE "public"."purchase_source" AS ENUM('receipt', 'wet_market', 'legacy_import');--> statement-breakpoint
CREATE TYPE "public"."std_unit" AS ENUM('g', 'mL', 'piece');--> statement-breakpoint
CREATE TABLE "category" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "menu_item" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category_id" text NOT NULL,
	"photo_path" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_alias" (
	"alias_norm" text PRIMARY KEY NOT NULL,
	"alias_raw" text NOT NULL,
	"variant_id" text NOT NULL,
	"source" "alias_source" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "variant" (
	"product_id" text PRIMARY KEY NOT NULL,
	"menu_item_id" text NOT NULL,
	"option_label" text,
	"display_name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"grab_available" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "variant_price" (
	"id" serial PRIMARY KEY NOT NULL,
	"variant_id" text NOT NULL,
	"channel" "channel" NOT NULL,
	"price_cents" integer NOT NULL,
	"net_cents" integer,
	"effective_from" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "variant_price_nonneg" CHECK ("variant_price"."price_cents" >= 0 AND ("variant_price"."net_cents" IS NULL OR "variant_price"."net_cents" >= 0)),
	CONSTRAINT "variant_price_net_grab_only" CHECK ("variant_price"."net_cents" IS NULL OR "variant_price"."channel" = 'grab')
);
--> statement-breakpoint
CREATE TABLE "bom_line" (
	"id" serial PRIMARY KEY NOT NULL,
	"variant_id" text NOT NULL,
	"ingredient_id" text,
	"sub_recipe_id" text,
	"qty_per_serving" numeric(14, 4),
	"multiplier" integer DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "bom_line_one_ref" CHECK (num_nonnulls("bom_line"."ingredient_id", "bom_line"."sub_recipe_id") = 1),
	CONSTRAINT "bom_line_multiplier_pos" CHECK ("bom_line"."multiplier" >= 1)
);
--> statement-breakpoint
CREATE TABLE "ingredient" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" "ingredient_kind" NOT NULL,
	"std_unit" "std_unit" NOT NULL,
	"edible_yield_pct" numeric(6, 4),
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "ingredient_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "ingredient_cost_override" (
	"id" serial PRIMARY KEY NOT NULL,
	"ingredient_id" text NOT NULL,
	"unit_cost" numeric(14, 6) NOT NULL,
	"effective_from" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "merchant" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "merchant_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "merchant_alias" (
	"alias_norm" text PRIMARY KEY NOT NULL,
	"merchant_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_id" text,
	"purchased_on" date NOT NULL,
	"merchant_id" integer,
	"description" text NOT NULL,
	"sku_id" text,
	"ingredient_id" text,
	"pack_cost_cents" integer NOT NULL,
	"packs" numeric(12, 3) NOT NULL,
	"total_cents" integer NOT NULL,
	"category" "purchase_category",
	"used_for" text,
	"source" "purchase_source" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_legacy_id_unique" UNIQUE("legacy_id"),
	CONSTRAINT "purchase_category_required" CHECK ("purchase"."category" IS NOT NULL OR "purchase"."source" = 'legacy_import'),
	CONSTRAINT "purchase_amounts_nonneg" CHECK ("purchase"."pack_cost_cents" >= 0 AND "purchase"."total_cents" >= 0 AND "purchase"."packs" > 0)
);
--> statement-breakpoint
CREATE TABLE "sku" (
	"id" text PRIMARY KEY NOT NULL,
	"ingredient_id" text NOT NULL,
	"name" text NOT NULL,
	"brand" text,
	"pack_qty" numeric(14, 4),
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sub_recipe" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"yield_unit" "std_unit" NOT NULL,
	"batch_yield" numeric(14, 4),
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "sub_recipe_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "sub_recipe_line" (
	"id" serial PRIMARY KEY NOT NULL,
	"sub_recipe_id" text NOT NULL,
	"ingredient_id" text,
	"child_sub_recipe_id" text,
	"qty" numeric(14, 4),
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "sub_recipe_line_one_ref" CHECK (num_nonnulls("sub_recipe_line"."ingredient_id", "sub_recipe_line"."child_sub_recipe_id") = 1),
	CONSTRAINT "sub_recipe_line_not_self" CHECK ("sub_recipe_line"."child_sub_recipe_id" IS NULL OR "sub_recipe_line"."child_sub_recipe_id" <> "sub_recipe_line"."sub_recipe_id")
);
--> statement-breakpoint
CREATE TABLE "daily_counter" (
	"business_date" date PRIMARY KEY NOT NULL,
	"last_number" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_order" (
	"id" uuid PRIMARY KEY NOT NULL,
	"source" "order_source" DEFAULT 'app' NOT NULL,
	"business_date" date NOT NULL,
	"daily_number" integer,
	"legacy_number" text,
	"legacy_status" text,
	"channel" "channel" NOT NULL,
	"grab_ref" text,
	"status" "order_status" DEFAULT 'placed' NOT NULL,
	"void_reason" text,
	"voided_at" timestamp with time zone,
	"pickup_at" timestamp with time zone,
	"subtotal_cents" integer NOT NULL,
	"expected_settlement_date" date,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_order_grab_ref" CHECK ("sales_order"."channel" <> 'grab' OR "sales_order"."source" <> 'app' OR "sales_order"."grab_ref" ~ '^GF-[0-9]{1,12}$'),
	CONSTRAINT "sales_order_store_no_ref" CHECK ("sales_order"."channel" = 'grab' OR "sales_order"."grab_ref" IS NULL),
	CONSTRAINT "sales_order_app_number" CHECK ("sales_order"."source" <> 'app' OR "sales_order"."daily_number" IS NOT NULL),
	CONSTRAINT "sales_order_void" CHECK (("sales_order"."status" = 'voided') = ("sales_order"."voided_at" IS NOT NULL) AND ("sales_order"."status" <> 'voided' OR length(trim(coalesce("sales_order"."void_reason", ''))) > 0)),
	CONSTRAINT "sales_order_subtotal_nonneg" CHECK ("sales_order"."subtotal_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sales_order_line" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"variant_id" text,
	"raw_name" text,
	"qty" integer NOT NULL,
	"unit_price_cents" integer,
	"net_unit_price_cents" integer,
	"line_total_cents" integer,
	"note" text,
	CONSTRAINT "sales_order_line_qty_pos" CHECK ("sales_order_line"."qty" > 0),
	CONSTRAINT "sales_order_line_has_item" CHECK ("sales_order_line"."variant_id" IS NOT NULL OR "sales_order_line"."raw_name" IS NOT NULL),
	CONSTRAINT "sales_order_line_price_consistent" CHECK ("sales_order_line"."unit_price_cents" IS NULL OR "sales_order_line"."line_total_cents" = "sales_order_line"."unit_price_cents" * "sales_order_line"."qty")
);
--> statement-breakpoint
CREATE TABLE "import_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"run_id" text NOT NULL,
	"source" text NOT NULL,
	"row_ref" text,
	"action" text NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "print_job" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid,
	"kind" "print_job_kind" NOT NULL,
	"payload" "bytea" NOT NULL,
	"preview_text" text NOT NULL,
	"status" "print_job_status" DEFAULT 'queued' NOT NULL,
	"target" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"claimed_by" text,
	"claimed_at" timestamp with time zone,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"printed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "menu_item" ADD CONSTRAINT "menu_item_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_alias" ADD CONSTRAINT "product_alias_variant_id_variant_product_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."variant"("product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant" ADD CONSTRAINT "variant_menu_item_id_menu_item_id_fk" FOREIGN KEY ("menu_item_id") REFERENCES "public"."menu_item"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_price" ADD CONSTRAINT "variant_price_variant_id_variant_product_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."variant"("product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom_line" ADD CONSTRAINT "bom_line_variant_id_variant_product_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."variant"("product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom_line" ADD CONSTRAINT "bom_line_ingredient_id_ingredient_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredient"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom_line" ADD CONSTRAINT "bom_line_sub_recipe_id_sub_recipe_id_fk" FOREIGN KEY ("sub_recipe_id") REFERENCES "public"."sub_recipe"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredient_cost_override" ADD CONSTRAINT "ingredient_cost_override_ingredient_id_ingredient_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredient"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_alias" ADD CONSTRAINT "merchant_alias_merchant_id_merchant_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_merchant_id_merchant_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_sku_id_sku_id_fk" FOREIGN KEY ("sku_id") REFERENCES "public"."sku"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_ingredient_id_ingredient_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredient"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sku" ADD CONSTRAINT "sku_ingredient_id_ingredient_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredient"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sub_recipe_line" ADD CONSTRAINT "sub_recipe_line_sub_recipe_id_sub_recipe_id_fk" FOREIGN KEY ("sub_recipe_id") REFERENCES "public"."sub_recipe"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sub_recipe_line" ADD CONSTRAINT "sub_recipe_line_ingredient_id_ingredient_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredient"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sub_recipe_line" ADD CONSTRAINT "sub_recipe_line_child_sub_recipe_id_sub_recipe_id_fk" FOREIGN KEY ("child_sub_recipe_id") REFERENCES "public"."sub_recipe"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_line" ADD CONSTRAINT "sales_order_line_order_id_sales_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."sales_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_line" ADD CONSTRAINT "sales_order_line_variant_id_variant_product_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."variant"("product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_order_id_sales_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."sales_order"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "variant_menu_item_idx" ON "variant" USING btree ("menu_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "variant_price_unique" ON "variant_price" USING btree ("variant_id","channel","effective_from");--> statement-breakpoint
CREATE INDEX "bom_line_variant_idx" ON "bom_line" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "ingredient_cost_override_idx" ON "ingredient_cost_override" USING btree ("ingredient_id","effective_from");--> statement-breakpoint
CREATE INDEX "purchase_date_idx" ON "purchase" USING btree ("purchased_on");--> statement-breakpoint
CREATE INDEX "purchase_ingredient_idx" ON "purchase" USING btree ("ingredient_id");--> statement-breakpoint
CREATE INDEX "sku_ingredient_idx" ON "sku" USING btree ("ingredient_id");--> statement-breakpoint
CREATE INDEX "sub_recipe_line_recipe_idx" ON "sub_recipe_line" USING btree ("sub_recipe_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sales_order_daily_number_unique" ON "sales_order" USING btree ("business_date","daily_number") WHERE "sales_order"."source" = 'app';--> statement-breakpoint
CREATE UNIQUE INDEX "sales_order_legacy_number_unique" ON "sales_order" USING btree ("legacy_number") WHERE "sales_order"."legacy_number" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "sales_order_business_date_idx" ON "sales_order" USING btree ("business_date");--> statement-breakpoint
CREATE UNIQUE INDEX "sales_order_line_unique" ON "sales_order_line" USING btree ("order_id","line_no");--> statement-breakpoint
CREATE INDEX "sales_order_line_variant_idx" ON "sales_order_line" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "import_log_run_idx" ON "import_log" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "print_job_status_idx" ON "print_job" USING btree ("status","created_at");