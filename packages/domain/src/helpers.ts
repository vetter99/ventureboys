import { fail } from './errors';
import { outstanding } from './rules';
import { AchievementKey, CommandContext, HumanTask, OrgState, Proposal } from './types';

// ---------------------------------------------------------------- helpers

export const SHORT = 140;
export const LONG = 5000;

export function text(value: unknown, field: string, opts: { required?: boolean; max?: number } = {}): string {
  const v = typeof value === 'string' ? value.trim() : '';
  if (opts.required && !v) fail('invalid_input', `${field} is required.`);
  if (v.length > (opts.max ?? LONG)) fail('invalid_input', `${field} is too long (max ${opts.max ?? LONG} characters).`);
  return v;
}

export function int(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    fail('invalid_input', `${field} must be a whole number between ${min.toLocaleString('en-US')} and ${max.toLocaleString('en-US')}.`);
  }
  return value;
}

export function addHours(iso: string, hours: number): string {
  return new Date(new Date(iso).getTime() + hours * 3_600_000).toISOString();
}

export function audit(s: OrgState, ctx: CommandContext, eventType: string, subjectType: string, subjectId: string | null, summary: string, actorType: 'human' | 'system' | 'agent' = 'human'): string {
  const id = ctx.newId();
  s.audit.push({ id, actorType, actorId: actorType === 'human' ? ctx.actorId : null, eventType, subjectType, subjectId, summary, at: ctx.now });
  return id;
}

export function unlock(s: OrgState, ctx: CommandContext, key: AchievementKey, auditEventId: string | null) {
  if (s.achievements.some(a => a.key === key && a.memberId === ctx.actorId)) return;
  s.achievements.push({ key, memberId: ctx.actorId, auditEventId, unlockedAt: ctx.now });
}

export function getProposal(s: OrgState, id: string): Proposal {
  return s.proposals.find(p => p.id === id) ?? fail('not_found', 'Proposal not found.');
}

export function getTask(s: OrgState, id: string): HumanTask {
  return s.humanTasks.find(t => t.id === id) ?? fail('not_found', 'Human task not found.');
}

export function label(p: Proposal) {
  return `P-${String(p.number).padStart(3, '0')}`;
}

export function reserveCredits(s: OrgState, ctx: CommandContext, r: { scope: 'operations' | 'venture'; ventureId: string | null; proposalId: string | null; allowedUse: string; amount: number; expiresAt: string | null }) {
  const id = ctx.newId();
  s.reservations.push({ id, ...r, consumed: 0, released: 0, state: 'active', createdAt: ctx.now });
  s.creditJournal.push({ id: ctx.newId(), type: 'reserve', amount: r.amount, reservationId: id, reason: r.allowedUse, actorType: 'system', key: `reserve:${id}`, at: ctx.now });
  return id;
}

export function releaseReservation(s: OrgState, ctx: CommandContext, reservationId: string, reason: string, finalState: 'released' | 'expired') {
  const r = s.reservations.find(x => x.id === reservationId);
  if (!r || r.state !== 'active') return;
  const remaining = outstanding(r);
  r.released += remaining;
  r.state = finalState;
  if (remaining > 0) {
    s.creditJournal.push({ id: ctx.newId(), type: 'release', amount: remaining, reservationId: r.id, reason, actorType: 'system', key: `release:${r.id}`, at: ctx.now });
  }
}

