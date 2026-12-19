import type { Prisma, PrismaClient } from '../generated/prisma/client.js';

const IMPORT_LOCK_ID = 15;

export interface ImportCounts {
  created: number;
  updated: number;
  unchanged: number;
}

/** Одна транзакція на весь пакет; імпорти й публікації профілів виконуються по черзі. */
export function runImport<T>(
  prisma: PrismaClient,
  action: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${IMPORT_LOCK_ID}::bigint)`;
      return action(tx);
    },
    { maxWait: 10_000, timeout: 120_000 },
  );
}

export function classify<T>(
  items: T[],
  status: (item: T) => 'created' | 'updated' | 'unchanged',
): { created: T[]; updated: T[]; counts: ImportCounts } {
  const groups = { created: [] as T[], updated: [] as T[], unchanged: [] as T[] };
  for (const item of items) groups[status(item)].push(item);
  return {
    created: groups.created,
    updated: groups.updated,
    counts: {
      created: groups.created.length,
      updated: groups.updated.length,
      unchanged: groups.unchanged.length,
    },
  };
}
