import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { text } from 'node:stream/consumers';

/** Пароль не передаємо аргументом: він лишився б в історії термінала. */
export async function readPassword(): Promise<string> {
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
