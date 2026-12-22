-- Create "theory_quizzes" table
CREATE TABLE "theory_quizzes" ("id" text NOT NULL, "user_id" text NOT NULL, "topic" text NOT NULL, "questions" jsonb NOT NULL, "answers" jsonb NOT NULL, "score" bigint NOT NULL DEFAULT 0, "started_at" timestamptz NOT NULL, "finished_at" timestamptz NULL, PRIMARY KEY ("id"));
-- Create index "theoryquiz_user_id_topic_started_at" to table: "theory_quizzes"
CREATE INDEX "theoryquiz_user_id_topic_started_at" ON "theory_quizzes" ("user_id", "topic", "started_at");
