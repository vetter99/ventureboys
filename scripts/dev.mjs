// Starts the local server (API + agent) and the Angular app together. Ctrl+C stops both.
import { spawn } from 'node:child_process';
const procs = [
  ['server', ['--prefix', 'apps/server', 'run', 'dev']],
  ['web', ['--prefix', 'apps/web', 'start']],
].map(([name, args]) => {
  const p = spawn('npm', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const tag = (d) => process.stdout.write(String(d).split('\n').filter(Boolean).map(l => `[${name}] ${l}\n`).join(''));
  p.stdout.on('data', tag); p.stderr.on('data', tag);
  p.on('exit', code => { console.log(`[${name}] exited (${code})`); stop(); });
  return p;
});
let stopping = false;
function stop() { if (stopping) return; stopping = true; for (const p of procs) p.kill('SIGINT'); setTimeout(() => process.exit(0), 500); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
