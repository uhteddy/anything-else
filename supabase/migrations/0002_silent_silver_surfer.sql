CREATE TYPE "public"."game_phase" AS ENUM('LOBBY', 'GROUPING', 'QUESTION_OPEN', 'QUESTION_CLOSED', 'LEADERBOARD', 'FINISHED');--> statement-breakpoint
CREATE TYPE "public"."graded_by" AS ENUM('JEV', 'INSTRUCTOR');--> statement-breakpoint
CREATE TYPE "public"."grading_status" AS ENUM('PENDING', 'GRADED', 'NEEDS_MANUAL');--> statement-breakpoint
CREATE TABLE "game_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"color" text NOT NULL,
	"total_points" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "game_groups_game_color_unique" UNIQUE("game_id","color"),
	CONSTRAINT "game_groups_points_nonnegative" CHECK ("game_groups"."total_points" >= 0)
);
--> statement-breakpoint
ALTER TABLE "game_groups" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "game_players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"group_id" uuid,
	"username" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_players_username_length" CHECK (length(trim("game_players"."username")) BETWEEN 2 AND 24)
);
--> statement-breakpoint
ALTER TABLE "game_players" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pin" text NOT NULL,
	"instructor_id" uuid NOT NULL,
	"question_set_id" uuid,
	"group_size" integer DEFAULT 3 NOT NULL,
	"phase" "game_phase" DEFAULT 'LOBBY' NOT NULL,
	"current_question_index" integer DEFAULT 0 NOT NULL,
	"question_opened_at" timestamp with time zone,
	"question_time_limit_seconds" integer,
	"current_prompt" text,
	"revealed_answer" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "games_pin_six_digits" CHECK ("games"."pin" ~ '^[0-9]{6}$'),
	CONSTRAINT "games_group_size_range" CHECK ("games"."group_size" BETWEEN 2 AND 6),
	CONSTRAINT "games_question_index_nonnegative" CHECK ("games"."current_question_index" >= 0)
);
--> statement-breakpoint
ALTER TABLE "games" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "group_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"question_id" uuid,
	"question_index" integer NOT NULL,
	"group_id" uuid NOT NULL,
	"submitted_by_player_id" uuid NOT NULL,
	"answer_text" text NOT NULL,
	"elapsed_seconds" double precision NOT NULL,
	"grading_status" "grading_status" DEFAULT 'PENDING' NOT NULL,
	"confidence" double precision,
	"accuracy_score" double precision,
	"is_correct" boolean,
	"points" integer DEFAULT 0 NOT NULL,
	"graded_by" "graded_by",
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_answers_one_per_group_question" UNIQUE("game_id","question_index","group_id"),
	CONSTRAINT "group_answers_qindex_nonnegative" CHECK ("group_answers"."question_index" >= 0),
	CONSTRAINT "group_answers_text_nonempty" CHECK (length(trim("group_answers"."answer_text")) > 0),
	CONSTRAINT "group_answers_elapsed_nonnegative" CHECK ("group_answers"."elapsed_seconds" >= 0),
	CONSTRAINT "group_answers_points_nonnegative" CHECK ("group_answers"."points" >= 0)
);
--> statement-breakpoint
ALTER TABLE "group_answers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "question_set" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "questions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "question_set" ALTER COLUMN "instructor_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ALTER COLUMN "question_set_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "question_set" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "time_limit_seconds" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_groups" ADD CONSTRAINT "game_groups_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_group_id_game_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."game_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_instructor_id_instructors_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."instructors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_question_set_id_question_set_id_fk" FOREIGN KEY ("question_set_id") REFERENCES "public"."question_set"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_answers" ADD CONSTRAINT "group_answers_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_answers" ADD CONSTRAINT "group_answers_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_answers" ADD CONSTRAINT "group_answers_group_id_game_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."game_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_answers" ADD CONSTRAINT "group_answers_submitted_by_player_id_game_players_id_fk" FOREIGN KEY ("submitted_by_player_id") REFERENCES "public"."game_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_groups_game_idx" ON "game_groups" USING btree ("game_id");--> statement-breakpoint
CREATE UNIQUE INDEX "game_players_game_username_unique" ON "game_players" USING btree ("game_id",lower("username"));--> statement-breakpoint
CREATE INDEX "game_players_game_group_idx" ON "game_players" USING btree ("game_id","group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "games_active_pin_unique" ON "games" USING btree ("pin") WHERE "games"."phase" <> 'FINISHED';--> statement-breakpoint
CREATE INDEX "games_instructor_idx" ON "games" USING btree ("instructor_id","created_at");--> statement-breakpoint
CREATE INDEX "games_active_question_set_idx" ON "games" USING btree ("question_set_id") WHERE "games"."phase" <> 'FINISHED';--> statement-breakpoint
CREATE INDEX "group_answers_game_q_idx" ON "group_answers" USING btree ("game_id","question_index");--> statement-breakpoint
CREATE INDEX "question_set_instructor_idx" ON "question_set" USING btree ("instructor_id");--> statement-breakpoint
CREATE INDEX "questions_set_idx" ON "questions" USING btree ("question_set_id");--> statement-breakpoint
ALTER TABLE "question_set" ADD CONSTRAINT "question_set_title_nonempty" CHECK (length(trim("question_set"."title")) > 0);--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "question_time_limit_range" CHECK ("questions"."time_limit_seconds" BETWEEN 30 AND 300);--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "question_text_nonempty" CHECK (length(trim("questions"."question")) > 0);--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "question_answer_nonempty" CHECK (length(trim("questions"."correct_answer")) > 0);--> statement-breakpoint
CREATE POLICY "question_set_instructor_select" ON "question_set" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("question_set"."instructor_id" = (select auth.uid()) AND coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student');--> statement-breakpoint
CREATE POLICY "question_set_instructor_insert" ON "question_set" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ("question_set"."instructor_id" = (select auth.uid()) AND coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student');--> statement-breakpoint
CREATE POLICY "question_set_instructor_update" ON "question_set" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ("question_set"."instructor_id" = (select auth.uid()) AND coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student') WITH CHECK ("question_set"."instructor_id" = (select auth.uid()) AND coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student');--> statement-breakpoint
CREATE POLICY "question_set_instructor_delete" ON "question_set" AS PERMISSIVE FOR DELETE TO "authenticated" USING ("question_set"."instructor_id" = (select auth.uid()) AND coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student');--> statement-breakpoint
CREATE POLICY "questions_instructor_all" ON "questions" AS PERMISSIVE FOR ALL TO "authenticated" USING (coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student' AND EXISTS (SELECT 1 FROM question_set qs WHERE qs.id = "questions"."question_set_id" AND qs.instructor_id = (select auth.uid()))) WITH CHECK (coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student' AND EXISTS (SELECT 1 FROM question_set qs WHERE qs.id = "questions"."question_set_id" AND qs.instructor_id = (select auth.uid())));--> statement-breakpoint
CREATE POLICY "game_groups_select_actor" ON "game_groups" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((select auth.jwt() ->> 'actor') = 'student' AND "game_groups"."game_id" = ((select auth.jwt() ->> 'game_id'))::uuid) OR (coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student' AND EXISTS (SELECT 1 FROM games g WHERE g.id = "game_groups"."game_id" AND g.instructor_id = (select auth.uid()))));--> statement-breakpoint
CREATE POLICY "game_players_select_actor" ON "game_players" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((select auth.jwt() ->> 'actor') = 'student' AND "game_players"."game_id" = ((select auth.jwt() ->> 'game_id'))::uuid) OR (coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student' AND EXISTS (SELECT 1 FROM games g WHERE g.id = "game_players"."game_id" AND g.instructor_id = (select auth.uid()))));--> statement-breakpoint
CREATE POLICY "games_select_actor" ON "games" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student' AND "games"."instructor_id" = (select auth.uid())) OR ((select auth.jwt() ->> 'actor') = 'student' AND "games"."id" = ((select auth.jwt() ->> 'game_id'))::uuid));--> statement-breakpoint
CREATE POLICY "group_answers_select_actor" ON "group_answers" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((select auth.jwt() ->> 'actor') = 'student' AND "group_answers"."game_id" = ((select auth.jwt() ->> 'game_id'))::uuid) OR (coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student' AND EXISTS (SELECT 1 FROM games g WHERE g.id = "group_answers"."game_id" AND g.instructor_id = (select auth.uid()))));--> statement-breakpoint
ALTER POLICY "instructors_can_view_self" ON "instructors" TO authenticated USING ("instructors"."id" = (select auth.uid()) AND coalesce((select auth.jwt() ->> 'actor'), 'instructor') <> 'student');--> statement-breakpoint
DROP TYPE "public"."gameState";