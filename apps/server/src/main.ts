import http from 'node:http';
import { AGENT_ONLY_COMMANDS, Command, DomainError } from '@cw/domain';
import { config } from './config';
import { Store } from './store';
import { LocalOllamaProvider } from './agent/model';
import { Worker } from './agent/worker';

const store = new Store();
const model = new LocalOllamaProvider();
const worker = new Worker(store, model);

// A run that was in progress when the server stopped is never silently resumed.
if (store.state.agentRuns.some(r => r.state === 'running')) store.dispatch({ type: 'MarkInterruptedRuns' });
store.tickIfDue();
setInterval(() => { try { store.tickIfDue(); } catch (e) { console.error(e); } }, 30_000);
worker.poke();

const MAX_BODY = 1_000_000;

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readJson(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('bad_json')); } });
    req.on('error', reject);
  });
}

async function health() {
  const m = await model.health();
  return {
    model: config.model,
    ollama: { ok: m.reachable, error: m.error ?? null },
    modelPresent: m.modelPresent,
    brave: { configured: !!config.braveApiKey },
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  // Reject cross-site browser requests: only same-origin pages (our app, via the dev proxy) may call the API.
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return send(res, 403, { code: 'forbidden', message: 'Cross-site request blocked.' });

  try {
    if (req.method === 'GET' && url.pathname === '/api/state') return send(res, 200, { state: store.state });
    if (req.method === 'POST' && url.pathname === '/api/visit') return send(res, 200, { lastVisitAt: store.visit() });
    if (req.method === 'GET' && url.pathname === '/api/health') return send(res, 200, await health());

    if (req.method === 'POST' && url.pathname === '/api/commands') {
      if (!String(req.headers['content-type'] ?? '').includes('application/json')) return send(res, 415, { code: 'invalid_input', message: 'Expected JSON.' });
      const body = (await readJson(req)) as { command?: Command };
      const cmd = body.command;
      if (!cmd || typeof cmd !== 'object' || typeof cmd.type !== 'string') return send(res, 400, { code: 'invalid_input', message: 'Missing command.' });
      if (AGENT_ONLY_COMMANDS.includes(cmd.type)) return send(res, 403, { code: 'forbidden', message: 'Only the agent runtime can issue that command.' });
      try {
        const state = store.dispatch(cmd);
        if (cmd.type === 'CancelAgentRun') worker.abortCurrent();
        worker.poke();
        return send(res, 200, { state });
      } catch (e) {
        if (e instanceof DomainError) return send(res, 400, { code: e.code, message: e.message });
        throw e;
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/reset') {
      worker.abortCurrent();
      store.reset();
      return send(res, 200, { state: store.state });
    }

    if (req.method === 'GET' && url.pathname === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
      res.write(': connected\n\n');
      const unsubscribe = store.subscribe(e => res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`));
      const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
      req.on('close', () => { clearInterval(ping); unsubscribe(); });
      return;
    }

    send(res, 404, { code: 'not_found', message: 'Not found.' });
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === 'too_large') return send(res, 413, { code: 'invalid_input', message: 'Request too large.' });
    if (msg === 'bad_json') return send(res, 400, { code: 'invalid_input', message: 'Invalid JSON.' });
    console.error(e);
    send(res, 500, { code: 'server_error', message: `Server error: ${msg}` });
  }
});

server.listen(config.port, config.host, () => {
  console.log(`VentureBoys server on http://${config.host}:${config.port} · data: ${config.dbFile} · model: ${config.model} · web search: ${config.braveApiKey ? 'configured' : 'NOT configured (add BRAVE_API_KEY to .env)'}`);
});
