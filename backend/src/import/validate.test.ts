import { describe, expect, it } from 'vitest';
import type { ProfileStatus } from '../generated/prisma/enums.js';
import type { ContentPackage, VacanciesPackage } from './schemas.js';
import { findCycle, validateContent, validateVacancies, type CatalogState } from './validate.js';

const emptyState = (): CatalogState => ({
  professions: new Map(),
  skills: new Map(),
  topics: new Map(),
  profiles: new Map(),
});

function catalog(status: ProfileStatus): CatalogState {
  return {
    professions: new Map([['frontend', 'Frontend']]),
    skills: new Map([
      ['js', 'JavaScript'],
      ['html', 'HTML'],
    ]),
    topics: new Map([
      ['basics', { name: 'Основи', skill: 'js', prerequisites: [] }],
      ['async', { name: 'Асинхронність', skill: 'js', prerequisites: ['basics'] }],
      ['forms', { name: 'Форми', skill: 'html', prerequisites: [] }],
    ]),
    profiles: new Map([
      [
        'frontend/JUNIOR',
        {
          status,
          skills: [{ skill: 'js', expertWeight: 0.9 }],
          topics: [
            { topic: 'basics', requiredLevel: 4, isBase: true },
            { topic: 'async', requiredLevel: 3, isBase: false },
          ],
        },
      ],
    ]),
  };
}

const pack = (changes: Partial<ContentPackage>): ContentPackage => ({
  professions: [],
  skills: [],
  topics: [],
  profiles: [],
  ...changes,
});

const juniorProfile = (): ContentPackage['profiles'][number] => ({
  profession: 'frontend',
  level: 'JUNIOR',
  skills: [{ skill: 'js', expertWeight: 0.9 }],
  topics: [
    { topic: 'async', requiredLevel: 3, isBase: false },
    { topic: 'basics', requiredLevel: 4, isBase: true },
  ],
});

const paths = (content: ContentPackage, state: CatalogState) =>
  validateContent(content, state).map((issue) => issue.path);

describe('validateContent: посилання та дублікати', () => {
  it('приймає посилання на записи, які вже є в БД', () => {
    const topics = [{ key: 'dom', name: 'DOM', skill: 'js', prerequisites: ['basics'] }];
    expect(validateContent(pack({ topics }), catalog('DRAFT'))).toEqual([]);
  });

  it('знаходить невідомі посилання', () => {
    const content = pack({
      topics: [{ key: 'a', name: 'A', skill: 'x', prerequisites: ['y'] }],
      profiles: [juniorProfile()],
    });
    expect(paths(content, emptyState())).toEqual([
      'topics[0].skill',
      'topics[0].prerequisites[0]',
      'profiles[0].profession',
      'profiles[0].skills[0].skill',
      'profiles[0].topics[0].topic',
      'profiles[0].topics[1].topic',
    ]);
  });

  it('знаходить дублікати записів і вкладених елементів', () => {
    const content = pack({
      skills: [
        { key: 'css', name: 'CSS' },
        { key: 'css', name: 'CSS 3' },
      ],
      topics: [{ key: 'dom', name: 'DOM', skill: 'js', prerequisites: ['basics', 'basics'] }],
    });
    expect(paths(content, catalog('DRAFT'))).toEqual([
      'skills[1].key',
      'topics[0].prerequisites[1]',
    ]);
  });

  it('обмежує кількість базових тем чотирма', () => {
    const keys = ['a', 'b', 'c', 'd', 'e'];
    const content = pack({
      topics: keys.map((key) => ({ key, name: key, skill: 'js', prerequisites: [] })),
      profiles: [
        {
          ...juniorProfile(),
          topics: keys.map((topic) => ({ topic, requiredLevel: 1, isBase: true })),
        },
      ],
    });
    expect(paths(content, catalog('DRAFT'))).toEqual(['profiles[0].topics']);
  });
});

