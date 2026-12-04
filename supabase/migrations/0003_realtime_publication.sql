ALTER TABLE "public"."games" REPLICA IDENTITY FULL;
ALTER TABLE "public"."game_groups" REPLICA IDENTITY FULL;
ALTER TABLE "public"."game_players" REPLICA IDENTITY FULL;
ALTER TABLE "public"."group_answers" REPLICA IDENTITY FULL;

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."games";
ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."game_groups";
ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."game_players";
ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."group_answers";
