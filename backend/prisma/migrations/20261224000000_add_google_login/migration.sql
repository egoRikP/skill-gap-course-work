-- AlterTable
ALTER TABLE "users" ADD COLUMN     "google_id" TEXT,
ALTER COLUMN "password_hash" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");


-- Акаунт завжди має хоча б один спосіб входу
ALTER TABLE "users" ADD CONSTRAINT "users_login_method_check" CHECK ("password_hash" IS NOT NULL OR "google_id" IS NOT NULL);
