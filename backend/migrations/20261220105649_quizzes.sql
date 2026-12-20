-- Create "quiz_attempts" table
CREATE TABLE "quiz_attempts" ("id" text NOT NULL, "user_id" text NOT NULL, "scope" text NOT NULL, "questions" jsonb NOT NULL, "answers" jsonb NOT NULL, "score" bigint NOT NULL DEFAULT 0, "created_at" timestamptz NOT NULL, "finished_at" timestamptz NULL, PRIMARY KEY ("id"));
-- Create index "quizattempt_user_id_scope" to table: "quiz_attempts"
CREATE INDEX "quizattempt_user_id_scope" ON "quiz_attempts" ("user_id", "scope");
-- Create "quiz_questions" table
CREATE TABLE "quiz_questions" ("id" text NOT NULL, "areas" jsonb NOT NULL, "prompt" text NOT NULL, "options" jsonb NOT NULL, "explain" text NOT NULL, "source" text NOT NULL, "updated_at" timestamptz NOT NULL, PRIMARY KEY ("id"));
