CREATE TYPE "public"."debt_direction" AS ENUM('owed_by_me', 'owed_to_me');--> statement-breakpoint
CREATE TABLE "debts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"direction" "debt_direction" DEFAULT 'owed_by_me' NOT NULL,
	"person_or_lender" text NOT NULL,
	"principal_minor" bigint NOT NULL,
	"paid_minor" bigint DEFAULT 0 NOT NULL,
	"due_date" date,
	"account_id" uuid,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "debt_principal_positive" CHECK ("debts"."principal_minor" > 0),
	CONSTRAINT "debt_paid_non_negative" CHECK ("debts"."paid_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "debts" ADD CONSTRAINT "debts_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;