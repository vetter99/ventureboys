import { DatabaseSync } from 'node:sqlite';
import { OrgState } from '@cw/domain';
import { config } from './config';

/**
 * Phase 1b persistence: SQLite on disk. The organization state is one row,
 * written in a transaction after every command (all-or-nothing).
 */
export class Db {
  private db = new DatabaseSync(config.dbFile);

  constructor() {
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
    this.db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)');
  }

  private get(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM kv WHERE key = ?').get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  private put(key: string, value: string) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
        .run(key, value, new Date().toISOString());
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  loadState(): OrgState | null {
    const raw = this.get('org-state');
    return raw ? (JSON.parse(raw) as OrgState) : null;
  }

  saveState(state: OrgState) {
    this.put('org-state', JSON.stringify(state));
  }

  /** D80: each owner's last visit, for "since you were last here". */
  getLastVisit(memberId: string | null): string | null {
    return (memberId && this.get(`last-visit:${memberId}`)) || this.get('last-visit');
  }

  setLastVisit(iso: string, memberId: string | null) {
    this.put(memberId ? `last-visit:${memberId}` : 'last-visit', iso);
  }

  /** D80: the secret in the invite link. Not part of the organization state, so it is never broadcast. */
  getInviteSecret(): string | null {
    return this.get('invite-secret');
  }

  setInviteSecret(secret: string) {
    this.put('invite-secret', secret);
  }

  /** D80: browsers that opened a valid invite link. Changing the link doesn't sign them out. */
  hasAccess(token: string): boolean {
    return !!token && this.get(`access:${token}`) !== null;
  }

  grantAccess(token: string) {
    this.put(`access:${token}`, new Date().toISOString());
  }

  /** Secrets (D60: the Claude API key). Server-only: never in org state, prompts, logs or the browser. */
  getSecret(name: string): string | null {
    return this.get(`secret:${name}`);
  }

  setSecret(name: string, value: string) {
    this.put(`secret:${name}`, value);
  }

  deleteSecret(name: string) {
    this.db.prepare('DELETE FROM kv WHERE key = ?').run(`secret:${name}`);
  }

  /** Starting over keeps the saved secrets, the invite link and who has access; disconnect removes the key. */
  clear() {
    this.db.exec("DELETE FROM kv WHERE key NOT LIKE 'secret:%' AND key NOT LIKE 'access:%' AND key <> 'invite-secret'");
  }
}
