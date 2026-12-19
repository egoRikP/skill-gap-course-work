-- AlterTable
ALTER TABLE "profession_profiles" ADD COLUMN     "published_at" TIMESTAMPTZ(3),
ADD COLUMN     "sample_from" DATE,
ADD COLUMN     "sample_size" INTEGER,
ADD COLUMN     "sample_sources" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "sample_to" DATE;

-- AlterTable
ALTER TABLE "profile_skills" ADD COLUMN     "market_share" DOUBLE PRECISION,
ADD COLUMN     "weight" DOUBLE PRECISION;

-- CHECK-обмеження
ALTER TABLE "profile_skills" ADD CONSTRAINT "profile_skills_market_share_check"
    CHECK ("market_share" BETWEEN 0 AND 1);

ALTER TABLE "profile_skills" ADD CONSTRAINT "profile_skills_weight_check"
    CHECK ("weight" > 0 AND "weight" <= 1);

ALTER TABLE "profession_profiles" ADD CONSTRAINT "profession_profiles_publication_check"
    CHECK ("status" = 'DRAFT' OR ("published_at" IS NOT NULL AND "sample_size" IS NOT NULL));
