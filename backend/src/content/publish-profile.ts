import type { PrismaClient } from '../generated/prisma/client.js';
import type { Level } from '../generated/prisma/enums.js';
import { loadCatalog } from '../import/import-content.js';
import { runImport } from '../import/transaction.js';
import { profileKey } from '../import/validate.js';
import {
  calculateProfileWeights,
  loadSampleScope,
  type SampleScope,
} from '../market/profile-weights.js';
import type { SkillWeight } from '../market/skill-weights.js';
import { findReadinessIssues } from './readiness.js';

/** Профіль не готовий і лишився без змін; issues містить усі причини. */
export class PublishError extends Error {
  constructor(readonly issues: string[]) {
    super('Профіль не опубліковано');
    this.name = 'PublishError';
  }
}

export interface PublishedProfile extends SampleScope {
  sampleSize: number;
  weights: SkillWeight[];
}

/** Перевіряє готовність Draft-профілю й фіксує ваги D, E, W та параметри вибірки. */
export function publishProfile(
  prisma: PrismaClient,
  target: { profession: string; level: Level },
): Promise<PublishedProfile> {
  // Спільне з імпортом блокування: каталог не зміниться між перевіркою та публікацією.
  return runImport(prisma, async (tx) => {
    const issues = findReadinessIssues(
      profileKey(target.profession, target.level),
      await loadCatalog(tx),
    );
    if (issues.length > 0) throw new PublishError(issues);

    const { sampleSize, weights } = await calculateProfileWeights(tx, target);
    const scope = await loadSampleScope(tx, target);

    const { id } = await tx.professionProfile.findFirstOrThrow({
      where: { profession: { key: target.profession }, level: target.level },
      select: { id: true },
    });
    for (const { skill, marketShare, weight } of weights) {
      await tx.profileSkill.updateMany({
        where: { profileId: id, skill: { key: skill } },
        data: { marketShare, weight },
      });
    }
    await tx.professionProfile.update({
      where: { id },
      data: {
        status: 'PUBLISHED',
        publishedAt: new Date(),
        sampleSize,
        sampleSources: scope.sources,
        sampleFrom: scope.from,
        sampleTo: scope.to,
      },
    });
    return { sampleSize, weights, ...scope };
  });
}
