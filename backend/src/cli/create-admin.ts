import { createUser, registerSchema } from '../auth/users.js';
import { prisma } from '../db.js';
import { toIssues } from '../validation.js';
import { readPassword } from './read-password.js';

const [email] = process.argv.slice(2);

try {
  if (!email) throw new Error('Використання: npm run admin:create -- <email>');

  const input = registerSchema.safeParse({ email, password: await readPassword() });
  if (!input.success) {
    throw new Error(toIssues(input.error).map((i) => `${i.path}: ${i.message}`).join('\n'));
  }
  const admin = await createUser(prisma, input.data, 'ADMIN');
  if (!admin) throw new Error('Цю електронну пошту вже зареєстровано, роль не змінено');
  console.log(`Створено ADMIN: ${admin.email}`);
} catch (error) {
  process.exitCode = 1;
  console.error(error instanceof Error ? error.message.trim() : error);
} finally {
  await prisma.$disconnect();
}
