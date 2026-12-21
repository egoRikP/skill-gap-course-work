-- AlterTable
ALTER TABLE "users" ADD COLUMN     "google_email" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "users_google_email_key" ON "users"("google_email");

-- Акаунти без пароля створено через Google, тому їхня пошта — пошта Google.
-- Для решти підключених вона стане відомою після наступного входу через Google.
UPDATE "users" SET "google_email" = "email" WHERE "google_id" IS NOT NULL AND "password_hash" IS NULL;
