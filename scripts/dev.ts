/**
 * `npm run dev`: API і web паралельно, з префіксами [api]/[web] у лозі.
 * Якщо будь-який процес завершився (наприклад, API впав на старті — зайнятий порт, немає бази),
 * зупиняємо другий і виходимо з його кодом, щоб падіння не загубилось у змішаному лозі.
 */
import { spawn, type ChildProcess } from 'node:child_process';

const apps = [
  { name: 'api', args: ['run', 'dev', '-w', '@autohex/api'] },
  { name: 'web', args: ['run', 'dev', '-w', '@autohex/web'] },
] as const;

const children: ChildProcess[] = [];
let stopping = false;

function prefix(name: string, chunk: Buffer, out: NodeJS.WriteStream): void {
  for (const line of chunk.toString().split('\n')) if (line) out.write(`[${name}] ${line}\n`);
}

function stopAll(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const c of children) if (c.exitCode === null) c.kill('SIGTERM');
  process.exitCode = code;
}

for (const app of apps) {
  // detached: власна група процесів, щоб SIGTERM дійшов і до дочірніх (next, tsc, node).
  const child = spawn('npm', [...app.args], { env: process.env, detached: true });
  children.push(child);
  child.stdout?.on('data', (c: Buffer) => prefix(app.name, c, process.stdout));
  child.stderr?.on('data', (c: Buffer) => prefix(app.name, c, process.stderr));
  child.on('exit', (code, signal) => {
    if (!stopping) {
      process.stderr.write(
        `[${app.name}] завершився (${signal ?? `код ${code}`}) — зупиняю решту. Дивіться помилку вище.\n`,
      );
    }
    stopAll(code && code !== 0 ? code : 1);
  });
}

const killGroups = () => {
  for (const c of children) if (c.pid && c.exitCode === null) process.kill(-c.pid, 'SIGTERM');
};
process.on('exit', killGroups);
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    stopping = true;
    killGroups();
    process.exit(0);
  });
}
