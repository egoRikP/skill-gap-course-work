import { describe, expect, it } from 'vitest';
import { formatSources } from './format';

describe('formatSources', () => {
  it('показує назви джерел замість технічних ключів', () => {
    expect(
      formatSources([
        'stapply-job-postings',
        'open-jobs-daily',
        'jobtech-historical-ads',
        'eu-tech-jobs',
        'job-market-intel-corpus',
      ]),
    ).toBe('Stapply, Open Jobs Daily, JobTech, EU Tech Jobs, Job Market Intelligence Corpus');
  });

  it('невідоме джерело показує за ключем', () => {
    expect(formatSources(['new-source'])).toBe('new-source');
  });
});
