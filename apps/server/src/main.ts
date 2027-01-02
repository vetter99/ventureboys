import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { AGENT_ONLY_COMMANDS, Command, DomainError, FounderProfile, lastStopped } from '@cw/domain';
import { config } from './config';
import { Store } from './store';
import { ModelError } from './agent/model';
import { ModelHub } from './agent/models';
import { Worker } from './agent/worker';
import { Sessions } from './session';

const store = new Store();
const sessions = new Sessions(store);
const hub = new ModelHub(store);
const model = hub.local;
const worker = new Worker(store, hub);

// A run that was in progress when the server stopped is never silently resumed: it asks the owners (D66).
if (store.state.agentRuns.some(r => r.state === 'running') || lastStopped(store.state)) store.dispatch({ type: 'MarkInterruptedRuns' });
// D80: the hosted app has no local model, and Claude runs on the company key from the environment.
if (config.hosted) {
  if (!store.state.modelSettings.noLocal) store.dispatch({ type: 'SetHosting', hosted: true });
  if (process.env['ANTHROPIC_API_KEY'] && !store.state.modelSettings.connected) store.dispatch({ type: 'SetModelConnection', connected: true, label: 'Company key' });
  console.log(`Invite link: /join/${sessions.inviteSecret()} (add it to the app's address)`);
}
store.tickIfDue();
// The poke also restarts hosted work paused by the daily cap once a new day begins (D60).
setInterval(() => { try { store.tickIfDue(); worker.poke(); } catch (e) { console.error(e); } }, 30_000);
worker.poke();

const MAX_BODY = 1_000_000;

function send(res: http.ServerResponse, status: number, body: unknown, setCookie?: string) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...(setCookie ? { 'set-cookie': setCookie } : {}) });
  res.end(JSON.stringify(body));
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
};

/** D80: the hosted app serves the built web app; unknown paths get index.html (the app's own routes). */
function serveWeb(pathname: string, res: http.ServerResponse) {
  let decoded = pathname;
  try { decoded = decodeURIComponent(pathname); } catch { /* keep it as is */ }
  const safe = normalize(decoded).replace(/^([/\\]|\.\.)+/, '');
  let file = join(config.webDir, safe);
  if (!file.startsWith(config.webDir) || !existsSync(file) || statSync(file).isDirectory()) file = join(config.webDir, 'index.html');
  if (!existsSync(file)) return send(res, 404, { code: 'not_found', message: 'The web app isn\u2019t built. Run npm run build.' });
  const html = file.endsWith('index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': html ? 'no-store' : 'public, max-age=31536000, immutable' });
  res.end(readFileSync(file));
}

