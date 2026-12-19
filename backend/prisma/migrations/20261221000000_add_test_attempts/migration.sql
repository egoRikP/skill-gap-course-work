-- CreateEnum
CREATE TYPE "attempt_status" AS ENUM ('ACTIVE', 'COMPLETED', 'ABORTED');

-- CreateTable
CREATE TABLE "test_attempts" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "topic_id" INTEGER NOT NULL,
    "status" "attempt_status" NOT NULL DEFAULT 'ACTIVE',
    "level" SMALLINT,
    "items" JSONB NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "test_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "test_attempts_user_id_topic_id_idx" ON "test_attempts"("user_id", "topic_id");

-- CreateIndex
CREATE INDEX "test_attempts_topic_id_idx" ON "test_attempts"("topic_id");

-- AddForeignKey
ALTER TABLE "test_attempts" ADD CONSTRAINT "test_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_attempts" ADD CONSTRAINT "test_attempts_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Не більше однієї активної спроби на користувача
CREATE UNIQUE INDEX "test_attempts_one_active_per_user" ON "test_attempts"("user_id") WHERE "status" = 'ACTIVE';

-- Рівень має лише завершена спроба; дату завершення — будь-яка неактивна
ALTER TABLE "test_attempts"
    ADD CONSTRAINT "test_attempts_level_check" CHECK (("status" = 'COMPLETED') = ("level" IS NOT NULL) AND "level" BETWEEN 0 AND 5),
    ADD CONSTRAINT "test_attempts_finished_at_check" CHECK (("status" = 'ACTIVE') = ("finished_at" IS NULL));
