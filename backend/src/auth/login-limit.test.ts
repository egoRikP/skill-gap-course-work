import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginLimit } from './login-limit.js';

const times = (count: number, run: () => boolean) => Array.from({ length: count }, run);

describe('LoginLimit', () => {
  afterEach(() => vi.useRealTimers());

  it('після десяти спроб блокує лише цей ключ', () => {
    const limit = new LoginLimit();
    expect(times(11, () => limit.allow('a'))).toEqual([...Array(10).fill(true), false]);
    expect(limit.allow('b')).toBe(true);
  });

  it('знову дозволяє після успіху або через 15 хвилин', () => {
    vi.useFakeTimers();
    const limit = new LoginLimit();
    times(11, () => limit.allow('a'));
    limit.reset('a');
    expect(limit.allow('a')).toBe(true);

    times(10, () => limit.allow('a'));
    vi.advanceTimersByTime(15 * 60 * 1000 - 1);
    expect(limit.allow('a')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(limit.allow('a')).toBe(true);
  });
});
