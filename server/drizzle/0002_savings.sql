CREATE TABLE "savings_boxes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"emoji" text DEFAULT '' NOT NULL,
	"goal_cents" integer,
	"sort" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "savings_boxes_goal_nonneg" CHECK ("savings_boxes"."goal_cents" is null or "savings_boxes"."goal_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "savings_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"box_id" uuid NOT NULL,
	"balance_cents" integer NOT NULL,
	"recorded_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "savings_snapshots_box_day" UNIQUE("box_id","recorded_on"),
	CONSTRAINT "savings_snapshots_balance_nonneg" CHECK ("savings_snapshots"."balance_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "savings_snapshots" ADD CONSTRAINT "savings_snapshots_box_id_savings_boxes_id_fk" FOREIGN KEY ("box_id") REFERENCES "public"."savings_boxes"("id") ON DELETE cascade ON UPDATE no action;