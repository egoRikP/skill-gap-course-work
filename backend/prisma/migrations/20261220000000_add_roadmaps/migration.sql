-- CreateTable
CREATE TABLE "roadmaps" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "profile_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "roadmaps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "roadmaps_user_id_idx" ON "roadmaps"("user_id");

-- CreateIndex
CREATE INDEX "roadmaps_profile_id_idx" ON "roadmaps"("profile_id");

-- AddForeignKey
ALTER TABLE "roadmaps" ADD CONSTRAINT "roadmaps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roadmaps" ADD CONSTRAINT "roadmaps_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profession_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Не більше однієї поточної цілі на користувача
CREATE UNIQUE INDEX "roadmaps_one_current_per_user" ON "roadmaps"("user_id") WHERE "archived_at" IS NULL;
