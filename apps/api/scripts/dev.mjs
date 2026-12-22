/* global process, setTimeout, clearTimeout, setInterval, clearInterval, console */
// Dev-режим API: tsc --watch + перезапуск node dist/main.js після кожної збірки.
// tsx/esbuild не емітять метадані декораторів, без них DI NestJS тихо підставляє undefined (D-033).
// Якщо API падає сам (зайнятий порт, немає бази), скрипт завершується з тим самим кодом —
// кореневий `npm run dev` побачить це і зупинить web.
import { spawn } from 'node:child_process';
import { existsSync, watch } from 'node:fs';

let server = null;
let restarting = false;
let timer = null;

const tsc = spawn('npx', ['tsc', '-p', 'tsconfig.build.json', '--watch', '--preserveWatchOutput'], {
  stdio: 'inherit',
  env: process.env,
});
tsc.on('exit', (code) => {
  server?.kill();
  process.exit(code ?? 1);
});

function start() {
  server = spawn('node', ['--enable-source-maps', 'dist/main.js'], {
    stdio: 'inherit',
    env: process.env,
  });
  server.on('exit', (code, signal) => {
    if (restarting) return;
    console.error(`API зупинився (${signal ?? `код ${code}`}).`);
    tsc.kill();
    process.exit(code || 1);
  });
}

function restart() {
  if (!server) return start();
  restarting = true;
  server.once('exit', () => {
    restarting = false;
    start();
  });
  server.kill();
}

// Чекаємо першої збірки, далі перезапуск після змін у dist (з паузою, бо tsc пише багато файлів).
const wait = setInterval(() => {
  if (!existsSync('dist/main.js')) return;
  clearInterval(wait);
  start();
  watch('dist', { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(restart, 300);
  });
}, 300);

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    restarting = true;
    server?.kill(sig);
    tsc.kill(sig);
    process.exit(0);
  });
}
