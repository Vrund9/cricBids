-- A team's planned price range for a shortlisted player
ALTER TABLE "ShortlistEntry" ADD COLUMN "minPrice" INTEGER,
ADD COLUMN "maxPrice" INTEGER;
