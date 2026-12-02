-- Ensure existing databases with multiple active games per instructor migrate cleanly
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY instructor_id ORDER BY created_at DESC) AS rn
  FROM "public"."games"
  WHERE phase <> 'FINISHED'
)
UPDATE "public"."games"
SET phase = 'FINISHED', finished_at = COALESCE(finished_at, NOW())
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);
--> statement-breakpoint
CREATE UNIQUE INDEX "games_one_active_per_instructor" ON "games" USING btree ("instructor_id") WHERE "games"."phase" <> 'FINISHED';
