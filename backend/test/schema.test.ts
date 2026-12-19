import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE professions, skills RESTART IDENTITY CASCADE`;
});

afterAll(() => prisma.$disconnect());

async function createCatalog() {
  const skill = await prisma.skill.create({ data: { key: 'javascript', name: 'JavaScript' } });
  const basics = await prisma.topic.create({
    data: { key: 'js-basics', name: 'Основи JavaScript', skillId: skill.id },
  });
  const asyncTopic = await prisma.topic.create({
    data: { key: 'js-async', name: 'Асинхронність', skillId: skill.id },
  });
  const profession = await prisma.profession.create({
    data: { key: 'frontend', name: 'Frontend' },
  });
  const profile = await prisma.professionProfile.create({
    data: { professionId: profession.id, level: 'JUNIOR' },
  });
  return { skill, basics, asyncTopic, profession, profile };
}

function vacancyData(professionId: number) {
  return {
    source: 'djinni',
    externalId: '1',
    title: 'Junior Frontend Developer',
    professionId,
    level: 'JUNIOR' as const,
    levelSource: 'EXPLICIT' as const,
    skillsProcessed: true,
  };
}

describe('каталог і вимоги', () => {
  it('записує та читає профіль з вимогами й залежностями', async () => {
    const { skill, basics, asyncTopic, profile } = await createCatalog();
    await prisma.profileSkill.create({
      data: { profileId: profile.id, skillId: skill.id, expertWeight: 0.9 },
    });
    await prisma.profileTopic.createMany({
      data: [
        { profileId: profile.id, topicId: basics.id, requiredLevel: 4 },
        { profileId: profile.id, topicId: asyncTopic.id, requiredLevel: 3 },
      ],
    });
    await prisma.topicDependency.create({
      data: { prerequisiteId: basics.id, topicId: asyncTopic.id },
    });

    const saved = await prisma.professionProfile.findUniqueOrThrow({
      where: { id: profile.id },
      include: { skills: true, topics: { orderBy: { topicId: 'asc' } } },
    });
    expect(saved.status).toBe('DRAFT');
    expect(saved.skills.map((s) => s.expertWeight)).toEqual([0.9]);
    expect(saved.topics.map((t) => t.requiredLevel)).toEqual([4, 3]);

    const topic = await prisma.topic.findUniqueOrThrow({
      where: { key: 'js-async' },
      include: { prerequisites: true, dependents: true },
    });
    expect(topic.prerequisites.map((d) => d.prerequisiteId)).toEqual([basics.id]);
    expect(topic.dependents).toEqual([]);
  });

  it('відхиляє дублікати ключа та профілю', async () => {
    const { profession } = await createCatalog();
    await expect(
      prisma.skill.create({ data: { key: 'javascript', name: 'JS' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      prisma.professionProfile.create({ data: { professionId: profession.id, level: 'JUNIOR' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it.each([0, -0.1, 1.01])('відхиляє експертну вагу %s', async (expertWeight) => {
    const { skill, profile } = await createCatalog();
    await expect(
      prisma.profileSkill.create({
        data: { profileId: profile.id, skillId: skill.id, expertWeight },
      }),
    ).rejects.toThrow('profile_skills_expert_weight_check');
  });

  it.each([0, 6])('відхиляє вимогу рівня %s', async (requiredLevel) => {
    const { basics, profile } = await createCatalog();
    await expect(
      prisma.profileTopic.create({
        data: { profileId: profile.id, topicId: basics.id, requiredLevel },
      }),
    ).rejects.toThrow('profile_topics_required_level_check');
  });

  it('відхиляє залежність теми від самої себе', async () => {
    const { basics } = await createCatalog();
    await expect(
      prisma.topicDependency.create({ data: { prerequisiteId: basics.id, topicId: basics.id } }),
    ).rejects.toThrow('topic_dependencies_no_self_check');
  });

  it('не дозволяє видалити навичку, яку використовує тема', async () => {
    const { skill } = await createCatalog();
    await expect(prisma.skill.delete({ where: { id: skill.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
  });
});

describe('питання й матеріали', () => {
  const question = {
    key: 'q',
    purpose: 'DIAGNOSTIC',
    format: 'SINGLE',
    difficulty: 1,
    prompt: 'Питання',
    options: [],
    correct: ['a'],
    source: 'https://example.com/',
    active: true,
  } as const;
  const material = { key: 'm', title: 'Матеріал', url: 'https://example.com/' };

  it('відхиляє складність поза межами та практику без пояснення', async () => {
    const { basics } = await createCatalog();
    const create = (changes: object) =>
      prisma.question.create({
        data: { ...question, correct: ['a'], options: [], topicId: basics.id, ...changes },
      });
    await expect(create({ difficulty: 6 })).rejects.toThrow('questions_difficulty_check');
    await expect(create({ purpose: 'PRACTICE' })).rejects.toThrow('questions_explanation_check');
  });

  it('вимагає текст для статті й забороняє його для посилання', async () => {
    const { basics } = await createCatalog();
    const create = (data: { type: 'ARTICLE' | 'LINK'; body?: string }) =>
      prisma.learningMaterial.create({ data: { ...material, ...data, topicId: basics.id } });
    await expect(create({ type: 'ARTICLE' })).rejects.toThrow('learning_materials_body_check');
    await expect(create({ type: 'LINK', body: 'Текст' })).rejects.toThrow(
      'learning_materials_body_check',
    );
  });

  it('не дозволяє видалити тему, яка має питання', async () => {
    const { basics } = await createCatalog();
    await prisma.question.create({
      data: { ...question, correct: ['a'], options: [], topicId: basics.id },
    });
    await expect(prisma.topic.delete({ where: { id: basics.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
  });
});

describe('вакансії', () => {
  it('зберігає вакансію з навичками та датою', async () => {
    const { skill, profession } = await createCatalog();
    await prisma.vacancy.create({
      data: {
        ...vacancyData(profession.id),
        publishedAt: new Date('2023-05-10'),
        skills: { create: { skillId: skill.id } },
      },
    });
    const saved = await prisma.vacancy.findUniqueOrThrow({
      where: { source_externalId: { source: 'djinni', externalId: '1' } },
      include: { skills: true },
    });
    expect(saved.publishedAt).toEqual(new Date('2023-05-10'));
    expect(saved.skills).toHaveLength(1);
  });

  it('відхиляє дублікат вакансії та повтор навички', async () => {
    const { skill, profession } = await createCatalog();
    const vacancy = await prisma.vacancy.create({ data: vacancyData(profession.id) });
    await expect(
      prisma.vacancy.create({ data: vacancyData(profession.id) }),
    ).rejects.toMatchObject({ code: 'P2002' });

    const link = { vacancyId: vacancy.id, skillId: skill.id };
    await prisma.vacancySkill.create({ data: link });
    await expect(prisma.vacancySkill.create({ data: link })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('вимагає узгодженості рівня та його походження', async () => {
    const { profession } = await createCatalog();
    const data = vacancyData(profession.id);
    await expect(
      prisma.vacancy.create({ data: { ...data, level: null } }),
    ).rejects.toThrow('vacancies_level_source_check');
    await expect(
      prisma.vacancy.create({ data: { ...data, levelSource: 'UNKNOWN' } }),
    ).rejects.toThrow('vacancies_level_source_check');

    const unknown = await prisma.vacancy.create({
      data: { ...data, level: null, levelSource: 'UNKNOWN' },
    });
    expect(unknown.level).toBeNull();
  });
});
