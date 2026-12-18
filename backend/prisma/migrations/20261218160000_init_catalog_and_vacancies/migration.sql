-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "level" AS ENUM ('TRAINEE', 'JUNIOR');

-- CreateEnum
CREATE TYPE "profile_status" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "level_source" AS ENUM ('EXPLICIT', 'INFERRED', 'UNKNOWN');

-- CreateTable
CREATE TABLE "professions" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "professions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profession_profiles" (
    "id" SERIAL NOT NULL,
    "profession_id" INTEGER NOT NULL,
    "level" "level" NOT NULL,
    "status" "profile_status" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "profession_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skills" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "topics" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "skill_id" INTEGER NOT NULL,

    CONSTRAINT "topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profile_skills" (
    "profile_id" INTEGER NOT NULL,
    "skill_id" INTEGER NOT NULL,
    "expert_weight" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "profile_skills_pkey" PRIMARY KEY ("profile_id","skill_id")
);

-- CreateTable
CREATE TABLE "profile_topics" (
    "profile_id" INTEGER NOT NULL,
    "topic_id" INTEGER NOT NULL,
    "required_level" SMALLINT NOT NULL,

    CONSTRAINT "profile_topics_pkey" PRIMARY KEY ("profile_id","topic_id")
);

-- CreateTable
CREATE TABLE "topic_dependencies" (
    "prerequisite_id" INTEGER NOT NULL,
    "topic_id" INTEGER NOT NULL,

    CONSTRAINT "topic_dependencies_pkey" PRIMARY KEY ("prerequisite_id","topic_id")
);

-- CreateTable
CREATE TABLE "vacancies" (
    "id" SERIAL NOT NULL,
    "source" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "profession_id" INTEGER NOT NULL,
    "level" "level",
    "level_source" "level_source" NOT NULL,
    "published_at" DATE,
    "skills_processed" BOOLEAN NOT NULL,

    CONSTRAINT "vacancies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vacancy_skills" (
    "vacancy_id" INTEGER NOT NULL,
    "skill_id" INTEGER NOT NULL,

    CONSTRAINT "vacancy_skills_pkey" PRIMARY KEY ("vacancy_id","skill_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "professions_key_key" ON "professions"("key");

-- CreateIndex
CREATE UNIQUE INDEX "profession_profiles_profession_id_level_key" ON "profession_profiles"("profession_id", "level");

-- CreateIndex
CREATE UNIQUE INDEX "skills_key_key" ON "skills"("key");

-- CreateIndex
CREATE UNIQUE INDEX "topics_key_key" ON "topics"("key");

-- CreateIndex
CREATE INDEX "topics_skill_id_idx" ON "topics"("skill_id");

-- CreateIndex
CREATE INDEX "profile_skills_skill_id_idx" ON "profile_skills"("skill_id");

-- CreateIndex
CREATE INDEX "profile_topics_topic_id_idx" ON "profile_topics"("topic_id");

-- CreateIndex
CREATE INDEX "topic_dependencies_topic_id_idx" ON "topic_dependencies"("topic_id");

-- CreateIndex
CREATE INDEX "vacancies_profession_id_level_idx" ON "vacancies"("profession_id", "level");

-- CreateIndex
CREATE UNIQUE INDEX "vacancies_source_external_id_key" ON "vacancies"("source", "external_id");

-- CreateIndex
CREATE INDEX "vacancy_skills_skill_id_idx" ON "vacancy_skills"("skill_id");

-- AddForeignKey
ALTER TABLE "profession_profiles" ADD CONSTRAINT "profession_profiles_profession_id_fkey" FOREIGN KEY ("profession_id") REFERENCES "professions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topics" ADD CONSTRAINT "topics_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_skills" ADD CONSTRAINT "profile_skills_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profession_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_skills" ADD CONSTRAINT "profile_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_topics" ADD CONSTRAINT "profile_topics_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profession_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_topics" ADD CONSTRAINT "profile_topics_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_dependencies" ADD CONSTRAINT "topic_dependencies_prerequisite_id_fkey" FOREIGN KEY ("prerequisite_id") REFERENCES "topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_dependencies" ADD CONSTRAINT "topic_dependencies_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_profession_id_fkey" FOREIGN KEY ("profession_id") REFERENCES "professions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vacancy_skills" ADD CONSTRAINT "vacancy_skills_vacancy_id_fkey" FOREIGN KEY ("vacancy_id") REFERENCES "vacancies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vacancy_skills" ADD CONSTRAINT "vacancy_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Обмеження, яких не описує Prisma schema
ALTER TABLE "profile_skills" ADD CONSTRAINT "profile_skills_expert_weight_check"
    CHECK ("expert_weight" > 0 AND "expert_weight" <= 1);

ALTER TABLE "profile_topics" ADD CONSTRAINT "profile_topics_required_level_check"
    CHECK ("required_level" BETWEEN 1 AND 5);

ALTER TABLE "topic_dependencies" ADD CONSTRAINT "topic_dependencies_no_self_check"
    CHECK ("prerequisite_id" <> "topic_id");

ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_level_source_check"
    CHECK (("level" IS NULL) = ("level_source" = 'UNKNOWN'));
