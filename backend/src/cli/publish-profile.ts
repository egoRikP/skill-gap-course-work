import { PublishError, publishProfile } from '../content/publish-profile.js';
import { prisma } from '../db.js';
import { Level } from '../generated/prisma/enums.js';
import { z } from '../validation.js';

const [profession, rawLevel] = process.argv.slice(2);
const level = z.enum(Level).safeParse(rawLevel?.toUpperCase());

if (!profession || !level.success) {
  console.error('Використання: npm run profile:publish -- <професія> <TRAINEE|JUNIOR>');
  process.exit(1);
}

const round = (value: number | null) => (value === null ? null : Number(value.toFixed(3)));
const day = (date: Date) => date.toISOString().slice(0, 10);

try {
  const result = await publishProfile(prisma, { profession, level: level.data });
  console.log(`Профіль ${profession}/${level.data} опубліковано`);
  const { sources, from, to } = result;
  const period = from && to ? `${day(from)} – ${day(to)}` : '—';
  console.log(
    `Вибірка: N = ${result.sampleSize}, джерела: ${sources.join(', ') || '—'}, період: ${period}`,
  );
  console.table(
    Object.fromEntries(
      result.weights.map(({ skill, marketShare, expertWeight, weight }) => [
        skill,
        { D: round(marketShare), E: expertWeight, W: round(weight) },
      ]),
    ),
  );
} catch (error) {
  process.exitCode = 1;
  if (error instanceof PublishError) {
    console.error(`${error.message}. Причин: ${error.issues.length}`);
    for (const issue of error.issues) console.error(`- ${issue}`);
  } else {
    console.error(error instanceof Error ? error.message.trim() : error);
  }
} finally {
  await prisma.$disconnect();
}
