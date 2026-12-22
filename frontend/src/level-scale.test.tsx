import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LevelScale } from './components/LevelScale';

afterEach(cleanup);

/** Вигляд п'яти поділок: зелена, заповнена, контурна, пунктирна або нейтральна. */
const segments = (current: number | null, required?: number) => {
  const { container } = render(<LevelScale current={current} required={required} />);
  return [...container.querySelectorAll('[aria-hidden] span')].map(({ className }) =>
    className.includes('bg-success')
      ? 'done'
      : className.includes('bg-primary')
        ? 'full'
        : className.includes('border-dashed')
          ? 'unknown'
          : className.includes('border-primary')
            ? 'required'
            : 'none',
  );
};

describe('шкала рівня', () => {
  it.each([
    [2, 4, ['full', 'full', 'required', 'required', 'none']],
    [0, 3, ['required', 'required', 'required', 'none', 'none']],
    [null, 3, ['unknown', 'unknown', 'unknown', 'none', 'none']],
    [5, 3, ['done', 'done', 'done', 'done', 'done']],
    [3, 3, ['done', 'done', 'done', 'none', 'none']],
    [2, undefined, ['full', 'full', 'none', 'none', 'none']],
  ])('рівень %s, потрібен %s', (current, required, expected) => {
    expect(segments(current, required)).toEqual(expected);
  });
});
