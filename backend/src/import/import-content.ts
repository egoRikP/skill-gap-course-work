import { isDeepStrictEqual } from 'node:util';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { ImportError } from './errors.js';
import {
  contentSchema,
  parsePackage,
  type ContentPackage,
  type Material,
  type Question,
} from './schemas.js';
import { classify, runImport, type ImportCounts } from './transaction.js';
import {
  profileKey,
  sameRequirements,
  sameTopic,
  validateContent,
  type CatalogState,
} from './validate.js';

export type ContentImportResult = Record<keyof ContentPackage, ImportCounts>;

/** Записи, яких немає в пакеті, лишаються без змін. */
export async function importContent(
  prisma: PrismaClient,
  input: unknown,
): Promise<ContentImportResult> {
  const content = parsePackage(contentSchema, input);

  return runImport(prisma, async (tx) => {
    const state = await loadCatalog(tx);
    const issues = validateContent(content, state);
    if (issues.length > 0) throw new ImportError(issues);

    return {
      professions: await saveProfessions(tx, content, state),
      skills: await saveSkills(tx, content, state),
      topics: await saveTopics(tx, content, state),
      profiles: await saveProfiles(tx, content, state),
      questions: await saveQuestions(tx, content, state),
      materials: await saveMaterials(tx, content, state),
    };
  });
}

export async function loadCatalog(tx: Prisma.TransactionClient): Promise<CatalogState> {
  const professions = await tx.profession.findMany();
  const skills = await tx.skill.findMany();
  const topics = await tx.topic.findMany({
    include: { skill: true, prerequisites: { include: { prerequisite: true } } },
  });
  const profiles = await tx.professionProfile.findMany({
    include: {
      profession: true,
      skills: { include: { skill: true } },
      topics: { include: { topic: true } },
    },
  });

  const questions = await tx.question.findMany({
    omit: { id: true, topicId: true },
    include: { topic: true },
  });
  const materials = await tx.learningMaterial.findMany({ include: { topic: true } });

  return {
    professions: new Map(professions.map((p) => [p.key, p.name])),
    skills: new Map(skills.map((s) => [s.key, s.name])),
    topics: new Map(
      topics.map((t) => [
        t.key,
        {
          name: t.name,
          skill: t.skill.key,
          prerequisites: t.prerequisites.map((d) => d.prerequisite.key),
        },
      ]),
    ),
    profiles: new Map(
      profiles.map((p) => [
        profileKey(p.profession.key, p.level),
        {
          status: p.status,
          skills: p.skills.map((s) => ({ skill: s.skill.key, expertWeight: s.expertWeight })),
          topics: p.topics.map((t) => ({
            topic: t.topic.key,
            requiredLevel: t.requiredLevel,
            isBase: t.isBase,
          })),
        },
      ]),
    ),
    questions: new Map(
      questions.map(({ topic, options, ...question }) => [
        question.key,
        { ...question, topic: topic.key, options: options as Question['options'] },
      ]),
    ),
    materials: new Map(
      materials.map(({ key, topic, type, title, body, url }): [string, Material] => [
        key,
        type === 'ARTICLE'
          ? { key, topic: topic.key, type, title, body: body ?? '', source: url }
          : { key, topic: topic.key, type, title, url },
      ]),
    ),
  };
}

function classifyNamed(items: { key: string; name: string }[], current: Map<string, string>) {
  return classify(items, ({ key, name }) => {
    if (!current.has(key)) return 'created';
    return current.get(key) === name ? 'unchanged' : 'updated';
  });
}

async function saveProfessions(
  tx: Prisma.TransactionClient,
  content: ContentPackage,
  state: CatalogState,
) {
  const { created, updated, counts } = classifyNamed(content.professions, state.professions);
  await tx.profession.createMany({ data: created });
  for (const { key, name } of updated) {
    await tx.profession.update({ where: { key }, data: { name } });
  }
  return counts;
}

async function saveSkills(
  tx: Prisma.TransactionClient,
  content: ContentPackage,
  state: CatalogState,
) {
  const { created, updated, counts } = classifyNamed(content.skills, state.skills);
  await tx.skill.createMany({ data: created });
  for (const { key, name } of updated) {
    await tx.skill.update({ where: { key }, data: { name } });
  }
  return counts;
}

