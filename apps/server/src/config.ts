import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

const envFile = join(REPO_ROOT, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const DATA_DIR = process.env['DATA_DIR'] ?? join(REPO_ROOT, 'data');
mkdirSync(DATA_DIR, { recursive: true });

// One-time rename from the old file name, keeping existing data (incl. SQLite WAL/SHM side files).
for (const suffix of ['', '-wal', '-shm']) {
  const oldFile = join(DATA_DIR, `commonwealth.db${suffix}`);
  const newFile = join(DATA_DIR, `ventureboys.db${suffix}`);
  if (existsSync(oldFile) && !existsSync(newFile)) renameSync(oldFile, newFile);
}

/**
 * D80: HOSTED=1 is the shared app on Fly.io. It listens on the network, serves the web app itself, asks for the
 * invite link before anything else, uses the company Claude key from ANTHROPIC_API_KEY, and has no local model.
 */
const hosted = process.env['HOSTED'] === '1';

export const config = {
  hosted,
  port: Number(process.env['PORT'] ?? 4310),
  /** Locally, loopback only: the server is never reachable from the network. Hosted, Fly's proxy reaches it. */
  host: process.env['HOST'] || (hosted ? '0.0.0.0' : '127.0.0.1'),
  /** The built web app, served by this server when hosted. */
  webDir: join(REPO_ROOT, 'apps/web/dist/web/browser'),
  /** Optional: the first invite secret, so the founder knows the link before anyone joins (set as a Fly secret). */
  joinSecret: (process.env['JOIN_SECRET'] ?? '').trim(),
  dbFile: join(DATA_DIR, 'ventureboys.db'),
  ollamaHost: process.env['OLLAMA_HOST'] ?? 'http://127.0.0.1:11434',
  /** Hardcoded model (REVIEW.md D11). */
  model: 'qwen3:14b',
  /** Context window for the model. Ollama's default is too small for multi-step research. */
  numCtx: 12_288,
  /** Never logged, never stored, never sent to the model. */
  braveApiKey: (process.env['BRAVE_API_KEY'] ?? '').trim(),
};
