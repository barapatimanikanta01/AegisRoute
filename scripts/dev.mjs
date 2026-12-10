import { spawn } from 'node:child_process';

const children = [
  spawn('npm run dev:backend', { stdio: 'inherit', shell: true }),
  spawn('npm run dev:frontend', { stdio: 'inherit', shell: true }),
];

function shutdown(signal) {
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

for (const child of children) {
  child.on('exit', (code) => {
    if (code && code !== 0) {
      shutdown('SIGTERM');
    }
  });
}
