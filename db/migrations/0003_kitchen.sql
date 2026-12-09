CREATE TABLE "kitchen_component" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kitchen_progress" (
	"order_id" uuid NOT NULL,
	"key" text NOT NULL,
	"done" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kitchen_progress_order_id_key_pk" PRIMARY KEY("order_id","key"),
	CONSTRAINT "kp_done_nonneg" CHECK ("kitchen_progress"."done" >= 0)
);
--> statement-breakpoint
CREATE TABLE "variant_kitchen_component" (
	"variant_id" text NOT NULL,
	"component_id" text NOT NULL,
	"qty" integer NOT NULL,
	CONSTRAINT "variant_kitchen_component_variant_id_component_id_pk" PRIMARY KEY("variant_id","component_id"),
	CONSTRAINT "vkc_qty_positive" CHECK ("variant_kitchen_component"."qty" > 0)
);
--> statement-breakpoint
ALTER TABLE "kitchen_progress" ADD CONSTRAINT "kitchen_progress_order_id_sales_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."sales_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_kitchen_component" ADD CONSTRAINT "variant_kitchen_component_variant_id_variant_product_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."variant"("product_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_kitchen_component" ADD CONSTRAINT "variant_kitchen_component_component_id_kitchen_component_id_fk" FOREIGN KEY ("component_id") REFERENCES "public"."kitchen_component"("id") ON DELETE no action ON UPDATE no action;