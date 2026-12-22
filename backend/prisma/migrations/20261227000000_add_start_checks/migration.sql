-- CreateEnum
CREATE TYPE "start_check_status" AS ENUM ('ACTIVE', 'COMPLETED');

-- CreateTable
CREATE TABLE "start_checks" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "profile_id" INTEGER NOT NULL,
    "status" "start_check_status" NOT NULL DEFAULT 'ACTIVE',
    "items" JSONB NOT NULL,
    "not_studied" INTEGER[],
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "start_checks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "start_checks_profile_id_idx" ON "start_checks"("profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "start_checks_user_id_profile_id_key" ON "start_checks"("user_id", "profile_id");

-- AddForeignKey
ALTER TABLE "start_checks" ADD CONSTRAINT "start_checks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "start_checks" ADD CONSTRAINT "start_checks_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profession_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Дату завершення має лише завершена перевірка
ALTER TABLE "start_checks"
    ADD CONSTRAINT "start_checks_finished_at_check" CHECK (("status" = 'ACTIVE') = ("finished_at" IS NULL));
