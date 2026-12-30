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

export const config = {
  port: Number(process.env['PORT'] ?? 4310),
  /** Bind to loopback only: the server is never reachable from the network. */
  host: '127.0.0.1',
  dbFile: join(DATA_DIR, 'ventureboys.db'),
  ollamaHost: process.env['OLLAMA_HOST'] ?? 'http://127.0.0.1:11434',
  /** Hardcoded model (REVIEW.md D11). */
  model: 'qwen3:14b',
  /** Context window for the model. Ollama's default is too small for multi-step research. */
  numCtx: 12_288,
  /** Never logged, never stored, never sent to the model. */
  braveApiKey: (process.env['BRAVE_API_KEY'] ?? '').trim(),
};
