import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  parseAppOrigin,
  parseGoogleConfig,
  parseJwtSecret,
  parsePort,
  parseTrustProxy,
  requireEnv,
} from './config.js';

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

describe('parseTrustProxy', () => {
  it('без значення не довіряє жодному проксі', () => {
    expect(parseTrustProxy(undefined)).toBe(0);
    expect(parseTrustProxy(' ')).toBe(0);
    expect(parseTrustProxy('1')).toBe(1);
  });

  it.each(['true', '-1', '1.5', '10.0.0.1'])('відхиляє %s', (value) => {
    expect(() => parseTrustProxy(value)).toThrow('TRUST_PROXY');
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

describe('parseAppOrigin', () => {
  it('має типове значення для розробки', () => {
    expect(parseAppOrigin(undefined)).toBe('http://localhost:5173');
  });

  it('приймає адресу без шляху', () => {
    expect(parseAppOrigin('https://example.com')).toBe('https://example.com');
  });

  it.each(['example.com', 'https://example.com/', 'https://example.com/app', 'ftp://example.com'])(
    'відхиляє "%s"',
    (value) => {
      expect(() => parseAppOrigin(value)).toThrow('APP_ORIGIN');
    },
  );
});

describe('parseJwtSecret', () => {
  it('приймає заданий ключ, а без нього створює новий для кожного запуску', () => {
    expect(parseJwtSecret(` ${'k'.repeat(32)} `)).toBe('k'.repeat(32));
    const generated = parseJwtSecret('');
    expect(generated.length).toBeGreaterThanOrEqual(32);
    expect(parseJwtSecret(undefined)).not.toBe(generated);
  });

  it('відхиляє короткий ключ і не показує його в повідомленні', () => {
    expect(() => parseJwtSecret('short-key')).toThrow(/^JWT_SECRET має містити щонайменше 32/);
  });
});

describe('parseGoogleConfig', () => {
  it('вхід через Google необов’язковий, але потребує обох ключів', () => {
    expect(parseGoogleConfig(undefined, ' ')).toBeUndefined();
    expect(parseGoogleConfig(' id ', 'secret')).toEqual({ clientId: 'id', clientSecret: 'secret' });
    expect(() => parseGoogleConfig('id', '')).toThrow('GOOGLE_CLIENT_SECRET');
    expect(() => parseGoogleConfig('', 'secret')).toThrow('GOOGLE_CLIENT_ID');
  });
});
