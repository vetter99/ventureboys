import { randomUUID } from 'node:crypto';
import { Command, OrgState, emptyState, execute, tickDue, upgradeState } from '@cw/domain';
import { Db } from './db';

export type ServerEvent =
  | { type: 'state'; state: OrgState }
  | { type: 'activity'; runId: string | null; text: string };

/**
 * Single source of truth on the server. Commands run synchronously, one at a
 * time (Node is single-threaded and SQLite writes are synchronous), so there
 * are no interleaved writes. Every change is persisted, then broadcast.
 */
export class Store {
  private db = new Db();
  private listeners = new Set<(e: ServerEvent) => void>();
  state: OrgState;

  constructor() {
    const saved = this.db.loadState();
    // Fill fields added after a state was first saved.
    this.state = saved ? upgradeState(saved) : emptyState();
  }

  founderId(): string | null {
    return this.state.members.find(m => m.founder)?.id ?? null;
  }

  /** Throws DomainError on any rule violation; state is unchanged in that case. */
  dispatch(cmd: Command): OrgState {
    const next = execute(this.state, cmd, {
      now: new Date().toISOString(),
      newId: () => randomUUID(),
      actorId: this.founderId() ?? randomUUID(),
    });
    this.db.saveState(next);
    this.state = next;
    this.emit({ type: 'state', state: next });
    return next;
  }

  tickIfDue() {
    if (this.state.organization && tickDue(this.state, new Date().toISOString())) this.dispatch({ type: 'Tick' });
  }

  visit(): string | null {
    const previous = this.db.getLastVisit();
    this.db.setLastVisit(new Date().toISOString());
    return previous;
  }

  reset() {
    this.db.clear();
    this.state = emptyState();
    this.db.setLastVisit(new Date().toISOString());
    this.emit({ type: 'state', state: this.state });
  }

  activity(runId: string | null, text: string) {
    this.emit({ type: 'activity', runId, text });
  }

  subscribe(fn: (e: ServerEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: ServerEvent) {
    for (const fn of this.listeners) {
      try { fn(e); } catch { /* a broken listener must not break commands */ }
    }
  }
}
