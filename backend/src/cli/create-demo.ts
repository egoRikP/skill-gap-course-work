import { registerSchema } from '../auth/users.js';
import { prisma } from '../db.js';
import { toIssues } from '../validation.js';
import { createDemoUser } from './demo-user.js';
import { readPassword } from './read-password.js';

const [email] = process.argv.slice(2);

try {
  if (!email) throw new Error('Використання: npm run demo:create -- <email>');

  const input = registerSchema.safeParse({ email, password: await readPassword() });
  if (!input.success) {
    throw new Error(
      toIssues(input.error)
        .map((i) => `${i.path}: ${i.message}`)
        .join('\n'),
    );
  }
  const { steps } = await createDemoUser(prisma, input.data);
  console.log(`Створено користувача ${input.data.email}. Кроків у Roadmap: ${steps.length}`);
} catch (error) {
  process.exitCode = 1;
  console.error(error instanceof Error ? error.message.trim() : error);
} finally {
  await prisma.$disconnect();
}
