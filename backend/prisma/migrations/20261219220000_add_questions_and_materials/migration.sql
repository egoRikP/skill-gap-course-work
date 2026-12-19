-- CreateEnum
CREATE TYPE "question_purpose" AS ENUM ('DIAGNOSTIC', 'PRACTICE');

-- CreateEnum
CREATE TYPE "question_format" AS ENUM ('SINGLE', 'MULTIPLE');

-- CreateEnum
CREATE TYPE "material_type" AS ENUM ('ARTICLE', 'LINK');

-- CreateTable
CREATE TABLE "questions" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "topic_id" INTEGER NOT NULL,
    "purpose" "question_purpose" NOT NULL,
    "format" "question_format" NOT NULL,
    "difficulty" SMALLINT NOT NULL,
    "prompt" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "correct" TEXT[],
    "explanation" TEXT,
    "source" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_materials" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "topic_id" INTEGER NOT NULL,
    "type" "material_type" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "url" TEXT NOT NULL,

    CONSTRAINT "learning_materials_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "questions_key_key" ON "questions"("key");

-- CreateIndex
CREATE INDEX "questions_topic_id_purpose_difficulty_idx" ON "questions"("topic_id", "purpose", "difficulty");

-- CreateIndex
CREATE UNIQUE INDEX "learning_materials_key_key" ON "learning_materials"("key");

-- CreateIndex
CREATE INDEX "learning_materials_topic_id_idx" ON "learning_materials"("topic_id");

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK-обмеження
ALTER TABLE "questions" ADD CONSTRAINT "questions_difficulty_check"
    CHECK ("difficulty" BETWEEN 1 AND 5);

ALTER TABLE "questions" ADD CONSTRAINT "questions_explanation_check"
    CHECK ("purpose" <> 'PRACTICE' OR "explanation" IS NOT NULL);

ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_body_check"
    CHECK (("body" IS NOT NULL) = ("type" = 'ARTICLE'));
