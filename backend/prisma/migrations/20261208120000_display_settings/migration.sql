-- Per-tournament choice of player-list columns and big-screen player details.
ALTER TABLE "Tournament" ADD COLUMN "displaySettings" JSONB;
