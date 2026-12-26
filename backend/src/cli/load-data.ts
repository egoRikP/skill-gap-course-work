import { PublishError } from '../content/publish-profile.js';
import { prisma } from '../db.js';
import { ImportError } from '../import/errors.js';
import { loadDataPackages } from './data-packages.js';

try {
  for (const { profession, level, isPublished } of await loadDataPackages(prisma)) {
    console.log(
      `${profession}/${level}: ${isPublished ? 'опубліковано' : 'опубліковано раніше, без змін'}`,
    );
  }
} catch (error) {
  process.exitCode = 1;
  console.error(error instanceof Error ? error.message.trim() : error);
  if (error instanceof PublishError) {
    for (const issue of error.issues) console.error(`- ${issue}`);
  }
  if (error instanceof ImportError) {
    for (const { path, message } of error.issues) {
      console.error(`- ${path ? `${path}: ` : ''}${message}`);
    }
  }
} finally {
  await prisma.$disconnect();
}
