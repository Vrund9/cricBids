-- Team owner logins created by the organiser, and each team's private shortlist of target players.
ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "TeamOwner" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamOwner_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ShortlistEntry" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShortlistEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TeamOwner_userId_idx" ON "TeamOwner"("userId");
CREATE UNIQUE INDEX "TeamOwner_teamId_userId_key" ON "TeamOwner"("teamId", "userId");
CREATE UNIQUE INDEX "ShortlistEntry_teamId_playerId_key" ON "ShortlistEntry"("teamId", "playerId");

ALTER TABLE "TeamOwner" ADD CONSTRAINT "TeamOwner_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamOwner" ADD CONSTRAINT "TeamOwner_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShortlistEntry" ADD CONSTRAINT "ShortlistEntry_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShortlistEntry" ADD CONSTRAINT "ShortlistEntry_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
