-- Create "pass_plans" table
CREATE TABLE "pass_plans" ("user_id" text NOT NULL, "state" jsonb NOT NULL, "updated_at" timestamptz NOT NULL, PRIMARY KEY ("user_id"));
