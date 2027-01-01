import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Command, FOUNDING_KEYS, FounderProfile, OrgState, activeVenture, creditSummary, currentCharter, emptyState, memberUnits, outstandingUnits, jobTitle,
  modelSpend, profileOf,
} from '@cw/domain';
import { Toasts } from './toasts';

export interface Health {
  model: string;
  ollama: { ok: boolean; error: string | null };
  modelPresent: boolean;
  brave: { configured: boolean };
}

/** D60: what the server says about the Claude connection. Never includes the key. */
export interface ModelStatus {
  source: 'saved_key' | 'env_key' | 'sign_in_or_none';
  keyLast4: string | null;
  connected: boolean;
  label: string | null;
  ok?: boolean;
  message?: string;
}

/** D80: who this browser is signed in as, and whether it is the shared hosted app. */
export interface Session {
  hosted: boolean;
  /** Opened the invite link (always true on the local app). */
  access: boolean;
  memberId: string | null;
  /** Picked a name, rather than the local founder default. */
  picked: boolean;
}

/**
 * Browser-side view of the organization. Phase 1b: the local server owns the
 * data (SQLite) and runs the rules; this store sends commands to it and receives
 * live updates over Server-Sent Events, including agent progress.
 */
@Injectable({ providedIn: 'root' })
export class Store {
  private toasts = inject(Toasts);
  private queue: Promise<unknown> = Promise.resolve();

  readonly state = signal<OrgState>(emptyState());
  readonly ready = signal(false);
  readonly fatal = signal<string | null>(null);
  readonly busy = signal(false);
  readonly now = signal(new Date().toISOString());
  readonly lastVisitAt = signal<string | null>(null);
  readonly health = signal<Health | null>(null);
  readonly modelStatus = signal<ModelStatus | null>(null);
  readonly connected = signal(false);
  /** Live "what the agent is doing right now" line. */
  readonly activity = signal<string>('');

  readonly org = computed(() => this.state().organization);
  readonly founder = computed(() => this.state().members.find(m => m.founder) ?? null);
  readonly session = signal<Session>({ hosted: false, access: true, memberId: null, picked: false });
  /** D80: the hosted app: no local model, the company Claude key, invite link sign-in. */
  readonly hosted = computed(() => this.session().hosted);
  /** D80: the signed-in owner. Everything "you" and "yours" in the app means this owner. */
  readonly me = computed(() => this.state().members.find(m => m.id === this.session().memberId) ?? null);
  readonly myProfile = computed(() => profileOf(this.state(), this.me()?.id));
  readonly charter = computed(() => (this.state().charters.length ? currentCharter(this.state()) : null));
  readonly credits = computed(() => creditSummary(this.state()));
  readonly myUnits = computed(() => { const f = this.me(); return f ? memberUnits(this.state(), f.id) : 0; });
  readonly totalUnits = computed(() => outstandingUnits(this.state()));
  /** The founder's share of all outstanding shares, e.g. "100%" or "33.33%". */
  readonly myPct = computed(() => {
    const total = this.totalUnits();
    return total ? `${((this.myUnits() / total) * 100).toFixed(2).replace(/\.?0+$/, '')}%` : '0%';
  });
  readonly activeVenture = computed(() => activeVenture(this.state()));

  readonly drafts = computed(() => this.state().proposals.filter(p => p.status === 'DRAFT'));
  readonly openProposals = computed(() => this.state().proposals.filter(p => p.status === 'OPEN'));
  readonly openQuestions = computed(() => this.state().questions.filter(q => q.state === 'open'));
  readonly tasksToVerify = computed(() => this.state().humanTasks.filter(t => t.state === 'submitted'));
  readonly activeTasks = computed(() => this.state().humanTasks.filter(t => t.state === 'open' || t.state === 'claimed'));
  readonly decisionCount = computed(() =>
    this.drafts().length + this.openProposals().length + this.openQuestions().length + this.tasksToVerify().length);

