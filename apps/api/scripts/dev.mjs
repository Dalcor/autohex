/* global process, setInterval, clearInterval */
// Dev-режим API: tsc --watch + node --watch dist/main.js.
// tsx/esbuild не емітять метадані декораторів, без них DI NestJS тихо підставляє undefined (D-033).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const procs = [];
const run = (cmd, args) => {
  const p = spawn(cmd, args, { stdio: 'inherit', env: process.env });
  procs.push(p);
  p.on('exit', (code) => {
    for (const other of procs) if (other !== p) other.kill();
    process.exit(code ?? 0);
  });
  return p;
};

const tsc = ['tsc', '-p', 'tsconfig.build.json', '--watch', '--preserveWatchOutput'];
run('npx', tsc);

// Чекаємо першої збірки, потім запускаємо node з перезапуском на зміни dist.
const start = () => run('node', ['--watch-path=dist', '--enable-source-maps', 'dist/main.js']);
const wait = setInterval(() => {
  if (existsSync('dist/main.js')) {
    clearInterval(wait);
    start();
  }
}, 300);

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const p of procs) p.kill(sig);
  });
}
