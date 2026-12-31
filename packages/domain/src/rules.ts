import {
  CharterRules, CharterVersion, CreditReservation, FoundingKey, Fraction, Mission, OrgState, ProofGoal, Proposal, ProposalAction,
  RewardTier, VentureStage, Vote,
} from './types';

export const INITIAL_CREDITS = 10_000;
export const INITIAL_SHARE_UNITS = 10_000; // 1,000 SH in tenths
export const FOUNDING_ALLOWANCE = 500;
export const UNITS_PER_SHARE = 10;

export const DEFAULT_RULES: CharterRules = {
  ordinaryThreshold: { num: 1, den: 2, strict: true },
  constitutionalThreshold: { num: 2, den: 3, strict: false },
  quorum: { num: 1, den: 2 },
  defaultDeadlineHours: 48,
  rewardTiersTenths: { small: 20, medium: 50, large: 100, exceptional: 200 },
  rewardReserveCapTenths: 900,
  creditPrices: { modelCall: 1, pageRead: 2, webSearch: 5 },
  runCaps: { toolCalls: 10, modelCalls: 20, minutes: 10 },
  dailySearchCap: 100,
};

export const ACTIVE_STAGES: VentureStage[] = ['DISCOVERY', 'VALIDATION', 'BUILD', 'PILOT', 'PAUSED'];
export const STAGE_ORDER: VentureStage[] = ['DISCOVERY', 'VALIDATION', 'BUILD', 'PILOT'];

// ---------- charter ----------

export function currentCharter(state: OrgState): CharterVersion {
  const c = state.charters[state.charters.length - 1];
  if (!c) throw new Error('No charter');
  return c;
}

export function categoryFor(action: ProposalAction) {
  return action.kind === 'AMEND_CHARTER' || action.kind === 'FOUNDING_DECISION' ? 'constitutional' : 'ordinary';
}

export const FOUNDING_KEYS: FoundingKey[] = ['mission', 'focus_areas', 'selection_criteria'];

/** D49: the direction decisions come before ideas. D50: they are now all of the founding decisions. */
export const DIRECTION_KEYS: FoundingKey[] = FOUNDING_KEYS;

export function directionComplete(state: OrgState): boolean {
  const d = state.founding?.decided ?? {};
  return DIRECTION_KEYS.every(k => !!d[k]);
}

export function foundingComplete(state: OrgState): boolean {
  const d = state.founding?.decided ?? {};
  return FOUNDING_KEYS.every(k => !!d[k]);
}

export function missionOf(state: OrgState): Mission | null {
  const m = state.founding?.decided?.mission?.value;
  return m && m.key === 'mission' ? m.mission : null;
}

export function requestedCreditsFor(action: ProposalAction): number {
  if (action.kind === 'CREATE_VENTURE') return action.budget;
  if (action.kind === 'AUTHORIZE_BUDGET') return action.amount;
  return 0;
}

// ---------- governance math (exact integers, never floats) ----------

export function thresholdMet(t: Fraction, approve: number, eligible: number): boolean {
  if (eligible <= 0) return false;
  return t.strict ? approve * t.den > t.num * eligible : approve * t.den >= t.num * eligible;
}

export function quorumMet(q: { num: number; den: number }, participated: number, eligible: number): boolean {
  if (eligible <= 0) return false;
  return participated * q.den >= q.num * eligible;
}

export interface Tally {
  approve: number;
  reject: number;
  abstain: number;
  participated: number;
  eligible: number;
  votersCount: number;
  eligibleCount: number;
  thresholdMet: boolean;
  quorumMet: boolean;
}

export function tally(p: Proposal, votes: Vote[]): Tally {
  const snap = p.snapshot;
  if (!snap) {
    return { approve: 0, reject: 0, abstain: 0, participated: 0, eligible: 0, votersCount: 0, eligibleCount: 0, thresholdMet: false, quorumMet: false };
  }
  const weight = new Map(snap.weights.map(w => [w.memberId, w.units]));
  let approve = 0, reject = 0, abstain = 0, votersCount = 0;
  for (const v of votes) {
    if (v.proposalId !== p.id) continue;
    const w = weight.get(v.memberId);
    if (w === undefined) continue; // not in snapshot = not eligible
    votersCount++;
    if (v.choice === 'approve') approve += w;
    else if (v.choice === 'reject') reject += w;
    else abstain += w;
  }
  const participated = approve + reject + abstain;
  return {
    approve, reject, abstain, participated,
    eligible: snap.eligibleUnits,
    votersCount,
    eligibleCount: snap.weights.length,
    thresholdMet: thresholdMet(snap.threshold, approve, snap.eligibleUnits),
    quorumMet: quorumMet(snap.quorum, participated, snap.eligibleUnits),
  };
}