  readonly foundingLeft = computed(() => FOUNDING_KEYS.filter(k => !this.state().founding?.decided?.[k]));
  readonly foundingComplete = computed(() => this.foundingLeft().length === 0);
  /** Until the first venture is chosen and its team starts, only getting started and Settings are open. */
  /** No venture right now (none chosen yet, or the last one was stopped): back to Getting started (D56). */
  /** D62: a venture is chosen but its team isn't picked yet. */
  readonly staffing = computed(() => { const v = this.activeVenture(); return !!v && !v.teamReadyAt; });
  readonly gettingStarted = computed(() => !!this.org() && (!this.activeVenture() || !this.foundingComplete() || this.staffing()));
  /** Ventures that were stopped or completed. */
  readonly pastVentures = computed(() => this.state().ventures.filter(v => v.stage === 'STOPPED' || v.stage === 'COMPLETED'));
  readonly runs = computed(() => this.state().agentRuns ?? []);
  readonly runningRun = computed(() => this.runs().find(r => r.state === 'running') ?? null);
  readonly queuedRuns = computed(() => this.runs().filter(r => r.state === 'queued'));
  /** One-word agent status for chips. */
  readonly agentStatus = computed(() => {
    const h = this.health();
    if (this.org()?.agentPaused) return 'paused';
    if (this.runningRun()) return 'working';
    if (this.queuedRuns().length) return 'queued';
    if (h && (!h.ollama.ok || !h.modelPresent)) return 'offline';
    return 'idle';
  });

  async init(): Promise<void> {
    try {
      await this.refreshSession();
      if (!this.session().access) { this.fatal.set('Open the company\u2019s invite link on this device to use the app. Ask one of the owners for it.'); return; }
      const visit = await this.api<{ lastVisitAt: string | null }>('POST', '/api/visit');
      this.lastVisitAt.set(visit.lastVisitAt);
      const { state, rev } = await this.api<{ state: OrgState; rev?: number }>('GET', '/api/state');
      this.applyState(state, rev);
      this.listen();
      void this.refreshHealth();
    } catch {
      this.fatal.set('The local VentureBoys server is not running. Start everything with "npm start" in the project folder, then reload this page.');
    } finally {
      this.ready.set(true);
    }
    setInterval(() => this.now.set(new Date().toISOString()), 30_000);
    setInterval(() => void this.refreshHealth(), 60_000);
  }

  async refreshSession() {
    this.session.set(await this.api<Session>('GET', '/api/session'));
  }

  /** D80: sign in as an existing owner by picking their name. */
  async signIn(memberId: string): Promise<boolean> {
    try {
      await this.api('POST', '/api/session', { memberId });
      await this.refreshSession();
      this.lastVisitAt.set((await this.api<{ lastVisitAt: string | null }>('POST', '/api/visit')).lastVisitAt);
      return true;
    } catch (e) { this.toasts.error(e instanceof Error ? e.message : String(e)); return false; }
  }

  async signOut(): Promise<void> {
    await this.api('DELETE', '/api/session');
    await this.refreshSession();
  }

  /** D80: join as a new owner, with an equal share. */
  async join(name: string, profile: FounderProfile): Promise<boolean> {
    this.busy.set(true);
    try {
      const { state, rev } = await this.api<{ state: OrgState; rev?: number }>('POST', '/api/session/join', { name, profile });
      this.applyState(state, rev);
      await this.refreshSession();
      this.toasts.success(`Welcome, ${this.me()?.displayName ?? name}. You're an owner now.`);
      return true;
    } catch (e) { this.toasts.error(e instanceof Error ? e.message : String(e)); return false; }
    finally { this.busy.set(false); }
  }

  /** D80: the invite link, in full, to copy and send. A new link stops old copies working. */
  async inviteLink(renew = false): Promise<string | null> {
    try {
      const { path } = await this.api<{ path: string }>(renew ? 'POST' : 'GET', '/api/invite');
      return `${location.origin}${path}`;
    } catch (e) { this.toasts.error(e instanceof Error ? e.message : String(e)); return null; }
  }

  private lastRev = 0;
  /** A command reply and a live update can arrive out of order; never let an older state overwrite a newer one. */
  private applyState(state: OrgState, rev?: number) {
    if (rev != null) { if (rev < this.lastRev) return; this.lastRev = rev; }
    this.state.set(state);
  }

  private listen() {
    const es = new EventSource('/api/events');
    es.onopen = () => this.connected.set(true);
    es.onerror = () => this.connected.set(false);
    es.addEventListener('state', ev => { const d = JSON.parse((ev as MessageEvent).data) as { state: OrgState; rev?: number }; this.applyState(d.state, d.rev); });
    es.addEventListener('activity', ev => this.activity.set((JSON.parse((ev as MessageEvent).data) as { text: string }).text));
  }

  async refreshHealth() {
    try { this.health.set(await this.api<Health>('GET', '/api/health')); } catch { /* shown as offline */ }
  }

