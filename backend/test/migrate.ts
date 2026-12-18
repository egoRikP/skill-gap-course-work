import { execSync } from 'node:child_process';

// Створює тестову БД, якщо її немає, і застосовує міграції.
export default function setup() {
  execSync('npx prisma migrate deploy', { stdio: 'inherit' });
}
