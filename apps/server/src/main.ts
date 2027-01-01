import http from 'node:http';
import { AGENT_ONLY_COMMANDS, Command, DomainError, lastStopped } from '@cw/domain';
import { config } from './config';
import { Store } from './store';
import { ModelError } from './agent/model';
import { ModelHub } from './agent/models';
import { Worker } from './agent/worker';

const store = new Store();
const hub = new ModelHub(store);
const model = hub.local;
const worker = new Worker(store, hub);

// A run that was in progress when the server stopped is never silently resumed: it asks the owners (D66).
if (store.state.agentRuns.some(r => r.state === 'running') || lastStopped(store.state)) store.dispatch({ type: 'MarkInterruptedRuns' });
store.tickIfDue();
// The poke also restarts hosted work paused by the daily cap once a new day begins (D60).
setInterval(() => { try { store.tickIfDue(); worker.poke(); } catch (e) { console.error(e); } }, 30_000);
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

function modelStatus() {
  const s = hub.status();
  return { ...s, connected: store.state.modelSettings.connected, label: store.state.modelSettings.connectionLabel };
}

/** One tiny Standard-tier call; its cost is recorded like any other. */
async function connectionTest(res: http.ServerResponse) {
  if (!store.state.organization) return send(res, 400, { code: 'invalid_state', message: 'Finish setup first.' });
  try {
    const usage = await hub.test();
    store.dispatch({ type: 'RecordModelUsage', runId: null, workerId: null, tier: 'standard', ...usage });
    const s = hub.status();
    const label = s.source === 'saved_key' ? `API key ending ${s.keyLast4}` : s.source === 'env_key' ? `ANTHROPIC_API_KEY ending ${s.keyLast4}` : 'Anthropic Console sign-in';
    store.dispatch({ type: 'SetModelConnection', connected: true, label });
    worker.poke();
    return send(res, 200, { ok: true, ...modelStatus() });
  } catch (e) {
    if (store.state.modelSettings.connected) store.dispatch({ type: 'SetModelConnection', connected: false, label: null });
    const message = e instanceof ModelError ? e.message : `Connection test failed: ${(e as Error).message}`;
    return send(res, 200, { ok: false, message, ...modelStatus() });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  // Reject cross-site browser requests: only same-origin pages (our app, via the dev proxy) may call the API.
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return send(res, 403, { code: 'forbidden', message: 'Cross-site request blocked.' });

  try {
    if (req.method === 'GET' && url.pathname === '/api/state') return send(res, 200, { state: store.state, rev: store.rev });
    if (req.method === 'POST' && url.pathname === '/api/visit') return send(res, 200, { lastVisitAt: store.visit() });
    if (req.method === 'GET' && url.pathname === '/api/health') return send(res, 200, await health());

    if (req.method === 'POST' && url.pathname === '/api/commands') {
      if (!String(req.headers['content-type'] ?? '').includes('application/json')) return send(res, 415, { code: 'invalid_input', message: 'Expected JSON.' });
      const body = (await readJson(req)) as { command?: Command };
      const cmd = body.command;
      if (!cmd || typeof cmd !== 'object' || typeof cmd.type !== 'string') return send(res, 400, { code: 'invalid_input', message: 'Missing command.' });
      if (AGENT_ONLY_COMMANDS.includes(cmd.type)) return send(res, 403, { code: 'forbidden', message: 'Only the agent runtime can issue that command.' });
      try {
        store.dispatch(cmd);
        if (cmd.type === 'CancelAgentRun') worker.abortCurrent();
        worker.poke();
        // Reply with the newest state: the worker may already have moved on (e.g. started the run).
        return send(res, 200, { state: store.state, rev: store.rev });
      } catch (e) {
        if (e instanceof DomainError) return send(res, 400, { code: e.code, message: e.message });
        throw e;
      }
    }

    // D60: connecting Claude. The key is stored server-side only; replies carry no secret.
    if (url.pathname === '/api/models' && req.method === 'GET') return send(res, 200, modelStatus());
    if (url.pathname === '/api/models/key' && req.method === 'POST') {
      const body = (await readJson(req)) as { key?: unknown };
      try { hub.saveKey(String(body.key ?? '')); } catch (e) { return send(res, 400, { code: 'invalid_input', message: (e as Error).message }); }
      return connectionTest(res);
    }
    if (url.pathname === '/api/models/key' && req.method === 'DELETE') {
      hub.forgetKey();
      store.dispatch({ type: 'SetModelConnection', connected: false, label: null });
      return send(res, 200, modelStatus());
    }
    if (url.pathname === '/api/models/test' && req.method === 'POST') return connectionTest(res);

    if (req.method === 'POST' && url.pathname === '/api/reset') {
      worker.abortCurrent();
      store.reset();
      return send(res, 200, { state: store.state, rev: store.rev });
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
