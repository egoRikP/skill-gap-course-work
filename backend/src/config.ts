const DEFAULT_PORT = 3000;

export function parsePort(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return DEFAULT_PORT;

  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT має бути цілим числом від 1 до 65535, отримано: "${value}"`);
  }
  return port;
}

export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Не задано змінну середовища ${name} (див. .env.example)`);
  return value;
}

/** Адреса frontend: лише з неї дозволено запити, що змінюють стан. */
export function parseAppOrigin(value: string | undefined): string {
  const origin = value?.trim() || 'http://localhost:5173';
  if (!/^https?:/.test(origin) || !URL.canParse(origin) || new URL(origin).origin !== origin) {
    throw new Error(`APP_ORIGIN має бути адресою без шляху, наприклад https://example.com, отримано: "${origin}"`);
  }
  return origin;
}
