import { Level, LevelSource, QuestionFormat, QuestionPurpose } from '../generated/prisma/enums.js';
import { toIssues, z } from '../validation.js';
import { ImportError } from './errors.js';

const key = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Ключ: малі латинські літери, цифри та дефіси');
const text = z.string().trim().min(1);

const catalogItem = z.strictObject({ key, name: text });

const url = z.url({ protocol: /^https$/ });

/** Питання банку. Ключі `correct` для DIAGNOSTIC не можна передавати клієнту. */
export const questionSchema = z
  .strictObject({
    key,
    topic: key,
    purpose: z.enum(QuestionPurpose),
    format: z.enum(QuestionFormat),
    difficulty: z.int().min(1).max(5),
    prompt: text,
    options: z.array(z.strictObject({ key, text })).min(2),
    correct: z.array(key).min(1),
    explanation: text.nullable(),
    source: url,
    active: z.boolean(),
  })
  .check(({ value: question, issues }) => {
    const report = (path: string, message: string) =>
      issues.push({ code: 'custom', input: question, path: [path], message });
    const options = new Set(question.options.map((option) => option.key));
    const correct = new Set(question.correct);

    if (options.size < question.options.length) report('options', 'Ключі варіантів повторюються');
    if (new Set(question.options.map((option) => option.text)).size < question.options.length) {
      report('options', 'Тексти варіантів повторюються');
    }
    if (correct.size < question.correct.length) {
      report('correct', 'Правильні відповіді повторюються');
    }
    if (question.correct.some((item) => !options.has(item))) {
      report('correct', 'Правильної відповіді немає серед варіантів');
    }
    if (question.format === 'SINGLE' ? correct.size !== 1 : correct.size < 2) {
      report('correct', 'SINGLE має одну правильну відповідь, MULTIPLE — щонайменше дві');
    }
    if (correct.size >= options.size) report('correct', 'Потрібен хоча б один хибний варіант');
    if (question.purpose === 'PRACTICE' && question.explanation === null) {
      report('explanation', 'Практичне питання потребує пояснення');
    }
  });

/** Матеріал теми: власна коротка стаття або зовнішнє посилання. */
export const materialSchema = z.discriminatedUnion('type', [
  z.strictObject({
    key,
    topic: key,
    type: z.literal('ARTICLE'),
    title: text,
    body: text,
    source: url,
  }),
  z.strictObject({ key, topic: key, type: z.literal('LINK'), title: text, url }),
]);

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
  questions: z.array(questionSchema).default([]),
  materials: z.array(materialSchema).default([]),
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

export type Question = z.infer<typeof questionSchema>;
export type Material = z.infer<typeof materialSchema>;
export type ContentPackage = z.infer<typeof contentSchema>;
export type VacanciesPackage = z.infer<typeof vacanciesSchema>;

export function parsePackage<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  throw new ImportError(toIssues(result.error));
}

export function parseJson(source: string): unknown {
  try {
    return JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new ImportError([{ path: '', message: `Некоректний JSON: ${(error as Error).message}` }]);
  }
}
