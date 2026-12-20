import { findReadinessIssues } from '../content/readiness.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { Level, ProfileStatus } from '../generated/prisma/enums.js';
import { loadCatalog } from '../import/import-content.js';
import { profileKey } from '../import/validate.js';
import { sampleWhere } from '../market/profile-weights.js';

export interface AdminProfile {
  profession: { key: string; name: string };
  level: Level;
  status: ProfileStatus;
  publishedAt: Date | null;
  /** N: зафіксоване під час публікації, а для Draft — за поточними вакансіями. */
  sampleSize: number;
  /** Причини, через які Draft ще не можна опублікувати; для інших станів порожні. */
  issues: string[];
}

export function listProfiles(prisma: PrismaClient): Promise<AdminProfile[]> {
  return prisma.$transaction(
    async (tx) => {
      const catalog = await loadCatalog(tx);
      const rows = await tx.professionProfile.findMany({
        select: {
          level: true,
          status: true,
          publishedAt: true,
          sampleSize: true,
          profession: { select: { key: true, name: true } },
        },
        orderBy: [{ professionId: 'asc' }, { level: 'asc' }],
      });

      const profiles: AdminProfile[] = [];
      for (const row of rows) {
        const target = { profession: row.profession.key, level: row.level };
        const isDraft = row.status === 'DRAFT';
        profiles.push({
          ...row,
          sampleSize:
            row.sampleSize ??
            (await tx.vacancy.count({ where: { ...sampleWhere(target), skillsProcessed: true } })),
          issues: isDraft
            ? findReadinessIssues(profileKey(target.profession, target.level), catalog)
            : [],
        });
      }
      return profiles;
    },
    // Список і причини мають описувати той самий стан каталогу.
    { isolationLevel: 'RepeatableRead' },
  );
}
