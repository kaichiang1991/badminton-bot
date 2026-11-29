-- CreateTable
CREATE TABLE "players" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "line_user_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "group_id" TEXT NOT NULL,
    "week" TEXT NOT NULL,
    "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("group_id","week")
);

-- CreateTable
CREATE TABLE "attendances" (
    "group_id" TEXT NOT NULL,
    "week" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    "registered_at" TIMESTAMPTZ(3) NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "attendances_pkey" PRIMARY KEY ("group_id","week","player_id")
);

-- CreateTable
CREATE TABLE "seasons" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "first_week" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "paused_weeks" TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seasons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "season_members" (
    "season_id" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "season_members_pkey" PRIMARY KEY ("season_id","player_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "players_group_id_line_user_id_key" ON "players"("group_id", "line_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "players_unlinked_name_key" ON "players"("group_id", "display_name") WHERE (line_user_id IS NULL);

-- CreateIndex
CREATE INDEX "attendances_player_id_idx" ON "attendances"("player_id");

-- CreateIndex
CREATE INDEX "seasons_group_id_idx" ON "seasons"("group_id");

-- CreateIndex
CREATE INDEX "season_members_player_id_idx" ON "season_members"("player_id");

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_group_id_week_fkey" FOREIGN KEY ("group_id", "week") REFERENCES "sessions"("group_id", "week") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "season_members" ADD CONSTRAINT "season_members_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "season_members" ADD CONSTRAINT "season_members_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
