import { describe, expect, it } from 'vitest';
import type { Question } from '../import/schemas.js';
import type { CatalogState } from '../import/validate.js';
import { findReadinessIssues } from './readiness.js';

const KEY = 'frontend/JUNIOR';

function question(topic: string, purpose: Question['purpose'], difficulty: number, n: number) {
  return {
    key: `${topic}-${purpose}-${difficulty}-${n}`,
    topic,
    purpose,
    difficulty,
    active: true,
  } as Question;
}

/** Готовий профіль із двох тем: a → b. */
function readyState(): CatalogState {
  const questions = ['a', 'b'].flatMap((topic) => [
    ...[1, 2, 3, 4, 5].flatMap((d) => [1, 2, 3].map((n) => question(topic, 'DIAGNOSTIC', d, n))),
    ...[1, 2].map((n) => question(topic, 'PRACTICE', 2, n)),
  ]);
  return {
    professions: new Map([['frontend', 'Frontend']]),
    skills: new Map([
      ['html', 'HTML'],
      ['css', 'CSS'],
    ]),
    topics: new Map([
      ['a', { name: 'A', skill: 'html', prerequisites: [] }],
      ['b', { name: 'B', skill: 'css', prerequisites: ['a'] }],
    ]),
    profiles: new Map([
      [
        KEY,
        {
          status: 'DRAFT',
          skills: [
            { skill: 'html', expertWeight: 0.9 },
            { skill: 'css', expertWeight: 0.9 },
          ],
          topics: [
            { topic: 'a', requiredLevel: 2, isBase: true },
            { topic: 'b', requiredLevel: 2, isBase: false },
          ],
        },
      ],
    ]),
    questions: new Map(questions.map((q) => [q.key, q])),
    materials: new Map(
      ['a', 'b'].map((topic) => [
        topic,
        { key: topic, topic, type: 'LINK', title: topic, url: 'https://example.com/' },
      ]),
    ),
  };
}

const issuesAfter = (change: (state: CatalogState) => void) => {
  const state = readyState();
  change(state);
  return findReadinessIssues(KEY, state);
};

describe('findReadinessIssues', () => {
  it('не має зауважень до готового профілю', () => {
    expect(issuesAfter(() => {})).toEqual([]);
  });

  it.each<[string, (state: CatalogState) => void, string[]]>([
    ['невідомий профіль', (s) => s.profiles.clear(), ['не знайдено']],
    ['повторна публікація', (s) => (s.profiles.get(KEY)!.status = 'PUBLISHED'), ['PUBLISHED']],
    ['архівований профіль', (s) => (s.profiles.get(KEY)!.status = 'ARCHIVED'), ['ARCHIVED']],
    [
      'порожні вимоги',
      (s) => Object.assign(s.profiles.get(KEY)!, { skills: [], topics: [] }),
      ['Немає вимог', 'Немає обов'],
    ],
    ['без базових тем', (s) => (s.profiles.get(KEY)!.topics[0]!.isBase = false), ['Немає базових']],
    [
      'незамкнені передумови й навичка без теми',
      (s) => s.profiles.get(KEY)!.topics.shift(),
      ['Немає базових', '"html" не має жодної теми', 'передумова "a"'],
    ],
    ['навичка теми поза профілем', (s) => s.profiles.get(KEY)!.skills.pop(), ['навички "css"']],
    ['цикл', (s) => s.topics.get('a')!.prerequisites.push('b'), ['a → b → a']],
    [
      'вимкнене питання',
      (s) => (s.questions.get('a-DIAGNOSTIC-4-1')!.active = false),
      ['складності 4 — 2 з 3'],
    ],
    ['бракує практики', (s) => s.questions.delete('b-PRACTICE-2-1'), ['практичні питання — 1 з 2']],
    ['немає матеріалу', (s) => s.materials.delete('b'), ['матеріали — 0 з 1']],
  ])('пояснює: %s', (_name, change, expected) => {
    const issues = issuesAfter(change);
    expect(issues).toHaveLength(expected.length);
    expected.forEach((part, i) => expect(issues[i]).toContain(part));
  });
});
