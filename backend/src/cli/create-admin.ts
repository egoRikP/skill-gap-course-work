import { Writable } from 'node:stream';
import { createInterface } from 'node:readline/promises';
import { text } from 'node:stream/consumers';
import { createUser, registerSchema } from '../auth/users.js';
import { prisma } from '../db.js';
import { toIssues } from '../validation.js';

/** Пароль не передаємо аргументом: він лишився б в історії термінала. */
async function readPassword(): Promise<string> {
  if (!process.stdin.isTTY) return (await text(process.stdin)).replace(/\r?\n$/, '');

  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const readline = createInterface({ input: process.stdin, output: silent, terminal: true });
  const ask = async (label: string) => {
    process.stdout.write(label);
    const answer = await readline.question('');
    process.stdout.write('\n');
    return answer;
  };
  try {
    const password = await ask('Пароль (не відображається): ');
    if ((await ask('Повторіть пароль: ')) !== password) throw new Error('Паролі не збігаються');
    return password;
  } finally {
    readline.close();
  }
}

const [email] = process.argv.slice(2);

try {
  if (!email) throw new Error('Використання: npm run admin:create -- <email>');

  const input = registerSchema.safeParse({ email, password: await readPassword() });
  if (!input.success) {
    throw new Error(toIssues(input.error).map((i) => `${i.path}: ${i.message}`).join('\n'));
  }
  const admin = await createUser(prisma, input.data, 'ADMIN');
  if (!admin) throw new Error('Цей email уже зареєстровано, роль не змінено');
  console.log(`Створено ADMIN: ${admin.email}`);
} catch (error) {
  process.exitCode = 1;
  console.error(error instanceof Error ? error.message.trim() : error);
} finally {
  await prisma.$disconnect();
}
