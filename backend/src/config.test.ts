import { afterEach, describe, expect, it, vi } from 'vitest';
import { parsePort, requireEnv } from './config.js';

describe('parsePort', () => {
  it('використовує 3000, якщо PORT не задано', () => {
    expect(parsePort(undefined)).toBe(3000);
    expect(parsePort('')).toBe(3000);
  });

  it('приймає коректний порт', () => {
    expect(parsePort('4000')).toBe(4000);
  });

  it.each(['abc', '0', '65536', '3000.5'])('відхиляє "%s"', (value) => {
    expect(() => parsePort(value)).toThrow('PORT');
  });
});

describe('requireEnv', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('повертає задане значення', () => {
    vi.stubEnv('SOME_VAR', 'value');
    expect(requireEnv('SOME_VAR')).toBe('value');
  });

  it('відхиляє порожнє значення', () => {
    vi.stubEnv('SOME_VAR', ' ');
    expect(() => requireEnv('SOME_VAR')).toThrow('SOME_VAR');
  });
});
