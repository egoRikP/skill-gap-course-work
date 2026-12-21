import { createUser } from '../auth/users.js';
import { listCareerProfiles, selectGoal } from '../career/goals.js';
import { answerQuestion, startAttempt } from '../diagnostics/attempts.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { generateRoadmap, type RoadmapView } from '../roadmap/roadmaps.js';

const GOAL = { profession: 'frontend', level: 'JUNIOR' } as const;

/**
 * Теми, з яких користувач відповідає, і складність, до якої він відповідає правильно.
 * DOM лишається неоціненою, тож на прикладі видно виконану вимогу, прогалини й невідоме.
 */
const KNOWLEDGE = { 'html-basics': 4, 'css-basics': 1, 'js-basics': 2 };

/**
 * Створює користувача з прикладом Roadmap. Результатів тут немає: питання добирає
 * і рівні визначає звичайна діагностика, а план формує звичайний алгоритм.
 */
export async function createDemoUser(
  prisma: PrismaClient,
  credentials: { email: string; password: string },
): Promise<RoadmapView> {
  const profiles = await listCareerProfiles(prisma);
  if (!profiles.some((p) => p.profession.key === GOAL.profession && p.level === GOAL.level)) {
    throw new Error('Спершу імпортуйте дані й опублікуйте профіль: frontend JUNIOR');
  }
  const user = await createUser(prisma, credentials, 'USER');
  if (!user) throw new Error('Цю електронну пошту вже зареєстровано, дані не змінено');

  await selectGoal(prisma, user.id, GOAL);
  for (const [topic, level] of Object.entries(KNOWLEDGE)) {
    let attempt = await startAttempt(prisma, user.id, topic);
    while (attempt.question) {
      const { id } = attempt.question;
      const { difficulty, correct } = await prisma.question.findUniqueOrThrow({ where: { id } });
      const selected = difficulty <= level ? correct : [];
      attempt = await answerQuestion(prisma, user.id, attempt.id, { questionId: id, selected });
    }
  }
  return generateRoadmap(prisma, user.id);
}
