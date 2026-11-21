CREATE TABLE "statement_payments" (
	"payment_method_id" uuid NOT NULL,
	"month" text NOT NULL,
	"paid_at" timestamp with time zone NOT NULL,
	"paid_cents" integer NOT NULL,
	"carryover_transaction_id" uuid,
	CONSTRAINT "statement_payments_payment_method_id_month_pk" PRIMARY KEY("payment_method_id","month"),
	CONSTRAINT "statement_payments_paid_nonneg" CHECK ("statement_payments"."paid_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "settings" DROP CONSTRAINT "settings_theme";--> statement-breakpoint
UPDATE "settings" SET "theme" = 'pimenta' WHERE "theme" = 'musgo';--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "carryover" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "statement_payments" ADD CONSTRAINT "statement_payments_payment_method_id_payment_methods_id_fk" FOREIGN KEY ("payment_method_id") REFERENCES "public"."payment_methods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statement_payments" ADD CONSTRAINT "statement_payments_carryover_transaction_id_transactions_id_fk" FOREIGN KEY ("carryover_transaction_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_theme" CHECK ("settings"."theme" in ('leite','pimenta','neon86','system'));