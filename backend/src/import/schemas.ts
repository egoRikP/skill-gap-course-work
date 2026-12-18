import { z } from 'zod';
import { Level, LevelSource } from '../generated/prisma/enums.js';
import { ImportError } from './errors.js';

z.config(z.locales.uk());

const key = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Ключ: малі латинські літери, цифри та дефіси');
const text = z.string().trim().min(1);

const catalogItem = z.strictObject({ key, name: text });

// Вкладені списки обов'язкові: вони вважаються повними, тож пропуск поля
// не повинен непомітно означати «очистити список».
export const contentSchema = z.strictObject({
  professions: z.array(catalogItem).default([]),
  skills: z.array(catalogItem).default([]),
  topics: z
    .array(z.strictObject({ key, name: text, skill: key, prerequisites: z.array(key) }))
    .default([]),
  profiles: z
    .array(
      z.strictObject({
        profession: key,
        level: z.enum(Level),
        skills: z.array(z.strictObject({ skill: key, expertWeight: z.number().gt(0).lte(1) })),
        topics: z.array(
          z.strictObject({
            topic: key,
            requiredLevel: z.int().min(1).max(5),
            isBase: z.boolean(),
          }),
        ),
      }),
    )
    .default([]),
});

export const vacanciesSchema = z.strictObject({
  vacancies: z.array(
    z
      .strictObject({
        source: text,
        externalId: text,
        title: text,
        profession: key,
        level: z.enum(Level).nullable(),
        levelSource: z.enum(LevelSource),
        publishedAt: z.iso.date().nullable(),
        skills: z.array(key),
        skillsProcessed: z.boolean(),
      })
      .refine((v) => (v.level === null) === (v.levelSource === 'UNKNOWN'), {
        path: ['level'],
        message: 'level має бути null тоді й лише тоді, коли levelSource = UNKNOWN',
      }),
  ),
});

export type ContentPackage = z.infer<typeof contentSchema>;
export type VacanciesPackage = z.infer<typeof vacanciesSchema>;

export function parsePackage<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  throw new ImportError(
    result.error.issues.map((issue) => ({
      path: formatPath(issue.path),
      message: issue.message,
    })),
  );
}

export function parseJson(source: string): unknown {
  try {
    return JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new ImportError([{ path: '', message: `Некоректний JSON: ${(error as Error).message}` }]);
  }
}

function formatPath(path: PropertyKey[]): string {
  return path.reduce<string>((result, part) => {
    if (typeof part === 'number') return `${result}[${part}]`;
    return result ? `${result}.${String(part)}` : String(part);
  }, '');
}