async function saveTopics(
  tx: Prisma.TransactionClient,
  content: ContentPackage,
  state: CatalogState,
) {
  const { created, updated, counts } = classify(content.topics, (topic) => {
    const current = state.topics.get(topic.key);
    if (!current) return 'created';
    return sameTopic(current, topic) ? 'unchanged' : 'updated';
  });

  const skillIds = await loadIds(tx.skill.findMany());
  await tx.topic.createMany({
    data: created.map((t) => ({ key: t.key, name: t.name, skillId: skillIds(t.skill) })),
  });
  for (const t of updated) {
    await tx.topic.update({
      where: { key: t.key },
      data: {
        name: t.name,
        skillId: skillIds(t.skill),
        prerequisites: { deleteMany: {} },
      },
    });
  }

  // Після створення всіх тем: передумова може стояти у файлі пізніше.
  const topicIds = await loadIds(tx.topic.findMany());
  await tx.topicDependency.createMany({
    data: [...created, ...updated].flatMap((t) =>
      t.prerequisites.map((prerequisite) => ({
        prerequisiteId: topicIds(prerequisite),
        topicId: topicIds(t.key),
      })),
    ),
  });
  return counts;
}

async function saveProfiles(
  tx: Prisma.TransactionClient,
  content: ContentPackage,
  state: CatalogState,
) {
  const { created, updated, counts } = classify(content.profiles, (profile) => {
    const current = state.profiles.get(profileKey(profile.profession, profile.level));
    if (!current) return 'created';
    return sameRequirements(current, profile) ? 'unchanged' : 'updated';
  });

  const professionIds = await loadIds(tx.profession.findMany());
  const skillIds = await loadIds(tx.skill.findMany());
  const topicIds = await loadIds(tx.topic.findMany());

  for (const profile of [...created, ...updated]) {
    const id = { professionId: professionIds(profile.profession), level: profile.level };
    const requirements = {
      skills: {
        create: profile.skills.map((s) => ({
          skillId: skillIds(s.skill),
          expertWeight: s.expertWeight,
        })),
      },
      topics: {
        create: profile.topics.map((t) => ({
          topicId: topicIds(t.topic),
          requiredLevel: t.requiredLevel,
          isBase: t.isBase,
        })),
      },
    };
    await tx.professionProfile.upsert({
      where: { professionId_level: id },
      create: { ...id, ...requirements },
      update: {
        skills: { deleteMany: {}, ...requirements.skills },
        topics: { deleteMany: {}, ...requirements.topics },
      },
    });
  }
  return counts;
}

async function saveQuestions(
  tx: Prisma.TransactionClient,
  content: ContentPackage,
  state: CatalogState,
) {
  const { created, updated, counts } = classifyContent(content.questions, state.questions);
  const topicIds = await loadIds(tx.topic.findMany());
  const toRow = ({ topic, ...question }: Question) => ({ ...question, topicId: topicIds(topic) });

  await tx.question.createMany({ data: created.map(toRow) });
  for (const question of updated) {
    await tx.question.update({ where: { key: question.key }, data: toRow(question) });
  }
  return counts;
}

async function saveMaterials(
  tx: Prisma.TransactionClient,
  content: ContentPackage,
  state: CatalogState,
) {
  const { created, updated, counts } = classifyContent(content.materials, state.materials);
  const topicIds = await loadIds(tx.topic.findMany());
  const toRow = (material: Material) => ({
    key: material.key,
    topicId: topicIds(material.topic),
    type: material.type,
    title: material.title,
    body: material.type === 'ARTICLE' ? material.body : null,
    url: material.type === 'ARTICLE' ? material.source : material.url,
  });

  await tx.learningMaterial.createMany({ data: created.map(toRow) });
  for (const material of updated) {
    await tx.learningMaterial.update({ where: { key: material.key }, data: toRow(material) });
  }
  return counts;
}

function classifyContent<T extends { key: string }>(items: T[], current: Map<string, T>) {
  return classify(items, (item) => {
    const saved = current.get(item.key);
    if (!saved) return 'created';
    return isDeepStrictEqual(saved, item) ? 'unchanged' : 'updated';
  });
}

async function loadIds(query: Promise<{ key: string; id: number }[]>) {
  const ids = new Map((await query).map(({ key, id }) => [key, id]));
  return (key: string): number => {
    const id = ids.get(key);
    if (id === undefined) throw new Error(`Не знайдено запис із ключем ${key}`);
    return id;
  };
}
