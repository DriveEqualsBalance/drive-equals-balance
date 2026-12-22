-- Create "theory_attempts" table
CREATE TABLE "theory_attempts" ("id" text NOT NULL, "user_id" text NOT NULL, "questions" jsonb NOT NULL, "answers" jsonb NOT NULL, "flags" jsonb NOT NULL, "started_at" timestamptz NOT NULL, "deadline" timestamptz NOT NULL, "finished_at" timestamptz NULL, "score" bigint NOT NULL DEFAULT 0, "topic_scores" jsonb NULL, PRIMARY KEY ("id"));
-- Create index "theoryattempt_user_id_finished_at" to table: "theory_attempts"
CREATE INDEX "theoryattempt_user_id_finished_at" ON "theory_attempts" ("user_id", "finished_at");
-- Create "theory_questions" table
CREATE TABLE "theory_questions" ("id" text NOT NULL, "topic" text NOT NULL, "prompt" text NOT NULL, "options" jsonb NOT NULL, "explain" text NOT NULL, "source" text NOT NULL, "sign" text NOT NULL DEFAULT '', "alt" text NOT NULL DEFAULT '', "updated_at" timestamptz NOT NULL, PRIMARY KEY ("id"));
