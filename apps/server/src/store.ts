import { randomUUID } from 'node:crypto';
import { Command, OrgState, emptyState, execute, tickDue, upgradeState } from '@cw/domain';
import { Db } from './db';

export type ServerEvent =
  | { type: 'state'; state: OrgState; rev: number }
  | { type: 'activity'; runId: string | null; text: string };

/**
 * Single source of truth on the server. Commands run synchronously, one at a
 * time (Node is single-threaded and SQLite writes are synchronous), so there
 * are no interleaved writes. Every change is persisted, then broadcast.
 */
export class Store {
  readonly db = new Db();
  private listeners = new Set<(e: ServerEvent) => void>();
  /** Grows with every state change (time-based, so it keeps growing across restarts). Clients drop older states. */
  rev = Date.now();
  state: OrgState;

  constructor() {
    const saved = this.db.loadState();
    // Fill fields added after a state was first saved.
    this.state = saved ? upgradeState(saved) : emptyState();
  }

  founderId(): string | null {
    return this.state.members.find(m => m.founder)?.id ?? null;
  }

  /**
   * Throws DomainError on any rule violation; state is unchanged in that case.
   * D80: actorId is the signed-in owner. The agent runtime and system commands act as the founder.
   */
  dispatch(cmd: Command, actorId?: string, manual = false): OrgState {
    const next = execute(this.state, cmd, {
      now: new Date().toISOString(),
      newId: () => randomUUID(),
      actorId: actorId ?? this.founderId() ?? randomUUID(),
      manual,
    });
    this.db.saveState(next);
    this.state = next;
    this.rev = Math.max(this.rev + 1, Date.now());
    this.emit({ type: 'state', state: next, rev: this.rev });
    return next;
  }

  tickIfDue() {
    if (this.state.organization && tickDue(this.state, new Date().toISOString())) this.dispatch({ type: 'Tick' });
  }

  isMember(id: string | null | undefined): id is string {
    return !!id && this.state.members.some(m => m.id === id);
  }

  visit(memberId: string | null): string | null {
    const previous = this.db.getLastVisit(memberId);
    this.db.setLastVisit(new Date().toISOString(), memberId);
    return previous;
  }

  reset() {
    this.db.clear();
    this.state = emptyState();
    this.db.setLastVisit(new Date().toISOString(), null);
    this.rev = Math.max(this.rev + 1, Date.now());
    this.emit({ type: 'state', state: this.state, rev: this.rev });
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