  /** Run a command on the server. Resolves true on success; shows a plain-language error otherwise. */
  dispatch(cmd: Command, successMessage?: string): Promise<boolean> {
    const run = async () => {
      this.busy.set(true);
      try {
        const { state, rev } = await this.api<{ state: OrgState; rev?: number }>('POST', '/api/commands', { command: cmd });
        this.applyState(state, rev);
        // D80: setting up makes you the founder; the server signs you in as them.
        if (cmd.type === 'CompleteSetup') await this.refreshSession();
        if (successMessage) this.toasts.success(successMessage);
        return true;
      } catch (e) {
        this.toasts.error(e instanceof Error ? e.message : String(e));
        return false;
      } finally {
        this.busy.set(false);
      }
    };
    const result = this.queue.then(run, run);
    this.queue = result;
    return result;
  }

  async startOver(): Promise<void> {
    await this.queue.catch(() => undefined);
    const { state } = await this.api<{ state: OrgState }>('POST', '/api/reset');
    this.state.set(state);
    this.lastVisitAt.set(null);
  }

  // ---------- D60: connecting Claude ----------
  async loadModelStatus() {
    try { this.modelStatus.set(await this.api<ModelStatus>('GET', '/api/models')); } catch { /* shown as unknown */ }
  }

  /** Save an API key (server-side only) and test it. Returns the test result. */
  async saveModelKey(key: string): Promise<ModelStatus | null> {
    return this.modelCall('POST', '/api/models/key', { key });
  }

  async testModelConnection(): Promise<ModelStatus | null> {
    return this.modelCall('POST', '/api/models/test', {});
  }

  async disconnectModel(): Promise<ModelStatus | null> {
    return this.modelCall('DELETE', '/api/models/key');
  }

  private async modelCall(method: 'POST' | 'DELETE', path: string, body?: unknown): Promise<ModelStatus | null> {
    this.busy.set(true);
    try {
      const s = await this.api<ModelStatus>(method, path, body);
      this.modelStatus.set(s);
      if (s.ok === false) this.toasts.error(s.message ?? 'The connection test failed.');
      else if (s.ok) this.toasts.success('Claude is connected.');
      else if (method === 'DELETE') this.toasts.success('Claude disconnected. Hosted workers wait until you reconnect.');
      return s;
    } catch (e) {
      this.toasts.error(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  private async api<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(path, { method, headers: body !== undefined ? { 'content-type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch {
      throw new Error('Could not reach the local server. Is "npm start" still running?');
    }
    const data = (await res.json().catch(() => ({}))) as T & { message?: string };
    if (!res.ok) throw new Error(data.message ?? `Server error (${res.status}). Nothing was saved.`);
    return data;
  }

  readonly workers = computed(() => (this.state().workers ?? []).filter(w => w.state === 'active'));
  /** D72: Claude spend, shown everywhere the owners look: the sidebar, Home and the team log. */
  readonly spend = computed(() => modelSpend(this.state(), this.now()));
  /** What each worker run cost in Claude usage, by run id. Local runs cost nothing and aren't listed. */
  readonly runCosts = computed(() => {
    const m = new Map<string, number>();
    for (const u of this.state().modelUsage ?? []) if (u.runId) m.set(u.runId, (m.get(u.runId) ?? 0) + u.costUsd);
    return m;
  });
  runCost(runId: string): number | null { return this.runCosts().get(runId) ?? null; }
  /** D73: a run's cost for the team log: "$0.03", "<$0.01", "free" on the local model, or empty while nothing is counted yet. */
  runCostLabel(r: { id: string; workerId?: string | null }): string {
    const c = this.runCost(r.id);
    if (c !== null) return c > 0 && c < 0.01 ? '<$0.01' : `$${c.toFixed(2)}`;
    const tier = this.state().workers.find(w => w.id === r.workerId)?.tier ?? 'local';
    return tier === 'local' ? 'free' : '';
  }
  /** Claude spend on runs that finished today. */
  readonly spentToday = computed(() => this.spend().today);


  /** "Maya Chen, Market Research Analyst" for a hired worker (D53); "Workers" for general staff. */
  workerName(id: string | null | undefined, withJob = true): string {
    const w = id ? (this.state().workers ?? []).find(x => x.id === id) : null;
    if (!w) return 'Workers';
    return withJob ? `${w.name}, ${jobTitle(w.job)}` : w.name;
  }

  /** What a worker does, for places where the role matters more than the name. */
  workerRole(id: string | null | undefined): string {
    const w = id ? (this.state().workers ?? []).find(x => x.id === id) : null;
    return w ? jobTitle(w.job) : 'The team';
  }

  memberName(id: string | null): string {
    if (!id) return '—';
    if (id === 'agent') return 'Workers';
    return this.state().members.find(m => m.id === id)?.displayName ?? 'Unknown member';
  }

  ventureName(id: string | null): string {
    if (!id) return '—';
    return this.state().ventures.find(v => v.id === id)?.name ?? 'Unknown venture';
  }
}