function page(res: http.ServerResponse, status: number, title: string, body: string) {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>VentureBoys</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;color:#1c1917"><h1 style="font-size:1.4rem">${title}</h1><p>${body}</p></body></html>`);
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
  // D80: there's no local model on the hosted app, so nothing to check; the team runs on Claude.
  if (config.hosted) return { model: 'claude', ollama: { ok: true, error: null }, modelPresent: true, brave: { configured: !!config.braveApiKey } };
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
  const api = url.pathname.startsWith('/api/');

  // D80: the invite link. Opening it (from a chat or an email, so cross-site is fine) gives this browser access.
  const joinMatch = req.method === 'GET' && /^\/join\/([A-Za-z0-9_-]{8,100})\/?$/.exec(url.pathname);
  if (joinMatch) {
    const set = sessions.join(joinMatch[1]!);
    if (!set) return page(res, 404, 'This invite link doesn\u2019t work', 'It may be old: an owner can copy the current link from Settings and send it to you.');
    res.writeHead(302, { location: '/who', 'set-cookie': set, 'cache-control': 'no-store' });
    return res.end();
  }
  if (!api) {
    if (req.method !== 'GET') return send(res, 404, { code: 'not_found', message: 'Not found.' });
    if (!sessions.hasAccess(req)) return page(res, 401, 'You need an invite link', 'Ask one of the owners for the company\u2019s invite link and open it on this device.');
    return serveWeb(url.pathname, res);
  }

  // Reject cross-site browser requests: only same-origin pages (our app, via the dev proxy) may call the API.
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return send(res, 403, { code: 'forbidden', message: 'Cross-site request blocked.' });
  if (url.pathname !== '/api/health' && url.pathname !== '/api/session' && !sessions.hasAccess(req)) return send(res, 401, { code: 'no_access', message: 'Open the company\u2019s invite link on this device first.' });
  const me = sessions.memberId(req);

  try {
    // D80: who this browser is. Picking a name is the whole sign-in (no passwords in the MVP).
    if (url.pathname === '/api/session' && req.method === 'GET') {
      return send(res, 200, { hosted: config.hosted, access: sessions.hasAccess(req), memberId: sessions.hasAccess(req) ? me : null, picked: sessions.picked(req) });
    }
    if (url.pathname === '/api/session' && req.method === 'POST') {
      const body = (await readJson(req)) as { memberId?: unknown };
      const id = String(body.memberId ?? '');
      if (!store.isMember(id)) return send(res, 400, { code: 'not_found', message: 'There\u2019s no owner by that name.' });
      return send(res, 200, { memberId: id }, sessions.signIn(id));
    }
    if (url.pathname === '/api/session' && req.method === 'DELETE') return send(res, 200, { memberId: null }, sessions.signOut());
    if (url.pathname === '/api/session/join' && req.method === 'POST') {
      const body = (await readJson(req)) as { name?: unknown; profile?: FounderProfile };
      const id = randomUUID();
      try {
        store.dispatch({ type: 'JoinOrganization', name: String(body.name ?? ''), profile: body.profile as FounderProfile }, id);
      } catch (e) {
        if (e instanceof DomainError) return send(res, 400, { code: e.code, message: e.message });
        throw e;
      }
      worker.poke();
      return send(res, 200, { memberId: id, state: store.state, rev: store.rev }, sessions.signIn(id));
    }
    if (url.pathname === '/api/invite' && (req.method === 'GET' || req.method === 'POST')) {
      if (!me) return send(res, 401, { code: 'who', message: 'Pick who you are first.' });
      const secret = req.method === 'POST' ? sessions.regenerateInvite() : sessions.inviteSecret();
      return send(res, 200, { path: `/join/${secret}` });
    }

    if (req.method === 'GET' && url.pathname === '/api/state') return send(res, 200, { state: store.state, rev: store.rev });
    if (req.method === 'POST' && url.pathname === '/api/visit') return send(res, 200, { lastVisitAt: store.visit(me) });
    if (req.method === 'GET' && url.pathname === '/api/health') return send(res, 200, await health());

    if (req.method === 'POST' && url.pathname === '/api/commands') {
      if (!String(req.headers['content-type'] ?? '').includes('application/json')) return send(res, 415, { code: 'invalid_input', message: 'Expected JSON.' });
      const body = (await readJson(req)) as { command?: Command };
      const cmd = body.command;
      if (!cmd || typeof cmd !== 'object' || typeof cmd.type !== 'string') return send(res, 400, { code: 'invalid_input', message: 'Missing command.' });
      if (AGENT_ONLY_COMMANDS.includes(cmd.type)) return send(res, 403, { code: 'forbidden', message: 'Only the agent runtime can issue that command.' });
      // D80: every command is done by the signed-in owner. Setup is the one thing done before there is one.
      const setup = cmd.type === 'CompleteSetup';
      if (!me && !setup) return send(res, 401, { code: 'who', message: 'Pick who you are first.' });
      const actor = setup ? randomUUID() : me!;
      try {
        // D83: anything an owner does here earns them 0.1 share.
        store.dispatch(cmd, actor, true);
        if (cmd.type === 'CancelAgentRun') worker.abortCurrent();
        worker.poke();
        // Reply with the newest state: the worker may already have moved on (e.g. started the run).
        return send(res, 200, { state: store.state, rev: store.rev }, setup ? sessions.signIn(actor) : undefined);
      } catch (e) {
        if (e instanceof DomainError) return send(res, 400, { code: e.code, message: e.message });
        throw e;
      }
    }

    // D60: connecting Claude. The key is stored server-side only; replies carry no secret.
    if (url.pathname === '/api/models' && req.method === 'GET') return send(res, 200, modelStatus());
    // D80: the hosted app uses the company key set on the server; nobody pastes or removes it in the browser.
    if (url.pathname === '/api/models/key' && config.hosted) return send(res, 403, { code: 'forbidden', message: 'The hosted app uses the company key set on the server.' });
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

    if (req.method === 'POST' && url.pathname === '/api/reset' && config.hosted) return send(res, 403, { code: 'forbidden', message: 'Reset is turned off on the shared app. Use Start over to pick a new idea.' });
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
  console.log(`VentureBoys server on http://${config.host}:${config.port}${config.hosted ? ' (hosted)' : ''} · data: ${config.dbFile} · model: ${config.model} · web search: ${config.braveApiKey ? 'configured' : 'NOT configured (add BRAVE_API_KEY to .env)'}`);
});
