import type { Prisma, PrismaClient } from '../generated/prisma/client.js';

/** Останній підтверджений рівень кожної оціненої теми; невідомі теми відсутні. */
export async function loadConfirmedLevels(
  prisma: PrismaClient | Prisma.TransactionClient,
  userId: number,
): Promise<Map<number, number>> {
  // Активна спроба одна, тому порядок ID збігається з порядком завершення.
  const attempts = await prisma.testAttempt.findMany({
    where: { userId, status: 'COMPLETED' },
    orderBy: { id: 'desc' },
    distinct: ['topicId'],
    select: { topicId: true, level: true },
  });
  return new Map(attempts.map(({ topicId, level }) => [topicId, level!]));
}
