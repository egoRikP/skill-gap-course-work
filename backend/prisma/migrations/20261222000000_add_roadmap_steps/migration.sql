-- CreateEnum
CREATE TYPE "roadmap_step_type" AS ENUM ('DIAGNOSTIC', 'LEARNING');

-- CreateEnum
CREATE TYPE "roadmap_step_status" AS ENUM ('PENDING', 'COMPLETED');

-- AlterTable
ALTER TABLE "roadmaps" ADD COLUMN     "completed_at" TIMESTAMPTZ(3),
ADD COLUMN     "generated_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "roadmap_steps" (
    "id" SERIAL NOT NULL,
    "roadmap_id" INTEGER NOT NULL,
    "topic_id" INTEGER NOT NULL,
    "type" "roadmap_step_type" NOT NULL,
    "status" "roadmap_step_status" NOT NULL DEFAULT 'PENDING',
    "target_level" SMALLINT NOT NULL,
    "priority" DOUBLE PRECISION NOT NULL,
    "position" INTEGER,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "roadmap_steps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "roadmap_steps_topic_id_idx" ON "roadmap_steps"("topic_id");

-- CreateIndex
CREATE UNIQUE INDEX "roadmap_steps_roadmap_id_topic_id_key" ON "roadmap_steps"("roadmap_id", "topic_id");

-- AddForeignKey
ALTER TABLE "roadmap_steps" ADD CONSTRAINT "roadmap_steps_roadmap_id_fkey" FOREIGN KEY ("roadmap_id") REFERENCES "roadmaps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roadmap_steps" ADD CONSTRAINT "roadmap_steps_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Завершеним може бути лише сформований план
ALTER TABLE "roadmaps"
    ADD CONSTRAINT "roadmaps_completed_at_check" CHECK ("completed_at" IS NULL OR "generated_at" IS NOT NULL);

-- Незавершений крок має місце в плані, завершений — дату
ALTER TABLE "roadmap_steps"
    ADD CONSTRAINT "roadmap_steps_target_level_check" CHECK ("target_level" BETWEEN 1 AND 5),
    ADD CONSTRAINT "roadmap_steps_position_check" CHECK (("status" = 'PENDING') = ("position" IS NOT NULL) AND "position" >= 1),
    ADD CONSTRAINT "roadmap_steps_completed_at_check" CHECK (("status" = 'COMPLETED') = ("completed_at" IS NOT NULL));