export type Outcome = 'APPROVED' | 'REJECTED' | 'EXPIRED' | null;

/** Early-close evaluation while OPEN. Returns null if the vote stays open. */
export function evaluateOpen(t: Tally): Outcome {
  if (t.thresholdMet && t.quorumMet) return 'APPROVED';
  if (t.eligibleCount > 0 && t.votersCount === t.eligibleCount) return 'REJECTED';
  return null;
}

/** Outcome at the deadline. */
export function evaluateAtDeadline(t: Tally): Exclude<Outcome, null> {
  if (t.thresholdMet && t.quorumMet) return 'APPROVED';
  if (!t.quorumMet) return 'EXPIRED';
  return 'REJECTED';
}

export function describeFraction(f: Fraction): string {
  if (f.num === f.den) return 'all eligible weight';
  return `${f.strict ? 'more than' : 'at least'} ${f.num}/${f.den} of eligible weight`;
}

// ---------- credits ----------

export function outstanding(r: CreditReservation): number {
  return r.state === 'active' ? r.amount - r.consumed - r.released : 0;
}

export function creditSummary(state: OrgState) {
  let issued = 0, consumed = 0;
  for (const e of state.creditJournal) {
    if (e.type === 'issue') issued += e.amount;
    if (e.type === 'consume') consumed += e.amount;
  }
  const balance = issued - consumed;
  const reserved = state.reservations.reduce((s, r) => s + outstanding(r), 0);
  return { issued, balance, reserved, spent: consumed, available: balance - reserved };
}

// ---------- shares ----------

export function memberUnits(state: OrgState, memberId: string): number {
  return state.shareJournal.filter(e => e.memberId === memberId).reduce((s, e) => s + e.unitsDelta, 0);
}

export function outstandingUnits(state: OrgState): number {
  return state.shareJournal.reduce((s, e) => s + e.unitsDelta, 0);
}

export function reserveRemaining(state: OrgState): number {
  const r = state.rewardReserve;
  return r.capUnits - r.reservedUnits - r.issuedUnits;
}

export function tierUnits(rules: CharterRules, tier: RewardTier): number {
  return tier === 'none' ? 0 : rules.rewardTiersTenths[tier];
}

export function formatShares(units: number): string {
  const whole = Math.trunc(units / UNITS_PER_SHARE);
  const tenth = Math.abs(units % UNITS_PER_SHARE);
  return tenth === 0 ? whole.toLocaleString('en-US') : `${whole.toLocaleString('en-US')}.${tenth}`;
}

// ---------- ventures ----------

export function activeVenture(state: OrgState) {
  return state.ventures.find(v => ACTIVE_STAGES.includes(v.stage)) ?? null;
}

// ---------- customer proof (D50) ----------

export const DEFAULT_PROOF_GOAL: ProofGoal = { conversations: 10, confirmations: 5, commitments: 2 };
/** Stages in which the venture is still proving demand; building needs the proof goal met. */
export const TESTING_STAGES: VentureStage[] = ['DISCOVERY', 'VALIDATION'];

export interface ProofStatus {
  goal: ProofGoal;
  talked: number;
  confirmed: number;
  committed: number;
  /** testing: still gathering. met: enough confirmations and commitments. missed: all conversations done without meeting it. */
  state: 'testing' | 'met' | 'missed';
}

export function proofStatus(state: OrgState, ventureId: string): ProofStatus {
  const v = state.ventures.find(x => x.id === ventureId);
  const goal = v?.proofGoal ?? DEFAULT_PROOF_GOAL;
  const log = (state.conversations ?? []).filter(c => c.ventureId === ventureId);
  const talked = log.length;
  const confirmed = log.filter(c => c.confirmed).length;
  const committed = log.filter(c => c.committed).length;
  const met = confirmed >= goal.confirmations && committed >= goal.commitments;
  return { goal, talked, confirmed, committed, state: met ? 'met' : talked >= goal.conversations ? 'missed' : 'testing' };
}

export function proofCriteria(g: ProofGoal): { success: string; stop: string } {
  return {
    success: `${g.confirmations} of ${g.conversations} real conversations confirm the problem${g.commitments ? ` and ${g.commitments} make a real commitment` : ''}`,
    stop: `${g.conversations} conversations without ${g.confirmations} confirming the problem${g.commitments ? ` and ${g.commitments} committing` : ''}`,
  };
}
