import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Command, FOUNDING_KEYS, OrgState, activeVenture, creditSummary, currentCharter, emptyState, memberUnits, outstandingUnits, reserveRemaining,
} from '@cw/domain';
import { Toasts } from './toasts';

export interface Health {
  model: string;
  ollama: { ok: boolean; error: string | null };
  modelPresent: boolean;
  brave: { configured: boolean };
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
  readonly connected = signal(false);
  /** Live "what the agent is doing right now" line. */
  readonly activity = signal<string>('');

  readonly org = computed(() => this.state().organization);
  readonly founder = computed(() => this.state().members.find(m => m.founder) ?? null);
  readonly charter = computed(() => (this.state().charters.length ? currentCharter(this.state()) : null));
  readonly credits = computed(() => creditSummary(this.state()));
  readonly myUnits = computed(() => { const f = this.founder(); return f ? memberUnits(this.state(), f.id) : 0; });
  readonly totalUnits = computed(() => outstandingUnits(this.state()));
  /** The founder's share of all outstanding shares, e.g. "100%" or "33.33%". */
  readonly myPct = computed(() => {
    const total = this.totalUnits();
    return total ? `${((this.myUnits() / total) * 100).toFixed(2).replace(/\.?0+$/, '')}%` : '0%';
  });
  readonly reserveLeft = computed(() => reserveRemaining(this.state()));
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
  /** Until the first venture is chosen and the founding decisions are made, only getting started and Settings are open. */
  readonly gettingStarted = computed(() => !!this.org() && (this.state().ventures.length === 0 || !this.foundingComplete()));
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
      const visit = await this.api<{ lastVisitAt: string | null }>('POST', '/api/visit');
      this.lastVisitAt.set(visit.lastVisitAt);
      const { state } = await this.api<{ state: OrgState }>('GET', '/api/state');
      this.state.set(state);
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

  private listen() {
    const es = new EventSource('/api/events');
    es.onopen = () => this.connected.set(true);
    es.onerror = () => this.connected.set(false);
    es.addEventListener('state', ev => this.state.set((JSON.parse((ev as MessageEvent).data) as { state: OrgState }).state));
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
        const { state } = await this.api<{ state: OrgState }>('POST', '/api/commands', { command: cmd });
        this.state.set(state);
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

  private async api<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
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
