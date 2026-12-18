import type { PrismaClient } from '../generated/prisma/client.js';
import { ImportError } from './errors.js';
import { parsePackage, vacanciesSchema, type VacanciesPackage } from './schemas.js';
import { classify, runImport, type ImportCounts } from './transaction.js';
import { sameSet, validateVacancies } from './validate.js';

type VacancyInput = VacanciesPackage['vacancies'][number];

const BATCH_SIZE = 1000;

/** Вакансії, яких немає в пакеті, лишаються без змін. */
export async function importVacancies(
  prisma: PrismaClient,
  input: unknown,
): Promise<{ vacancies: ImportCounts }> {
  const data = parsePackage(vacanciesSchema, input);

  return runImport(prisma, async (tx) => {
    const professionIds = new Map((await tx.profession.findMany()).map((p) => [p.key, p.id]));
    const skills = await tx.skill.findMany();
    const skillIds = new Map(skills.map((s) => [s.key, s.id]));
    const skillKeys = new Map(skills.map((s) => [s.id, s.key]));

    const issues = validateVacancies(data, {
      professions: new Set(professionIds.keys()),
      skills: new Set(skillIds.keys()),
    });
    if (issues.length > 0) throw new ImportError(issues);

    const existing = await tx.vacancy.findMany({
      where: { source: { in: [...new Set(data.vacancies.map((v) => v.source))] } },
      include: { skills: true },
    });
    const existingByKey = new Map(existing.map((v) => [vacancyKey(v), v]));

    const toRow = (v: VacancyInput) => ({
      source: v.source,
      externalId: v.externalId,
      title: v.title,
      professionId: professionIds.get(v.profession)!,
      level: v.level,
      levelSource: v.levelSource,
      publishedAt: v.publishedAt ? new Date(v.publishedAt) : null,
      skillsProcessed: v.skillsProcessed,
    });

    const { created, updated, counts } = classify(data.vacancies, (vacancy) => {
      const current = existingByKey.get(vacancyKey(vacancy));
      if (!current) return 'created';
      const row = toRow(vacancy);
      const same =
        current.title === row.title &&
        current.professionId === row.professionId &&
        current.level === row.level &&
        current.levelSource === row.levelSource &&
        current.publishedAt?.getTime() === row.publishedAt?.getTime() &&
        current.skillsProcessed === row.skillsProcessed &&
        sameSet(
          current.skills.map((s) => skillKeys.get(s.skillId)!),
          vacancy.skills,
        );
      return same ? 'unchanged' : 'updated';
    });

    const toSkillRows = (vacancy: VacancyInput) =>
      vacancy.skills.map((skill) => ({ skillId: skillIds.get(skill)! }));

    for (let i = 0; i < created.length; i += BATCH_SIZE) {
      const batch = created.slice(i, i + BATCH_SIZE);
      const rows = await tx.vacancy.createManyAndReturn({
        data: batch.map(toRow),
        select: { id: true, source: true, externalId: true },
      });
      const ids = new Map(rows.map((row) => [vacancyKey(row), row.id]));
      await tx.vacancySkill.createMany({
        data: batch.flatMap((vacancy) => {
          const vacancyId = ids.get(vacancyKey(vacancy))!;
          return toSkillRows(vacancy).map((row) => ({ vacancyId, ...row }));
        }),
      });
    }
    for (const vacancy of updated) {
      await tx.vacancy.update({
        where: {
          source_externalId: { source: vacancy.source, externalId: vacancy.externalId },
        },
        data: {
          ...toRow(vacancy),
          skills: { deleteMany: {}, create: toSkillRows(vacancy) },
        },
      });
    }
    return { vacancies: counts };
  });
}

function vacancyKey(v: { source: string; externalId: string }): string {
  return JSON.stringify([v.source, v.externalId]);
}