describe('validateContent: цикли', () => {
  it('враховує залежності, які вже є в БД', () => {
    const topics = [{ key: 'basics', name: 'Основи', skill: 'js', prerequisites: ['async'] }];
    const issues = validateContent(pack({ topics }), catalog('DRAFT'));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('Цикл залежностей');
  });

  it('дозволяє розвернути залежність, якщо пакет змінює обидві теми', () => {
    const topics = [
      { key: 'basics', name: 'Основи', skill: 'js', prerequisites: ['async'] },
      { key: 'async', name: 'Асинхронність', skill: 'js', prerequisites: [] },
    ];
    expect(validateContent(pack({ topics }), catalog('DRAFT'))).toEqual([]);
  });
});

describe.each(['PUBLISHED', 'ARCHIVED'] as const)('validateContent: профіль %s', (status) => {
  it('дозволяє ідентичні дані та нову назву теми', () => {
    const content = pack({
      topics: [{ key: 'async', name: 'Нова назва', skill: 'js', prerequisites: ['basics'] }],
      profiles: [juniorProfile()],
    });
    expect(validateContent(content, catalog(status))).toEqual([]);
  });

  it.each([
    ['вагу', { skills: [{ skill: 'js', expertWeight: 0.8 }] }],
    ['склад тем', { topics: juniorProfile().topics.slice(1) }],
    [
      'вимогу рівня',
      {
        topics: [
          { topic: 'async', requiredLevel: 2, isBase: false },
          { topic: 'basics', requiredLevel: 4, isBase: true },
        ],
      },
    ],
    ['базові теми', { topics: juniorProfile().topics.map((t) => ({ ...t, isBase: true })) }],
  ])('не дозволяє змінити %s', (_label, changes) => {
    const content = pack({ profiles: [{ ...juniorProfile(), ...changes }] });
    expect(paths(content, catalog(status))).toEqual(['profiles[0]']);
  });

  it('не дозволяє змінити передумови чи навичку його теми', () => {
    const content = pack({
      topics: [
        { key: 'async', name: 'Асинхронність', skill: 'js', prerequisites: [] },
        { key: 'basics', name: 'Основи', skill: 'html', prerequisites: [] },
      ],
    });
    expect(paths(content, catalog(status))).toEqual(['topics[0]', 'topics[1]']);
  });

  it('дозволяє змінити тему, яка до нього не входить', () => {
    const topics = [{ key: 'forms', name: 'Форми', skill: 'html', prerequisites: ['basics'] }];
    expect(validateContent(pack({ topics }), catalog(status))).toEqual([]);
  });
});

it('validateContent дозволяє змінювати Draft-профіль', () => {
  const profiles = [{ ...juniorProfile(), skills: [{ skill: 'js', expertWeight: 0.5 }] }];
  expect(validateContent(pack({ profiles }), catalog('DRAFT'))).toEqual([]);
});

describe('findCycle', () => {
  it('не вважає циклом спільну передумову', () => {
    const graph = new Map([
      ['d', ['b', 'c']],
      ['b', ['a']],
      ['c', ['a']],
      ['a', []],
    ]);
    expect(findCycle(graph)).toBeNull();
  });

  it('повертає шлях циклу, зокрема посилання на себе', () => {
    expect(findCycle(new Map([['x', ['a']], ['a', ['b']], ['b', ['a']]]))).toEqual(['a', 'b', 'a']);
    expect(findCycle(new Map([['a', ['a']]]))).toEqual(['a', 'a']);
  });
});

describe('validateVacancies', () => {
  const vacancy: VacanciesPackage['vacancies'][number] = {
    source: 's',
    externalId: '1',
    title: 'T',
    profession: 'frontend',
    level: 'JUNIOR',
    levelSource: 'EXPLICIT',
    publishedAt: null,
    skills: ['js'],
    skillsProcessed: true,
  };
  const known = { professions: new Set(['frontend']), skills: new Set(['js']) };

  it('знаходить дублікати вакансій, повтори навичок і невідомі посилання', () => {
    const vacancies = [
      vacancy,
      { ...vacancy, source: 'other' },
      { ...vacancy, profession: 'x', skills: ['js', 'js', 'y'] },
    ];
    expect(validateVacancies({ vacancies }, known).map((issue) => issue.path)).toEqual([
      'vacancies[2]',
      'vacancies[2].profession',
      'vacancies[2].skills[2]',
      'vacancies[2].skills[1]',
    ]);
  });
});
