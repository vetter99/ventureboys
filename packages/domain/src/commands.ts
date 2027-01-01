import { fail, DomainError } from './errors';
import {
  ACTIVE_STAGES, DEFAULT_RULES, FOUNDING_ALLOWANCE, INITIAL_CREDITS, INITIAL_SHARE_UNITS, STAGE_ORDER,
  activeVenture, categoryFor, creditSummary, currentCharter, evaluateAtDeadline, evaluateOpen,
  DEFAULT_PROOF_GOAL, TESTING_STAGES, proofCriteria, proofStatus,
  formatShares, foundingComplete, directionComplete, memberUnits, thresholdMet, requestedCreditsFor, reserveRemaining, tally, tierUnits,
} from './rules';
import {
  AgentOutcome, AgentOutput, AgentPurpose, AgentRun, AgentStep, CharterChanges, Idea, IdeaBallot, IdeaDraft, IdeaVerdict, VentureDraft, CharterRules, CommandContext, FindingLabel, FounderProfile,
  FoundingValue, OrgState, ProofGoal, Proposal, ProposalAction, ProposalInput, ProposalSource, RewardTier, StartPath, TaskDraft, VentureStage, VoteChoice,
} from './types';

// ---------------------------------------------------------------- inputs


export type Command =
  | { type: 'CompleteSetup'; orgName: string; founderName: string; profile?: FounderProfile | null; startPath: StartPath; idea: string | null }
  | { type: 'UpdateProfile'; profile: FounderProfile }
  | { type: 'CreateProposal'; input: ProposalInput; source: ProposalSource; openNow: boolean; deadlineHours?: number | null }
  | { type: 'SponsorAndOpen'; proposalId: string; deadlineHours?: number | null }
  | { type: 'DismissDraft'; proposalId: string }
  | { type: 'CastVote'; proposalId: string; choice: VoteChoice; feedback: string | null }
  | { type: 'CancelProposal'; proposalId: string; reason: string }
  | { type: 'CommentOnProposal'; proposalId: string; body: string }
  | { type: 'Tick' }
  /** Owner-created tasks carry no share reward (D46). Rewards come from worker requests or an approved Rewarded task proposal. */
  | { type: 'PublishHumanTask'; task: TaskDraft; tier?: RewardTier }
  | { type: 'ClaimHumanTask'; taskId: string }
  | { type: 'SubmitEvidence'; taskId: string; evidence: string }
  | { type: 'SubmitProfileTask'; taskId: string; profile: FounderProfile }
  | { type: 'VerifyHumanTask'; taskId: string }
  | { type: 'RequestRevision'; taskId: string; note: string }
  | { type: 'RejectHumanTask'; taskId: string; note: string }
  | { type: 'CancelHumanTask'; taskId: string }
  | { type: 'AskQuestion'; prompt: string; options: string[] }
  | { type: 'AnswerQuestion'; questionId: string; answer: string }
  | { type: 'DismissQuestion'; questionId: string }
  | { type: 'AddFinding'; label: Exclude<FindingLabel, 'founder_evidence'>; statement: string; sourceUrl: string | null }
  | { type: 'AddArtifact'; title: string; artifactType: string; content: string }
  | { type: 'SetAgentPaused'; paused: boolean }
  // ----- agent runtime (issued by the server's agent worker, never by the browser) -----
  | { type: 'RequestNextStep' }
  | { type: 'RequestFoundingAdvice' }
  | { type: 'AddIdea'; idea: IdeaDraft }
  | { type: 'WithdrawIdea'; ideaId: string; reason?: string | null }
  | { type: 'RequestMoreIdeas' }
  | { type: 'LogConversation'; who: string; notes: string; confirmed: boolean; committed: boolean; taskId?: string | null }
  | { type: 'RemoveConversation'; conversationId: string }
  | { type: 'OpenIdeaBallot'; budget: number; deadlineHours?: number | null }
  | { type: 'CastIdeaBallot'; ballotId: string; ideaIds: string[] }
  | { type: 'CancelIdeaBallot'; ballotId: string; reason: string }
  | { type: 'StartAgentRun'; runId: string }
  | { type: 'RecordAgentStep'; runId: string; step: { kind: AgentStep['kind']; input: string; result: string; status: AgentStep['status'] }; cost: number }
  | { type: 'PersistAgentOutput'; runId: string; output: AgentOutput }
  | { type: 'FinishAgentRun'; runId: string; outcome: AgentOutcome; summary: string }
  | { type: 'CancelAgentRun'; runId: string }
  | { type: 'RetryAgentRun'; runId: string }
  | { type: 'MarkInterruptedRuns' };

/** Commands only the server-side agent worker may issue. The browser API rejects them. */
export const AGENT_ONLY_COMMANDS: Command['type'][] = ['StartAgentRun', 'RecordAgentStep', 'PersistAgentOutput', 'FinishAgentRun', 'MarkInterruptedRuns'];

import { FOUNDING_TITLES, describeFoundingValue, describeProofGoal } from './catalog';
import { SHORT, LONG, text, int, addHours, audit, unlock, getProposal, getTask, label, reserveCredits, releaseReservation } from './helpers';
import { outstanding } from './rules';

// ---------------------------------------------------------------- entry points

export function emptyState(): OrgState {
  return {
    schemaVersion: 1,
    organization: null,
    members: [],
    profile: null,
    charters: [],
    proposals: [],
    votes: [],
    comments: [],
    reservations: [],
    creditJournal: [],
    shareJournal: [],
    rewardReserve: { capUnits: 0, reservedUnits: 0, issuedUnits: 0 },
    ventures: [],
    findings: [],
    artifacts: [],
    humanTasks: [],
    questions: [],
    audit: [],
    achievements: [],
    agentRuns: [],
    founding: { decided: {}, advice: {} },
    ideas: [],
    ideaBallots: [],
    conversations: [],
    nextProposalNumber: 1,
  };
}

/**
 * Bring a saved state up to date: fill fields added later and move retired data (D50: the
 * validation bar left the founding track and became each venture's proof goal).
 */
export function upgradeState(saved: Partial<OrgState>, now: string = new Date().toISOString()): OrgState {
  const s = { ...emptyState(), ...saved } as OrgState;
  s.conversations = s.conversations ?? [];
  const decided = (s.founding?.decided ?? {}) as Record<string, { value: { conversations?: number; confirmations?: number; commitments?: number } } | undefined>;
  const bar = decided['validation_bar']?.value;
  const legacyGoal: ProofGoal | null = bar && bar.conversations && bar.confirmations
    ? { conversations: bar.conversations, confirmations: bar.confirmations, commitments: bar.commitments ?? 0 } : null;
  const oldTesting = (x: string | null | undefined) => x === 'DISCOVERY' || x === 'VALIDATION';
  for (const v of s.ventures) {
    if (oldTesting(v.stage)) v.stage = 'TESTING';
    if (oldTesting(v.stageBeforePause)) v.stageBeforePause = 'TESTING';
    if (!v.proofGoal) v.proofGoal = legacyGoal ?? { ...DEFAULT_PROOF_GOAL };
    if (v.proofSuggestion === undefined) v.proofSuggestion = null;
  }
  if (s.founding) {
    delete (s.founding.decided as Record<string, unknown>)['validation_bar'];
    delete (s.founding.advice as Record<string, unknown>)['validation_bar'];
  }
  for (const p of s.proposals) {
    const st = p.action as { kind: string; toStage?: string; pivotHypothesis?: string | null };
    if (st.kind === 'CHANGE_VENTURE_STAGE' && oldTesting(st.toStage)) {
      st.toStage = 'TESTING';
      // A move between the old Discovery and Validation stages no longer changes anything.
      if ((p.status === 'DRAFT' || p.status === 'OPEN') && !st.pivotHypothesis) { p.status = 'CANCELLED'; p.resolutionNote = 'Discovery and Validation are now one stage, Testing, so this vote no longer changes anything.'; p.resolvedAt = p.resolvedAt ?? now; }
    }
    const a = p.action as { kind: string; value?: { key?: string } };
    if (a.kind === 'FOUNDING_DECISION' && a.value?.key === 'validation_bar') {
      p.action = { kind: 'RECORD_DECISION' };
      if (p.status === 'DRAFT' || p.status === 'OPEN') { p.status = 'CANCELLED'; p.resolutionNote = 'The validation bar is now each venture\u2019s proof goal.'; }
    }
  }
  return s;
}

/**
 * Apply one command. Works on a copy: if any rule fails, a DomainError is thrown
 * and the input state is untouched (all-or-nothing, like a transaction).
 */
export function execute(state: OrgState, cmd: Command, ctx: CommandContext): OrgState {
  const s: OrgState = structuredClone(state);
  if (cmd.type !== 'CompleteSetup' && !s.organization) fail('not_set_up', 'Set up your organization first.');
  switch (cmd.type) {
    case 'CompleteSetup': completeSetup(s, cmd, ctx); break;
    case 'UpdateProfile': updateProfile(s, cmd.profile, ctx); break;
    case 'CreateProposal': createProposal(s, cmd, ctx); break;
    case 'SponsorAndOpen': openProposal(s, getProposal(s, cmd.proposalId), ctx, cmd.deadlineHours); break;
    case 'DismissDraft': dismissDraft(s, cmd.proposalId, ctx); break;
    case 'CastVote': castVote(s, cmd, ctx); break;
    case 'CancelProposal': cancelProposal(s, cmd.proposalId, cmd.reason, ctx); break;
    case 'CommentOnProposal': comment(s, cmd.proposalId, cmd.body, ctx); break;
    case 'Tick': tick(s, ctx); break;
    case 'PublishHumanTask':
      if (cmd.tier && cmd.tier !== 'none') fail('forbidden', 'Tasks you create carry no share reward. To offer one, propose a Rewarded task for the owners to vote on.');
      publishHumanTask(s, cmd.task, 'none', null, ctx);
      break;
    case 'ClaimHumanTask': claimTask(s, cmd.taskId, ctx); break;
    case 'SubmitEvidence': submitEvidence(s, cmd.taskId, cmd.evidence, ctx); break;
    case 'SubmitProfileTask': submitProfileTask(s, cmd.taskId, cmd.profile, ctx); break;
    case 'VerifyHumanTask': verifyTask(s, cmd.taskId, ctx); break;
    case 'RequestRevision': requestRevision(s, cmd.taskId, cmd.note, ctx); break;
    case 'RejectHumanTask': rejectTask(s, cmd.taskId, cmd.note, ctx); break;
    case 'CancelHumanTask': cancelTask(s, cmd.taskId, ctx); break;
    case 'AskQuestion': askQuestion(s, cmd.prompt, cmd.options, ctx); break;
    case 'AnswerQuestion': answerQuestion(s, cmd.questionId, cmd.answer, ctx); break;
    case 'DismissQuestion': dismissQuestion(s, cmd.questionId, ctx); break;
    case 'AddFinding': addFinding(s, cmd.label, cmd.statement, cmd.sourceUrl, ctx); break;
    case 'AddArtifact': addArtifact(s, cmd.title, cmd.artifactType, cmd.content, ctx); break;
    case 'SetAgentPaused': setAgentPaused(s, cmd.paused, ctx); break;
    case 'RequestNextStep': requestNextStep(s, ctx); break;
    case 'RequestFoundingAdvice': requestFoundingAdvice(s, ctx); break;
    case 'AddIdea': addIdea(s, cmd.idea, 'human', ctx); break;
    case 'WithdrawIdea': withdrawIdea(s, cmd.ideaId, cmd.reason ?? null, ctx); break;
    case 'RequestMoreIdeas': requestMoreIdeas(s, ctx); break;
    case 'LogConversation': logConversation(s, cmd, ctx); break;
    case 'RemoveConversation': removeConversation(s, cmd.conversationId, ctx); break;
    case 'OpenIdeaBallot': openIdeaBallot(s, cmd.budget, cmd.deadlineHours, ctx); break;
    case 'CastIdeaBallot': castIdeaBallot(s, cmd.ballotId, cmd.ideaIds, ctx); break;
    case 'CancelIdeaBallot': cancelIdeaBallot(s, cmd.ballotId, cmd.reason, ctx); break;
    case 'StartAgentRun': startRun(s, cmd.runId, ctx); break;
    case 'RecordAgentStep': recordStep(s, cmd.runId, cmd.step, cmd.cost, ctx); break;
    case 'PersistAgentOutput': persistOutput(s, cmd.runId, cmd.output, ctx); break;
    case 'FinishAgentRun': finishRun(s, cmd.runId, cmd.outcome, cmd.summary, ctx); break;
    case 'CancelAgentRun': cancelRun(s, cmd.runId, ctx); break;
    case 'RetryAgentRun': retryRun(s, cmd.runId, ctx); break;
    case 'MarkInterruptedRuns': markInterrupted(s, ctx); break;
    default: fail('invalid_input', 'Unknown command.');
  }
  return s;
}

/** True when Tick would change anything (avoids needless writes). */
export function tickDue(state: OrgState, now: string): boolean {
  return (state.ideaBallots ?? []).some(b => b.status === 'OPEN' && b.deadline !== null && b.deadline <= now)
    || state.proposals.some(p => p.status === 'OPEN' && p.deadline !== null && p.deadline <= now)
    || state.reservations.some(r => r.state === 'active' && r.expiresAt !== null && r.expiresAt <= now);
}

// ---------------------------------------------------------------- setup & profile

function cleanProfile(p: FounderProfile): FounderProfile {
  const out: FounderProfile = {
    skills: text(p.skills, 'Skills', { max: 2000 }),
    experience: text(p.experience, 'Experience', { max: 2000 }),
    problems: text(p.problems, 'Problems you have encountered', { max: 2000 }),
    customerAccess: text(p.customerAccess, 'Customer access', { max: 2000 }),
    assets: text(p.assets, 'Assets', { max: 2000 }),
    interests: text(p.interests, 'Interests', { max: 2000 }),
    constraints: text(p.constraints, 'Constraints', { max: 2000 }),
  };
  if (!Object.values(out).some(v => v)) fail('invalid_input', 'Fill in at least one part of your founder profile.');
  return out;
}

function completeSetup(s: OrgState, cmd: Extract<Command, { type: 'CompleteSetup' }>, ctx: CommandContext) {
  if (s.organization) fail('already_set_up', 'An organization already exists. Use Start over in Settings to begin again.');
  const name = text(cmd.orgName, 'Organization name', { required: true, max: 80 });
  const founderName = text(cmd.founderName, 'Your name', { required: true, max: 60 });
  const profile = cmd.profile ? cleanProfile(cmd.profile) : EMPTY_PROFILE;
  if (cmd.startPath !== 'discover' && cmd.startPath !== 'own_idea') fail('invalid_input', 'Choose how to start.');
  const idea = cmd.startPath === 'own_idea' ? text(cmd.idea, 'Your idea', { required: true, max: 2000 }) : null;

  s.members.push({ id: ctx.actorId, displayName: founderName, founder: true });
  s.organization = { id: ctx.newId(), name, mission: null, startPath: cmd.startPath, idea, agentPaused: false, createdAt: ctx.now };
  s.profile = profile;
  s.charters.push({ id: ctx.newId(), version: 1, rules: structuredClone(DEFAULT_RULES), effectiveAt: ctx.now, sourceProposalId: null });
  s.creditJournal.push({ id: ctx.newId(), type: 'issue', amount: INITIAL_CREDITS, reservationId: null, reason: 'Initial treasury', actorType: 'system', key: 'issue:initial', at: ctx.now });
  reserveCredits(s, ctx, { scope: 'operations', ventureId: null, proposalId: null, allowedUse: 'Founding allowance: initial discovery, drafting and next-step assessments', amount: FOUNDING_ALLOWANCE, expiresAt: null });
  s.shareJournal.push({ id: ctx.newId(), memberId: ctx.actorId, unitsDelta: INITIAL_SHARE_UNITS, sourceType: 'founding', sourceId: null, reason: 'Founding shares', reviewerId: null, key: 'issue:founding', at: ctx.now });
  s.rewardReserve = { capUnits: DEFAULT_RULES.rewardReserveCapTenths, reservedUnits: 0, issuedUnits: 0 };
  const ev = audit(s, ctx, 'charter_activated', 'organization', s.organization.id, `Charter activated for ${name}: 10,000 credits treasury (500-credit founding allowance), 1,000 shares to ${founderName}`);
  unlock(s, ctx, 'founder', ev);
  // D47: the profile is filled in during setup. The profile task (D32) remains only for setups without one.
  // D49: with a profile, workers start recommending the founding decisions right away.
  if (Object.values(profile).some(v => v)) { enqueueRun(s, ctx, 'founding_advice', 'Setup complete', null); return; }
  const units = tierUnits(DEFAULT_RULES, 'small');
  const taskId = ctx.newId();
  s.rewardReserve.reservedUnits += units;
  s.humanTasks.push({
    id: taskId, ventureId: null, title: 'Complete your founder profile',
    instructions: 'Describe your skills, experience, problems you have run into, people you can reach, resources and constraints. The workers use this to find opportunities where you have a real advantage.',
    evidenceRequirements: 'A completed founder profile. The problems you have run into matter most.',
    tier: 'small', rewardUnits: units, state: 'claimed', assigneeId: ctx.actorId, evidence: null, revisionNote: null,
    reviewerId: null, selfVerified: false, sourceProposalId: null, special: 'founder_profile', createdAt: ctx.now, verifiedAt: null,
  });
  audit(s, ctx, 'human_task_published', 'human_task', taskId, `Human task published: Complete your founder profile (${formatShares(units)} shares)`, 'system');
}

const EMPTY_PROFILE: FounderProfile = { skills: '', experience: '', problems: '', customerAccess: '', assets: '', interests: '', constraints: '' };

function profileText(p: FounderProfile): string {
  const rows: [string, string][] = [['Skills', p.skills], ['Experience', p.experience], ['Problems', p.problems], ['Customer access', p.customerAccess], ['Assets', p.assets], ['Interests', p.interests], ['Constraints', p.constraints]];
  return rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
}

function updateProfile(s: OrgState, profile: FounderProfile, ctx: CommandContext) {
  s.profile = cleanProfile(profile);
  audit(s, ctx, 'profile_updated', 'profile', null, 'Founder profile updated');
}

function setAgentPaused(s: OrgState, paused: boolean, ctx: CommandContext) {
  s.organization!.agentPaused = paused;
  audit(s, ctx, paused ? 'agent_paused' : 'agent_resumed', 'organization', s.organization!.id, paused ? 'Workers paused' : 'Workers resumed');
}

// ---------------------------------------------------------------- proposals

function validStage(x: unknown): x is VentureStage {
  return ['TESTING', 'BUILD', 'PILOT', 'PAUSED', 'STOPPED', 'COMPLETED'].includes(x as string);
}

function validateRules(changes: CharterChanges, base: CharterRules): CharterRules {
  const merged: CharterRules = { ...structuredClone(base), ...structuredClone(changes) };
  for (const [name, f] of [['Ordinary threshold', merged.ordinaryThreshold], ['Constitutional threshold', merged.constitutionalThreshold]] as const) {
    int(f.num, `${name} numerator`, 1, 100); int(f.den, `${name} denominator`, 1, 100);
    if (f.num > f.den) fail('invalid_input', `${name} can't exceed 100%.`);
  }
  int(merged.quorum.num, 'Quorum numerator', 0, 100); int(merged.quorum.den, 'Quorum denominator', 1, 100);
  if (merged.defaultDeadlineHours !== null) int(merged.defaultDeadlineHours, 'Default deadline (hours)', 1, 720);
  for (const k of ['small', 'medium', 'large', 'exceptional'] as const) int(merged.rewardTiersTenths[k], `Reward tier ${k}`, 1, 10_000);
  int(merged.rewardReserveCapTenths, 'Reward reserve', 0, 1_000_000);
  for (const k of ['modelCall', 'pageRead', 'webSearch'] as const) int(merged.creditPrices[k], `Price ${k}`, 0, 1000);
  int(merged.runCaps.toolCalls, 'Tool calls per run', 1, 200);
  int(merged.runCaps.modelCalls, 'Model calls per run', 1, 500);
  int(merged.runCaps.minutes, 'Minutes per run', 1, 120);
  int(merged.dailySearchCap, 'Daily search cap', 0, 10_000);
  return merged;
}

function cleanAction(s: OrgState, a: ProposalAction): ProposalAction {
  switch (a?.kind) {
    case 'CREATE_VENTURE': {
      const v = a.venture ?? ({} as never);
      return {
        kind: a.kind,
        budget: int(a.budget, 'Research budget', 0, 1_000_000),
        venture: {
          name: text(v.name, 'Venture name', { required: true, max: 80 }),
          customer: text(v.customer, 'Target customer', { required: true, max: 1000 }),
          problem: text(v.problem, 'Problem', { required: true, max: 2000 }),
          hypothesis: text(v.hypothesis, 'Hypothesis', { required: true, max: 2000 }),
          founderFit: text(v.founderFit, 'Founder fit', { max: 2000 }),
          validationPlan: text(v.validationPlan, 'Validation plan', { max: 3000 }),
          successCriteria: text(v.successCriteria, 'Venture success criteria', { max: 2000 }),
          stopCriteria: text(v.stopCriteria, 'Venture stop criteria', { max: 2000 }),
        },
      };
    }
    case 'AUTHORIZE_BUDGET':
      if (a.scope !== 'venture' && a.scope !== 'operations') fail('invalid_input', 'Choose what the budget is for.');
      return {
        kind: a.kind, scope: a.scope,
        amount: int(a.amount, 'Amount', 1, 1_000_000),
        allowedUse: text(a.allowedUse, 'Allowed use', { required: true, max: 500 }),
        expiresInDays: a.expiresInDays === null ? null : int(a.expiresInDays, 'Expiry (days)', 1, 365),
      };
    case 'CHANGE_VENTURE_STAGE': {
      if (!s.ventures.some(v => v.id === a.ventureId)) fail('not_found', 'Venture not found.');
      if (!validStage(a.toStage)) fail('invalid_input', 'Choose a valid stage.');
      const pivot = a.pivotHypothesis === null ? null : text(a.pivotHypothesis, 'New hypothesis', { required: true, max: 2000 });
      return { kind: a.kind, ventureId: a.ventureId, toStage: a.toStage, pivotHypothesis: pivot };
    }
    case 'REWARD_EXCEPTION':
      return { kind: a.kind, task: cleanTask(a.task), rewardTenths: int(a.rewardTenths, 'Reward', 1, 10_000) };
    case 'AMEND_CHARTER': {
      if (!a.changes || Object.keys(a.changes).length === 0) fail('invalid_input', 'List at least one charter change.');
      validateRules(a.changes, currentCharter(s).rules);
      return { kind: a.kind, changes: structuredClone(a.changes) };
    }
    case 'FOUNDING_DECISION':
      return { kind: a.kind, value: cleanFoundingValue(a.value) };
    case 'SET_PROOF_GOAL':
      if (!s.ventures.some(v => v.id === a.ventureId)) fail('not_found', 'Venture not found.');
      return { kind: a.kind, ventureId: a.ventureId, goal: cleanProofGoal(a.goal) };
    case 'RECORD_DECISION':
      return { kind: a.kind };
    default:
      return fail('invalid_input', 'Choose what this proposal does.');
  }
}

function checkTransition(from: VentureStage, to: VentureStage, pivot: boolean, beforePause: VentureStage | null) {
  if (from === 'STOPPED' || from === 'COMPLETED') fail('invalid_state', 'This venture is archived.');
  if (to === 'STOPPED' || to === 'COMPLETED') return;
  if (from === 'PAUSED') {
    if (to !== beforePause) fail('invalid_state', `A paused venture can only resume to ${beforePause ?? 'its previous stage'}, or be stopped or completed.`);
    return;
  }
  if (to === from && !pivot) fail('invalid_state', `The venture is already in ${from}.`);
}

/** Rules that must hold both when a proposal opens and when it executes. */
function checkPreconditions(s: OrgState, a: ProposalAction) {
  switch (a.kind) {
    case 'CREATE_VENTURE': {
      const active = activeVenture(s);
      if (active) fail('venture_already_active', `“${active.name}” is still active. Only one venture can be active at a time; stop or complete it first.`);
      break;
    }
    case 'AUTHORIZE_BUDGET':
      if (a.scope === 'venture' && !activeVenture(s)) fail('no_active_venture', 'There is no active venture to fund.');
      break;
    case 'CHANGE_VENTURE_STAGE': {
      const v = s.ventures.find(x => x.id === a.ventureId) ?? fail('not_found', 'Venture not found.');
      checkTransition(v.stage, a.toStage, a.pivotHypothesis !== null, v.stageBeforePause);
      checkProofForBuild(s, v.id, v.stage, a.toStage);
      break;
    }
    case 'SET_PROOF_GOAL': {
      const v = s.ventures.find(x => x.id === a.ventureId) ?? fail('not_found', 'Venture not found.');
      if (!TESTING_STAGES.includes(v.stage)) fail('invalid_state', `The proof goal applies while a venture is in Testing; “${v.name}” is in ${v.stage.toLowerCase()}.`);
      break;
    }
    case 'REWARD_EXCEPTION':
      if (reserveRemaining(s) < a.rewardTenths) fail('reserve_exhausted', `The reward reserve has ${formatShares(reserveRemaining(s))} shares left, not enough for ${formatShares(a.rewardTenths)} shares.`);
      break;
    case 'AMEND_CHARTER': {
      const merged = validateRules(a.changes, currentCharter(s).rules);
      const used = s.rewardReserve.reservedUnits + s.rewardReserve.issuedUnits;
      if (merged.rewardReserveCapTenths < used) fail('invalid_input', `The reward reserve can't go below the ${formatShares(used)} shares already reserved or issued.`);
      break;
    }
  }
}

function checkCredits(s: OrgState, amount: number) {
  const { available } = creditSummary(s);
  if (amount > available) fail('insufficient_credits', `This needs ${amount.toLocaleString('en-US')} credits but only ${available.toLocaleString('en-US')} credits are available.`);
}

function createProposal(s: OrgState, cmd: Extract<Command, { type: 'CreateProposal' }>, ctx: CommandContext) {
  if (cmd.source !== 'human' && cmd.source !== 'agent_manual') fail('forbidden', 'Agent proposals come only through the agent runtime.');
  const p = buildDraft(s, cmd.input, cmd.source, ctx);
  if (cmd.openNow && cmd.source === 'human') openProposal(s, p, ctx, cmd.deadlineHours);
}

function buildDraft(s: OrgState, i: ProposalInput, source: ProposalSource, ctx: CommandContext, selfReviewNotes: string | null = null): Proposal {
  const action = cleanAction(s, i.action);
  const citations = (i.citations ?? []).map(c => text(c, 'Citation', { max: 500 })).filter(Boolean);
  if (citations.length > 30) fail('invalid_input', 'Too many citations (max 30).');
  const p: Proposal = {
    id: ctx.newId(),
    number: s.nextProposalNumber,
    source,
    authorId: source === 'agent' ? 'agent' : ctx.actorId,
    sponsorId: null,
    category: categoryFor(action),
    title: text(i.title, 'Title', { required: true, max: SHORT }),
    summary: text(i.summary, 'Summary', { required: true, max: 1000 }),
    rationale: text(i.rationale, 'Rationale', { max: LONG }),
    action,
    requestedCredits: requestedCreditsFor(action),
    citations,
    risks: text(i.risks, 'Risks', { max: LONG }),
    successCriteria: text(i.successCriteria, 'Success criteria', { max: 2000 }),
    stopCriteria: text(i.stopCriteria, 'Stop criteria', { max: 2000 }),
    selfReviewNotes: selfReviewNotes ? text(selfReviewNotes, 'Self-review notes', { max: 3000 }) : null,
    status: 'DRAFT',
    executionStatus: 'NONE',
    executionError: null,
    snapshot: null,
    createdAt: ctx.now,
    openedAt: null,
    deadline: null,
    resolvedAt: null,
    resolutionNote: null,
  };
  s.nextProposalNumber++;
  s.proposals.push(p);
  const note = p.source === 'agent_manual' ? ' (agent draft, entered manually)' : p.source === 'agent' ? ' by the workers' : '';
  audit(s, ctx, 'proposal_created', 'proposal', p.id, `${label(p)} drafted${note}: ${p.title}`, p.source === 'agent' ? 'agent' : 'human');
  return p;
}

function openProposal(s: OrgState, p: Proposal, ctx: CommandContext, deadlineHours?: number | null) {
  if (p.status !== 'DRAFT') fail('invalid_state', `${label(p)} is ${p.status.toLowerCase()}, not a draft.`);
  checkPreconditions(s, p.action);
  checkCredits(s, p.requestedCredits);
  const charter = currentCharter(s);
  const weights = s.members.map(m => ({ memberId: m.id, units: memberUnits(s, m.id) })).filter(w => w.units > 0);
  const hours = deadlineHours === undefined ? charter.rules.defaultDeadlineHours : deadlineHours;
  if (hours !== null) int(hours, 'Deadline (hours)', 1, 720);
  p.snapshot = {
    rulesVersion: charter.version,
    threshold: structuredClone(p.category === 'constitutional' ? charter.rules.constitutionalThreshold : charter.rules.ordinaryThreshold),
    quorum: structuredClone(charter.rules.quorum),
    weights,
    eligibleUnits: weights.reduce((sum, w) => sum + w.units, 0),
  };
  p.status = 'OPEN';
  p.openedAt = ctx.now;
  p.deadline = hours === null ? null : addHours(ctx.now, hours);
  p.sponsorId = ctx.actorId;
  audit(s, ctx, 'proposal_opened', 'proposal', p.id, `${label(p)} opened for voting${p.source === 'agent_manual' ? ' (sponsored)' : ''}: ${p.title}`);
}

function dismissDraft(s: OrgState, id: string, ctx: CommandContext) {
  const p = getProposal(s, id);
  if (p.status !== 'DRAFT') fail('invalid_state', 'Only drafts can be dismissed.');
  p.status = 'DISMISSED';
  p.resolvedAt = ctx.now;
  audit(s, ctx, 'proposal_dismissed', 'proposal', p.id, `${label(p)} dismissed: ${p.title}`);
}

function cancelProposal(s: OrgState, id: string, reason: string, ctx: CommandContext) {
  const p = getProposal(s, id);
  if (p.status !== 'DRAFT' && p.status !== 'OPEN') fail('invalid_state', 'Only drafts and open proposals can be cancelled.');
  const why = text(reason, 'Reason', { required: p.status === 'OPEN', max: 1000 });
  p.status = 'CANCELLED';
  p.resolvedAt = ctx.now;
  p.resolutionNote = why || null;
  audit(s, ctx, 'proposal_cancelled', 'proposal', p.id, `${label(p)} cancelled${why ? `: ${why}` : ''}`);
}

function comment(s: OrgState, id: string, body: string, ctx: CommandContext) {
  const p = getProposal(s, id);
  if (p.status === 'DISMISSED') fail('invalid_state', 'This draft was dismissed.');
  s.comments.push({ id: ctx.newId(), proposalId: p.id, memberId: ctx.actorId, body: text(body, 'Comment', { required: true, max: 2000 }), createdAt: ctx.now });
}

function castVote(s: OrgState, cmd: Extract<Command, { type: 'CastVote' }>, ctx: CommandContext) {
  const p = getProposal(s, cmd.proposalId);
  if (p.status !== 'OPEN') fail('invalid_state', 'Voting is closed on this proposal.');
  if (!p.snapshot?.weights.some(w => w.memberId === ctx.actorId)) fail('not_eligible', 'You held no voting weight when this proposal opened.');
  if (!['approve', 'reject', 'abstain'].includes(cmd.choice)) fail('invalid_input', 'Choose approve, reject or abstain.');
  const feedback = text(cmd.feedback, 'Feedback', { max: 2000 }) || null;
  const existing = s.votes.find(v => v.proposalId === p.id && v.memberId === ctx.actorId);
  if (existing) {
    existing.choice = cmd.choice; existing.feedback = feedback; existing.revisedAt = ctx.now;
  } else {
    s.votes.push({ proposalId: p.id, memberId: ctx.actorId, choice: cmd.choice, feedback, castAt: ctx.now, revisedAt: null });
  }
  const ev = audit(s, ctx, 'vote_cast', 'proposal', p.id, `${existing ? 'Vote revised' : 'Voted'} ${cmd.choice} on ${label(p)}`);
  unlock(s, ctx, 'first_vote', ev);
  const outcome = evaluateOpen(tally(p, s.votes));
  if (outcome) resolve(s, p, outcome, ctx, 'human');
  if ((p.status as string) === 'REJECTED' && p.source === 'agent' && feedback) enqueueRun(s, ctx, 'redraft', `${label(p)} rejected with feedback`, p.id);
}

function resolve(s: OrgState, p: Proposal, outcome: 'APPROVED' | 'REJECTED' | 'EXPIRED', ctx: CommandContext, actor: 'human' | 'system') {
  p.status = outcome;
  p.resolvedAt = ctx.now;
  audit(s, ctx, 'proposal_resolved', 'proposal', p.id, `${label(p)} ${outcome.toLowerCase()}: ${p.title}`, actor);
  if (outcome === 'APPROVED') executeApproved(s, p, ctx);
}

function executeApproved(s: OrgState, p: Proposal, ctx: CommandContext) {
  if (p.executionStatus === 'COMPLETED' || p.executionStatus === 'FAILED') return; // idempotent
  p.executionStatus = 'EXECUTING';
  try {
    // Validate everything first, then mutate, so a failure leaves no partial effect.
    checkPreconditions(s, p.action);
    checkCredits(s, p.requestedCredits);
  } catch (e) {
    if (!(e instanceof DomainError)) throw e;
    p.executionStatus = 'FAILED';
    p.executionError = `${e.code}: ${e.message}`;
    audit(s, ctx, 'execution_failed', 'proposal', p.id, `${label(p)} was approved but could not execute: ${e.message}`, 'system');
    return;
  }
  applyAction(s, p, ctx);
  p.executionStatus = 'COMPLETED';
  const a = p.action;
  if (a.kind === 'CREATE_VENTURE' || (a.kind === 'AUTHORIZE_BUDGET' && a.scope === 'venture')
    || (a.kind === 'CHANGE_VENTURE_STAGE' && ['TESTING', 'BUILD', 'PILOT'].includes(a.toStage))) {
    enqueueRun(s, ctx, 'execute', `${label(p)} approved`, p.id);
  } else if (a.kind === 'CHANGE_VENTURE_STAGE' && (a.toStage === 'STOPPED' || a.toStage === 'COMPLETED')) {
    enqueueRun(s, ctx, 'next_step', `${label(p)} approved: venture ${a.toStage.toLowerCase()}`, p.id);
  }
}

function createVenture(s: OrgState, ctx: CommandContext, v: VentureDraft, budget: number, src: { proposalId: string | null; ballotId: string | null }): string {
  const id = ctx.newId();
  const goal = { ...DEFAULT_PROOF_GOAL };
  const c = proofCriteria(goal);
  v = { ...v, successCriteria: v.successCriteria || c.success, stopCriteria: v.stopCriteria || c.stop };
  s.ventures.push({ id, ...v, proofGoal: goal, proofSuggestion: null, stage: 'TESTING', stageBeforePause: null, pivots: [], createdByProposalId: src.proposalId, createdByBallotId: src.ballotId, createdAt: ctx.now, archivedAt: null });
  if (budget > 0) reserveCredits(s, ctx, { scope: 'venture', ventureId: id, proposalId: src.proposalId, allowedUse: `Research and validation for ${v.name}`, amount: budget, expiresAt: null });
  const ev = audit(s, ctx, 'venture_created', 'venture', id, `Venture created: ${v.name}${budget > 0 ? ` (${budget.toLocaleString('en-US')} credits reserved)` : ''}`, 'system');
  unlock(s, ctx, 'first_venture', ev);
  return id;
}

function applyAction(s: OrgState, p: Proposal, ctx: CommandContext) {
  const a = p.action;
  switch (a.kind) {
    case 'CREATE_VENTURE':
      createVenture(s, ctx, a.venture, a.budget, { proposalId: p.id, ballotId: null });
      break;
    case 'AUTHORIZE_BUDGET': {
      const v = a.scope === 'venture' ? activeVenture(s) : null;
      reserveCredits(s, ctx, {
        scope: a.scope, ventureId: v?.id ?? null, proposalId: p.id, allowedUse: a.allowedUse, amount: a.amount,
        expiresAt: a.expiresInDays === null ? null : addHours(ctx.now, a.expiresInDays * 24),
      });
      audit(s, ctx, 'budget_reserved', 'proposal', p.id, `${a.amount.toLocaleString('en-US')} credits reserved for ${v ? v.name : 'operations'}`, 'system');
      break;
    }
    case 'CHANGE_VENTURE_STAGE': {
      const v = s.ventures.find(x => x.id === a.ventureId)!;
      const hadEvidence = s.findings.some(f => f.ventureId === v.id && f.label === 'founder_evidence');
      const from = v.stage;
      if (a.pivotHypothesis !== null) {
        v.pivots.push({ at: ctx.now, previousHypothesis: v.hypothesis, proposalId: p.id });
        v.hypothesis = a.pivotHypothesis;
      }
      if (a.toStage === 'PAUSED') v.stageBeforePause = from;
      if (from === 'PAUSED') v.stageBeforePause = null;
      v.stage = a.toStage;
      if (a.toStage === 'STOPPED' || a.toStage === 'COMPLETED') {
        v.archivedAt = ctx.now;
        for (const r of s.reservations.filter(r => r.ventureId === v.id && r.state === 'active')) {
          releaseReservation(s, ctx, r.id, `${v.name} ${a.toStage.toLowerCase()}`, 'released');
        }
        for (const t of s.humanTasks.filter(t => t.ventureId === v.id && (t.state === 'open' || t.state === 'claimed'))) {
          t.state = 'cancelled';
          s.rewardReserve.reservedUnits -= t.rewardUnits;
        }
      }
      const verb = a.pivotHypothesis !== null ? `pivoted (${from} → ${a.toStage})` : `${from} → ${a.toStage}`;
      const ev = audit(s, ctx, 'venture_stage_changed', 'venture', v.id, `${v.name}: ${verb}`, 'system');
      if (hadEvidence) unlock(s, ctx, 'evidence_based', ev);
      if (a.pivotHypothesis !== null || a.toStage === 'STOPPED') unlock(s, ctx, 'pivot', ev);
      break;
    }
    case 'REWARD_EXCEPTION':
      publishHumanTask(s, a.task, 'exceptional', { proposalId: p.id, units: a.rewardTenths }, ctx);
      break;
    case 'AMEND_CHARTER': {
      const prev = currentCharter(s);
      const rules = validateRules(a.changes, prev.rules);
      s.charters.push({ id: ctx.newId(), version: prev.version + 1, rules, effectiveAt: ctx.now, sourceProposalId: p.id });
      s.rewardReserve.capUnits = rules.rewardReserveCapTenths;
      audit(s, ctx, 'charter_amended', 'charter', null, `Charter amended to version ${prev.version + 1} by ${label(p)}`, 'system');
      break;
    }
    case 'FOUNDING_DECISION': {
      const wasComplete = foundingComplete(s);
      s.founding.decided[a.value.key] = { value: a.value, proposalId: p.id, decidedAt: ctx.now };
      if (a.value.key === 'mission') s.organization!.mission = a.value.mission;
      audit(s, ctx, 'founding_decided', 'founding', a.value.key, `Founding decision: ${FOUNDING_TITLES[a.value.key]} = ${describeFoundingValue(a.value)}`, 'system');
      if (!wasComplete && foundingComplete(s)) {
        audit(s, ctx, 'founding_complete', 'founding', null, 'Founding track complete. Workers can start venture work.', 'system');
        if (activeVenture(s)) enqueueRun(s, ctx, 'execute', 'Founding track complete', null);
      }
      break;
    }
    case 'SET_PROOF_GOAL': {
      const v = s.ventures.find(x => x.id === a.ventureId)!;
      v.proofGoal = { ...a.goal };
      const c = proofCriteria(a.goal);
      v.successCriteria = c.success; v.stopCriteria = c.stop;
      audit(s, ctx, 'proof_goal_set', 'venture', v.id, `${v.name}: proof goal set to ${describeProofGoal(a.goal)}`, 'system');
      break;
    }
    case 'RECORD_DECISION':
      break;
  }
}

/** D50: a venture can't move from testing to building until its proof goal is met. */
function checkProofForBuild(s: OrgState, ventureId: string, from: VentureStage, to: VentureStage) {
  if (!TESTING_STAGES.includes(from) || TESTING_STAGES.includes(to) || to === 'PAUSED' || to === 'STOPPED' || to === 'COMPLETED') return;
  const p = proofStatus(s, ventureId);
  if (p.state !== 'met') {
    fail('invalid_state', `Not enough customer proof to build yet: ${p.confirmed} of ${p.goal.confirmations} confirmations and ${p.committed} of ${p.goal.commitments} commitments from ${p.talked} conversations. Keep testing, change the proof goal by vote, pivot or stop.`);
  }
}

export function cleanProofGoal(g: ProofGoal): ProofGoal {
  const conversations = int(g?.conversations, 'Conversations', 3, 100);
  const confirmations = int(g?.confirmations, 'Confirmations', 1, conversations);
  const commitments = int(g?.commitments ?? 0, 'Commitments', 0, confirmations);
  return { conversations, confirmations, commitments };
}

function logConversation(s: OrgState, cmd: Extract<Command, { type: 'LogConversation' }>, ctx: CommandContext) {
  const v = activeVenture(s) ?? fail('no_active_venture', 'There is no active venture to log a conversation for.');
  const who = text(cmd.who, 'Who you talked to', { required: true, max: 120 });
  const notes = text(cmd.notes, 'What they said', { required: true, max: 2000 });
  const committed = !!cmd.committed;
  const confirmed = !!cmd.confirmed || committed; // committing implies they have the problem
  const taskId = cmd.taskId ? (s.humanTasks.find(t => t.id === cmd.taskId)?.id ?? fail('not_found', 'Task not found.')) : null;
  const before = proofStatus(s, v.id).state;
  const id = ctx.newId();
  s.conversations.push({ id, ventureId: v.id, who, notes, confirmed, committed, taskId, loggedBy: ctx.actorId, at: ctx.now });
  const after = proofStatus(s, v.id);
  const ev = audit(s, ctx, 'conversation_logged', 'venture', v.id, `Conversation logged for ${v.name}${committed ? ': committed' : confirmed ? ': confirmed the problem' : ''} (${after.talked} of ${after.goal.conversations})`);
  unlock(s, ctx, 'evidence_based', ev);
  if (before !== after.state && TESTING_STAGES.includes(v.stage)) {
    if (after.state === 'met') audit(s, ctx, 'proof_goal_met', 'venture', v.id, `${v.name}: proof goal met. The owners can vote to build, keep testing or stop.`, 'system');
    if (after.state === 'missed') audit(s, ctx, 'proof_goal_missed', 'venture', v.id, `${v.name}: ${after.talked} conversations without meeting the proof goal. The owners can keep testing, pivot or stop.`, 'system');
  }
}

function removeConversation(s: OrgState, id: string, ctx: CommandContext) {
  const i = s.conversations.findIndex(c => c.id === id);
  if (i < 0) fail('not_found', 'Conversation not found.');
  const c = s.conversations[i];
  if (c.loggedBy !== ctx.actorId) fail('forbidden', 'Only the owner who logged a conversation can remove it.');
  s.conversations.splice(i, 1);
  audit(s, ctx, 'conversation_removed', 'venture', c.ventureId, `Conversation removed (${c.who})`);
}

export function cleanFoundingValue(v: FoundingValue): FoundingValue {
  const additions = (v?.additions ?? []).map(x => text(x, 'Your addition', { max: 300 })).filter(Boolean);
  if (additions.length > 10) fail('invalid_input', 'Add at most 10 of your own items per decision.');
  const extra = additions.length ? { additions } : {};
  switch (v?.key) {
    case 'mission':
      if (!['for_profit', 'philanthropy', 'hybrid', 'experimental'].includes(v.mission)) fail('invalid_input', 'Choose a mission.');
      return { key: 'mission', mission: v.mission, ...extra };
    case 'focus_areas': {
      const areas = (v.areas ?? []).map(x => text(x, 'Focus area', { max: 120 })).filter(Boolean);
      if (areas.length < 1 || areas.length > 5) fail('invalid_input', 'Name 1 to 5 areas.');
      return { key: 'focus_areas', areas, ...extra };
    }
    case 'selection_criteria': {
      const criteria = (v.criteria ?? []).map(x => text(x, 'Criterion', { max: 200 })).filter(Boolean);
      if (criteria.length < 1 || criteria.length > 15) fail('invalid_input', 'Choose 1 to 15 criteria.');
      return { key: 'selection_criteria', criteria, ...extra };
    }
    default:
      return fail('invalid_input', 'Unknown founding decision.');
  }
}

function tick(s: OrgState, ctx: CommandContext) {
  for (const b of s.ideaBallots ?? []) {
    if (b.status === 'OPEN' && b.deadline !== null && b.deadline <= ctx.now) resolveIdeaBallot(s, b, ctx, true);
  }
  for (const p of s.proposals) {
    if (p.status === 'OPEN' && p.deadline !== null && p.deadline <= ctx.now) {
      resolve(s, p, evaluateAtDeadline(tally(p, s.votes)), ctx, 'system');
    }
  }
  for (const r of s.reservations) {
    if (r.state === 'active' && r.expiresAt !== null && r.expiresAt <= ctx.now) {
      releaseReservation(s, ctx, r.id, 'Reservation expired', 'expired');
      audit(s, ctx, 'reservation_expired', 'reservation', r.id, `Reservation expired; unused credits returned to the treasury`, 'system');
    }
  }
}

// ---------------------------------------------------------------- human tasks

function cleanTask(t: TaskDraft): TaskDraft {
  return {
    title: text(t?.title, 'Task title', { required: true, max: SHORT }),
    instructions: text(t?.instructions, 'Instructions', { required: true, max: LONG }),
    evidenceRequirements: text(t?.evidenceRequirements, 'Evidence required', { required: true, max: 2000 }),
  };
}

function publishHumanTask(s: OrgState, draft: TaskDraft, tier: RewardTier, exception: { proposalId: string; units: number } | null, ctx: CommandContext) {
  if (tier === 'exceptional' && !exception) fail('forbidden', 'Exceptional rewards need an approved Reward exception proposal.');
  if (!['none', 'small', 'medium', 'large', 'exceptional'].includes(tier)) fail('invalid_input', 'Choose a reward tier.');
  const task = cleanTask(draft);
  const units = exception ? exception.units : tierUnits(currentCharter(s).rules, tier);
  if (reserveRemaining(s) < units) fail('reserve_exhausted', `The reward reserve has ${formatShares(reserveRemaining(s))} shares left, not enough for this ${formatShares(units)} shares reward.`);
  const id = ctx.newId();
  s.rewardReserve.reservedUnits += units;
  s.humanTasks.push({
    id, ventureId: activeVenture(s)?.id ?? null, ...task, tier, rewardUnits: units, state: 'open',
    assigneeId: null, evidence: null, revisionNote: null, reviewerId: null, selfVerified: false,
    sourceProposalId: exception?.proposalId ?? null, special: null, createdAt: ctx.now, verifiedAt: null,
  });
  audit(s, ctx, 'human_task_published', 'human_task', id, `Human task published: ${task.title}${units ? ` (${formatShares(units)} shares)` : ' (no reward)'}`, exception ? 'system' : 'human');
}

function claimTask(s: OrgState, id: string, ctx: CommandContext) {
  const t = getTask(s, id);
  if (t.state !== 'open') fail('invalid_state', 'This task is not open for claiming.');
  t.state = 'claimed'; t.assigneeId = ctx.actorId;
  audit(s, ctx, 'human_task_claimed', 'human_task', t.id, `Claimed: ${t.title}`);
}

function submitEvidence(s: OrgState, id: string, evidence: string, ctx: CommandContext) {
  const t = getTask(s, id);
  if (t.special === 'founder_profile') fail('invalid_input', 'Submit this task with the profile form.');
  if (t.state !== 'claimed') fail('invalid_state', 'Claim the task before submitting evidence.');
  if (t.assigneeId !== ctx.actorId) fail('forbidden', 'Only the person who claimed this task can submit evidence.');
  t.evidence = text(evidence, 'Evidence', { required: true, max: LONG });
  t.state = 'submitted';
  audit(s, ctx, 'evidence_submitted', 'human_task', t.id, `Evidence submitted: ${t.title}`);
}

function submitProfileTask(s: OrgState, id: string, profile: FounderProfile, ctx: CommandContext) {
  const t = getTask(s, id);
  if (t.special !== 'founder_profile') fail('invalid_input', 'This task takes written evidence, not a profile.');
  if (t.state !== 'claimed') fail('invalid_state', 'This task is not waiting for your profile.');
  if (t.assigneeId !== ctx.actorId) fail('forbidden', 'Only the person who claimed this task can submit it.');
  s.profile = cleanProfile(profile);
  t.evidence = profileText(s.profile);
  t.state = 'submitted';
  audit(s, ctx, 'evidence_submitted', 'human_task', t.id, 'Founder profile submitted');
  // D47: nothing starts automatically. The owners ask the workers for ideas or add their own.
}

function verifyTask(s: OrgState, id: string, ctx: CommandContext) {
  const t = getTask(s, id);
  if (t.state !== 'submitted') fail('invalid_state', t.state === 'verified' ? 'This task is already verified.' : 'There is no submitted evidence to verify.');
  const key = `human_task:${t.id}:reward`;
  if (s.shareJournal.some(e => e.key === key)) fail('invalid_state', 'This reward was already issued.');
  // D46: with more than one owner, nobody verifies their own work (the founder profile is onboarding and exempt).
  if (s.members.length > 1 && t.assigneeId === ctx.actorId && t.special !== 'founder_profile') fail('forbidden', 'Another owner has to verify a task you did yourself.');
  t.state = 'verified'; t.reviewerId = ctx.actorId; t.selfVerified = t.reviewerId === t.assigneeId; t.verifiedAt = ctx.now;
  s.rewardReserve.reservedUnits -= t.rewardUnits;
  s.rewardReserve.issuedUnits += t.rewardUnits;
  if (t.rewardUnits > 0) s.shareJournal.push({ id: ctx.newId(), memberId: t.assigneeId!, unitsDelta: t.rewardUnits, sourceType: 'human_task', sourceId: t.id, reason: `Verified: ${t.title}`, reviewerId: ctx.actorId, key, at: ctx.now });
  const isProfile = t.special === 'founder_profile';
  // The profile task is onboarding, not demand evidence, and not real-world field work.
  if (!isProfile) s.findings.push({ id: ctx.newId(), ventureId: t.ventureId, label: 'founder_evidence', statement: `${t.title}: ${t.evidence}`, sourceUrl: null, humanTaskId: t.id, createdAt: ctx.now });
  const ev = audit(s, ctx, 'human_task_verified', 'human_task', t.id, `Verified${t.selfVerified ? ' (self-verified)' : ''}: ${t.title}${t.rewardUnits ? `; ${formatShares(t.rewardUnits)} shares issued` : ''}`);
  if (!isProfile) {
    unlock(s, ctx, 'field_work', ev);
    enqueueRun(s, ctx, 'incorporate_evidence', `Human task verified: ${t.title}`, t.id);
  }
}

function requestRevision(s: OrgState, id: string, note: string, ctx: CommandContext) {
  const t = getTask(s, id);
  if (t.state !== 'submitted') fail('invalid_state', 'Only submitted evidence can be sent back for revision.');
  t.revisionNote = text(note, 'Revision note', { required: true, max: 2000 });
  t.state = 'claimed';
  audit(s, ctx, 'revision_requested', 'human_task', t.id, `Revision requested: ${t.title}`);
}

function rejectTask(s: OrgState, id: string, note: string, ctx: CommandContext) {
  const t = getTask(s, id);
  if (t.state !== 'submitted') fail('invalid_state', 'Only submitted evidence can be rejected.');
  if (t.special === 'founder_profile') fail('invalid_input', 'A founder profile can\u2019t be rejected. Send it back for changes, or edit it any time in Settings.');
  t.revisionNote = text(note, 'Reason', { required: true, max: 2000 });
  t.state = 'rejected'; t.reviewerId = ctx.actorId;
  s.rewardReserve.reservedUnits -= t.rewardUnits;
  audit(s, ctx, 'human_task_rejected', 'human_task', t.id, `Rejected: ${t.title}; reward returned to the reserve`);
}

function cancelTask(s: OrgState, id: string, ctx: CommandContext) {
  const t = getTask(s, id);
  if (t.state !== 'open' && t.state !== 'claimed') fail('invalid_state', 'Only open or claimed tasks can be cancelled.');
  t.state = 'cancelled';
  s.rewardReserve.reservedUnits -= t.rewardUnits;
  audit(s, ctx, 'human_task_cancelled', 'human_task', t.id, `Cancelled: ${t.title}; reward returned to the reserve`);
}

// ---------------------------------------------------------------- questions, findings, artifacts

function askQuestion(s: OrgState, prompt: string, options: string[], ctx: CommandContext) {
  const opts = (options ?? []).map(o => text(o, 'Option', { max: 200 })).filter(Boolean);
  if (opts.length > 8) fail('invalid_input', 'Use at most 8 options.');
  const id = ctx.newId();
  s.questions.push({ id, ventureId: activeVenture(s)?.id ?? null, prompt: text(prompt, 'Question', { required: true, max: 1000 }), options: opts, answer: null, state: 'open', createdAt: ctx.now, answeredAt: null });
  audit(s, ctx, 'question_asked', 'question', id, `Question added: ${prompt.trim().slice(0, 80)}`);
}

function answerQuestion(s: OrgState, id: string, answer: string, ctx: CommandContext) {
  const q = s.questions.find(x => x.id === id) ?? fail('not_found', 'Question not found.');
  if (q.state !== 'open') fail('invalid_state', 'This question is already closed.');
  q.answer = text(answer, 'Answer', { required: true, max: 2000 });
  q.state = 'answered'; q.answeredAt = ctx.now;
  audit(s, ctx, 'question_answered', 'question', q.id, `Answered: ${q.prompt.slice(0, 80)}`);
  if (q.runId) enqueueRun(s, ctx, 'incorporate_answer', 'Question answered', q.id);
}

function dismissQuestion(s: OrgState, id: string, ctx: CommandContext) {
  const q = s.questions.find(x => x.id === id) ?? fail('not_found', 'Question not found.');
  if (q.state !== 'open') fail('invalid_state', 'This question is already closed.');
  q.state = 'dismissed';
  audit(s, ctx, 'question_dismissed', 'question', q.id, `Dismissed question: ${q.prompt.slice(0, 80)}`);
}

function addFinding(s: OrgState, labelValue: FindingLabel, statement: string, sourceUrl: string | null, ctx: CommandContext) {
  if (labelValue !== 'web_sourced' && labelValue !== 'hypothesis') fail('invalid_input', 'Founder evidence comes from verified human tasks.');
  const url = labelValue === 'web_sourced' ? text(sourceUrl, 'Source URL', { required: true, max: 500 }) : null;
  if (url && !/^https?:\/\/\S+$/i.test(url)) fail('invalid_input', 'Source URL must start with http:// or https://');
  const v = activeVenture(s);
  const id = ctx.newId();
  s.findings.push({ id, ventureId: v?.id ?? null, label: labelValue, statement: text(statement, 'Finding', { required: true, max: 2000 }), sourceUrl: url, humanTaskId: null, createdAt: ctx.now });
  audit(s, ctx, 'finding_recorded', 'finding', id, `Finding recorded (${labelValue === 'web_sourced' ? 'web-sourced' : 'hypothesis'})`);
}

function addArtifact(s: OrgState, title: string, artifactType: string, content: string, ctx: CommandContext) {
  const id = ctx.newId();
  s.artifacts.push({ id, ventureId: activeVenture(s)?.id ?? null, title: text(title, 'Title', { required: true, max: SHORT }), type: text(artifactType, 'Type', { required: true, max: 60 }), content: text(content, 'Content', { required: true, max: 20_000 }), createdAt: ctx.now });
  audit(s, ctx, 'artifact_created', 'artifact', id, `Artifact saved: ${title.trim()}`);
}

export const STAGES_FOR_UI = { ACTIVE_STAGES, STAGE_ORDER };

// ---------------------------------------------------------------- agent runs

const PURPOSE_TEXT: Record<AgentPurpose, string> = {
  founding_advice: 'Recommend founding decisions',
  check_ideas: 'Check ideas in the pool',
  discover: 'Discover opportunities',
  validate_idea: 'Research your idea',
  execute: 'Work on the approved scope',
  redraft: 'Redraft a rejected proposal',
  incorporate_evidence: 'Use new evidence',
  incorporate_answer: 'Use your answer',
  next_step: 'Propose the next step',
};
export function purposeText(p: AgentPurpose) { return PURPOSE_TEXT[p]; }

const MAX_DRAFTS_PER_RUN = 3;
const OPERATIONS_PURPOSES: AgentPurpose[] = ['founding_advice', 'check_ideas', 'discover', 'validate_idea'];

/** The reservation a run may draw credits from: the active venture's budget first, then operations. */
function pickReservation(s: OrgState, purpose: AgentPurpose): string | null {
  const v = activeVenture(s);
  const live = s.reservations.filter(r => r.state === 'active' && outstanding(r) > 0);
  if (v && !OPERATIONS_PURPOSES.includes(purpose)) {
    const vr = live.filter(r => r.ventureId === v.id).pop();
    if (vr) return vr.id;
  }
  const ops = live.filter(r => r.scope === 'operations');
  return ops[0]?.id ?? null;
}

function enqueueRun(s: OrgState, ctx: CommandContext, purpose: AgentPurpose, trigger: string, triggerRef: string | null, retryOf: string | null = null) {
  // Founding gate (D40, reordered D49): founding advice can always run; finding and checking ideas
  // waits for the three direction decisions; venture work waits for all four.
  if (purpose !== 'founding_advice' && !directionComplete(s)) return;
  if (!OPERATIONS_PURPOSES.includes(purpose) && !foundingComplete(s)) return;
  const ventureId = OPERATIONS_PURPOSES.includes(purpose) ? null : activeVenture(s)?.id ?? null;
  if (s.agentRuns.some(r => r.state === 'queued' && r.purpose === purpose && r.ventureId === ventureId)) return;
  const run: AgentRun = {
    id: ctx.newId(), purpose, trigger, triggerRef, ventureId, reservationId: pickReservation(s, purpose),
    state: 'queued', outcome: null, summary: null, blocker: null, creditsUsed: 0, steps: [],
    createdAt: ctx.now, startedAt: null, endedAt: null, retryOf,
  };
  s.agentRuns.push(run);
  audit(s, ctx, 'agent_run_queued', 'agent_run', run.id, `Workers queued: ${PURPOSE_TEXT[purpose]} (${trigger})`, 'system');
}

function getRun(s: OrgState, id: string): AgentRun {
  return s.agentRuns.find(r => r.id === id) ?? fail('not_found', 'Worker run not found.');
}

function runningRun(s: OrgState, id: string): AgentRun {
  const r = getRun(s, id);
  if (r.state !== 'running') fail('invalid_state', `This run is ${r.state}, not running.`);
  return r;
}

function requestNextStep(s: OrgState, ctx: CommandContext) {
  if (!foundingComplete(s)) fail('invalid_state', 'Finish the founding decisions first. Workers start venture work once all four are decided.');
  if (s.agentRuns.some(r => r.state === 'queued' || r.state === 'running')) fail('invalid_state', 'The workers already have work queued or running.');
  enqueueRun(s, ctx, 'next_step', 'You asked for the next step', null);
}

function requestFoundingAdvice(s: OrgState, ctx: CommandContext) {
  if (s.agentRuns.some(r => (r.state === 'queued' || r.state === 'running') && r.purpose === 'founding_advice')) fail('invalid_state', 'Workers are already preparing recommendations.');
  if (!s.profile || !Object.values(s.profile).some(v => v)) fail('invalid_state', 'Fill in your founder profile first; recommendations are based on it.');
  enqueueRun(s, ctx, 'founding_advice', 'You asked for founding recommendations', null);
}

function startRun(s: OrgState, id: string, ctx: CommandContext) {
  const r = getRun(s, id);
  if (r.state !== 'queued') fail('invalid_state', 'Only queued runs can start.');
  if (!OPERATIONS_PURPOSES.includes(r.purpose) && !foundingComplete(s)) {
    // Queued before the gate existed: close it out instead of leaving it stuck in the queue.
    r.state = 'blocked'; r.outcome = 'blocked'; r.endedAt = ctx.now; r.blocker = 'Waiting for the founding decisions.'; r.summary = 'Not started: the founding decisions come first.';
    return;
  }
  if (s.organization!.agentPaused) fail('invalid_state', 'Workers are paused.');
  if (s.agentRuns.some(x => x.state === 'running')) fail('invalid_state', 'Another run is in progress.');
  // Re-pick in case the budget changed while queued.
  const res = s.reservations.find(x => x.id === r.reservationId);
  if (!res || res.state !== 'active' || outstanding(res) <= 0) r.reservationId = pickReservation(s, r.purpose);
  r.state = 'running';
  r.startedAt = ctx.now;
  audit(s, ctx, 'agent_run_started', 'agent_run', r.id, `Workers started: ${PURPOSE_TEXT[r.purpose]}`, 'agent');
}

const clip = (v: string, n: number) => (v.length > n ? v.slice(0, n) + '…' : v);

function recordStep(s: OrgState, id: string, step: { kind: AgentStep['kind']; input: string; result: string; status: AgentStep['status'] }, cost: number, ctx: CommandContext) {
  const r = runningRun(s, id);
  int(cost, 'Step cost', 0, 10_000);
  if (cost > 0) {
    const res = s.reservations.find(x => x.id === r.reservationId);
    if (!res || res.state !== 'active') fail('insufficient_credits', 'No approved budget is available for worker activity.');
    if (outstanding(res) < cost) fail('insufficient_credits', `The approved budget has ${outstanding(res)} credits left; this step costs ${cost} credits.`);
    res.consumed += cost;
    r.creditsUsed += cost;
    s.creditJournal.push({ id: ctx.newId(), type: 'consume', amount: cost, reservationId: res.id, reason: `Workers: ${step.kind}`, actorType: 'agent', key: `run:${r.id}:step:${r.steps.length + 1}`, at: ctx.now });
  }
  r.steps.push({ seq: r.steps.length + 1, kind: step.kind, input: clip(String(step.input ?? ''), 2000), result: clip(String(step.result ?? ''), 4000), cost, status: step.status, at: ctx.now });
}

/** The policy gate: the only path from agent output to organization state. */
function persistOutput(s: OrgState, id: string, o: AgentOutput, ctx: CommandContext) {
  const r = runningRun(s, id);
  switch (o?.type) {
    case 'draft_proposal': {
      if (o.input?.action?.kind === 'CREATE_VENTURE') fail('forbidden', 'New ventures are chosen from the idea pool. Use suggest_idea instead of drafting a Create-venture proposal.');
      if (o.input?.action?.kind === 'FOUNDING_DECISION') fail('forbidden', 'Founding decisions are made by the founders on the Founding page.');
      const act = o.input?.action;
      // D51: votes are for decisions (money, stage, rules). Work goes in as a human task, judgment calls as a question.
      if (act?.kind === 'RECORD_DECISION') fail('forbidden', 'Proposals are for decisions that spend credits or change the venture\u2019s stage. For work a person should do, use request_human_task; for a judgment call, use ask_question.');
      if (act?.kind === 'CHANGE_VENTURE_STAGE') {
        const v = s.ventures.find(x => x.id === act.ventureId);
        if (v) { checkTransition(v.stage, act.toStage, !!act.pivotHypothesis, v.stageBeforePause); checkProofForBuild(s, v.id, v.stage, act.toStage); }
      }
      const drafted = s.proposals.filter(p => p.source === 'agent' && p.createdAt >= (r.startedAt ?? '')).length;
      if (drafted >= MAX_DRAFTS_PER_RUN) fail('forbidden', `A run may draft at most ${MAX_DRAFTS_PER_RUN} proposals.`);
      buildDraft(s, o.input, 'agent', ctx, o.selfReviewNotes || null);
      break;
    }
    case 'request_human_task':
      if (!['small', 'medium', 'large'].includes(o.tier)) fail('forbidden', 'Workers can only request small, medium or large human tasks.');
      publishHumanTask(s, o.task, o.tier, null, ctx);
      break;
    case 'ask_question': {
      const before = s.questions.length;
      askQuestion(s, o.prompt, o.options ?? [], ctx);
      s.questions[before].runId = r.id;
      break;
    }
    case 'record_finding':
      if (o.label !== 'web_sourced' && o.label !== 'hypothesis') fail('forbidden', 'Only verified human tasks create founder evidence.');
      addFinding(s, o.label, o.statement, o.sourceUrl, ctx);
      break;
    case 'create_artifact':
      addArtifact(s, o.title, o.artifactType, o.content, ctx);
      break;
    case 'founding_recommendation': {
      if (r.purpose !== 'founding_advice') fail('forbidden', 'Founding recommendations are only made during the founding-advice run.');
      const value = cleanFoundingValue(o.value);
      s.founding.advice[value.key] = { value, rationale: text(o.rationale, 'Rationale', { max: 1500 }), runId: r.id, at: ctx.now };
      audit(s, ctx, 'founding_advice', 'founding', value.key, `Workers recommended: ${FOUNDING_TITLES[value.key]} = ${describeFoundingValue(value)}`, 'agent');
      break;
    }
    case 'proof_suggestion': {
      const v = activeVenture(s) ?? fail('no_active_venture', 'There is no active venture.');
      if (!TESTING_STAGES.includes(v.stage)) fail('invalid_state', 'The proof goal applies while a venture is in Testing.');
      const goal = cleanProofGoal(o.goal);
      v.proofSuggestion = { goal, rationale: text(o.rationale, 'Rationale', { max: 1500 }), runId: r.id, at: ctx.now };
      audit(s, ctx, 'proof_suggested', 'venture', v.id, `Workers suggested a proof goal for ${v.name}: ${describeProofGoal(goal)}`, 'agent');
      break;
    }
    case 'suggest_idea': {
      if (activeVenture(s)) fail('forbidden', 'A venture is already active. Suggest pivots through a proposal instead.');
      const mine = s.ideas.filter(i => i.source === 'agent' && i.createdAt >= (r.startedAt ?? '')).length;
      if (mine >= MAX_DRAFTS_PER_RUN) fail('forbidden', `A run may suggest at most ${MAX_DRAFTS_PER_RUN} ideas.`);
      const idea = addIdea(s, o.idea, 'agent', ctx);
      idea.check = cleanCheck(o.verdict, o.notes, o.citations, r.id, ctx);
      break;
    }
    case 'check_idea': {
      const idea = s.ideas.find(i => i.id === o.ideaId) ?? fail('not_found', 'No idea with that id is in the pool.');
      if (idea.state !== 'candidate') fail('invalid_state', 'That idea is no longer a candidate.');
      idea.check = cleanCheck(o.verdict, o.notes, o.citations, r.id, ctx);
      audit(s, ctx, 'idea_checked', 'idea', idea.id, `Workers checked “${idea.name}”: ${idea.check.verdict}`, 'agent');
      break;
    }
    case 'report_blocker':
      r.blocker = text(o.message, 'Blocker', { required: true, max: 1000 });
      break;
    default:
      fail('forbidden', 'Unknown worker output.');
  }
  // Re-label the audit entry the output just produced as agent-originated.
  const last = s.audit[s.audit.length - 1];
  if (last && last.at === ctx.now && last.actorType === 'human') { last.actorType = 'agent'; last.actorId = null; }
}

function finishRun(s: OrgState, id: string, outcome: AgentOutcome, summary: string, ctx: CommandContext) {
  const r = getRun(s, id);
  if (r.state !== 'running') return; // already cancelled or finished: idempotent
  const stateFor: Record<AgentOutcome, AgentRun['state']> = {
    completed_scope: 'completed', needs_decision: 'completed', needs_input: 'completed',
    blocked: 'blocked', budget_exhausted: 'blocked', cap_reached: 'blocked',
    failed: 'failed', cancelled: 'cancelled', interrupted: 'interrupted',
  };
  r.state = stateFor[outcome] ?? 'failed';
  r.outcome = outcome;
  r.summary = clip(String(summary ?? ''), 2000);
  r.endedAt = ctx.now;
  audit(s, ctx, 'agent_run_finished', 'agent_run', r.id, `Workers ${r.state}: ${PURPOSE_TEXT[r.purpose]}${r.creditsUsed ? ` (${r.creditsUsed} credits)` : ''}`, 'agent');
}

function cancelRun(s: OrgState, id: string, ctx: CommandContext) {
  const r = getRun(s, id);
  if (r.state !== 'queued' && r.state !== 'running') fail('invalid_state', 'Only queued or running runs can be cancelled.');
  r.state = 'cancelled'; r.outcome = 'cancelled'; r.endedAt = ctx.now; r.summary ??= 'Cancelled by you.';
  audit(s, ctx, 'agent_run_cancelled', 'agent_run', r.id, `Worker run cancelled: ${PURPOSE_TEXT[r.purpose]}`);
}

function retryRun(s: OrgState, id: string, ctx: CommandContext) {
  const r = getRun(s, id);
  if (!['interrupted', 'failed', 'blocked', 'cancelled'].includes(r.state)) fail('invalid_state', 'Only stopped runs can be retried.');
  if (!OPERATIONS_PURPOSES.includes(r.purpose) && !foundingComplete(s)) fail('invalid_state', 'Finish the founding decisions first.');
  if (s.agentRuns.some(x => x.state === 'queued' && x.purpose === r.purpose)) fail('invalid_state', 'A run for this is already queued.');
  enqueueRun(s, ctx, r.purpose, `Retry: ${r.trigger}`, r.triggerRef, r.id);
}

function markInterrupted(s: OrgState, ctx: CommandContext) {
  for (const r of s.agentRuns) {
    if (r.state === 'running') {
      r.state = 'interrupted'; r.outcome = 'interrupted'; r.endedAt = ctx.now;
      r.summary = 'Interrupted (the app stopped while this run was in progress). Credits already used stay used. You can retry.';
      audit(s, ctx, 'agent_run_interrupted', 'agent_run', r.id, `Worker run interrupted: ${PURPOSE_TEXT[r.purpose]}`, 'system');
    }
  }
}

// ---------------------------------------------------------------- idea pool & idea ballot (D43)

function cleanIdea(d: IdeaDraft): IdeaDraft {
  return {
    name: text(d?.name, 'Idea name', { required: true, max: 80 }),
    customer: text(d?.customer, 'Customer', { required: true, max: 1000 }),
    problem: text(d?.problem, 'Problem', { required: true, max: 2000 }),
    hypothesis: text(d?.hypothesis, 'The idea', { required: true, max: 2000 }),
    founderFit: text(d?.founderFit, 'Why us', { max: 1500 }),
    howToTest: text(d?.howToTest, 'How to test it', { max: 2000 }),
  };
}

function cleanCheck(verdict: IdeaVerdict, notes: string, citations: string[], runId: string, ctx: CommandContext) {
  if (!['strong', 'mixed', 'weak'].includes(verdict)) fail('invalid_input', 'The check verdict must be strong, mixed or weak.');
  const cites = (citations ?? []).map(c => text(c, 'Citation', { max: 500 })).filter(Boolean).slice(0, 10);
  return { verdict, notes: text(notes, 'Check notes', { required: true, max: 2000 }), citations: cites, runId, at: ctx.now };
}

function addIdea(s: OrgState, d: IdeaDraft, source: 'human' | 'agent', ctx: CommandContext): Idea {
  if (!directionComplete(s)) fail('invalid_state', 'Decide the mission, where we look and the idea criteria first. Ideas are judged against them.');
  const draft = cleanIdea(d);
  if (s.ideas.filter(i => i.state === 'candidate').length >= 20) fail('invalid_state', 'The idea pool is full (20). Withdraw some ideas first.');
  const idea: Idea = { id: ctx.newId(), ...draft, source, authorId: source === 'agent' ? 'agent' : ctx.actorId, state: 'candidate', check: null, ventureId: null, createdAt: ctx.now };
  s.ideas.push(idea);
  audit(s, ctx, 'idea_added', 'idea', idea.id, `Idea added${source === 'agent' ? ' by the workers' : ''}: ${idea.name}`, source === 'agent' ? 'agent' : 'human');
  if (source === 'human') enqueueRun(s, ctx, 'check_ideas', `Idea added: ${idea.name}`, idea.id);
  return idea;
}

function withdrawIdea(s: OrgState, id: string, reason: string | null, ctx: CommandContext) {
  const idea = s.ideas.find(i => i.id === id) ?? fail('not_found', 'Idea not found.');
  if (idea.state !== 'candidate') fail('invalid_state', 'Only candidate ideas can be withdrawn.');
  if (s.ideaBallots.some(b => b.status === 'OPEN' && b.candidateIds.includes(id))) fail('invalid_state', 'This idea is on an open ballot. Cancel the vote first.');
  // D48: a reason is required for worker ideas so the next search can learn from it.
  const why = text(reason ?? '', 'Reason', { required: idea.source === 'agent', max: 500 });
  idea.state = 'withdrawn'; idea.withdrawnReason = why || null; idea.withdrawnAt = ctx.now;
  audit(s, ctx, 'idea_withdrawn', 'idea', idea.id, `Idea withdrawn: ${idea.name}${why ? ` (${why})` : ''}`);
}

function requestMoreIdeas(s: OrgState, ctx: CommandContext) {
  if (!directionComplete(s)) fail('invalid_state', 'Decide the mission, where we look and the idea criteria first.');
  if (activeVenture(s)) fail('invalid_state', 'A venture is already active. Pivot or stop it to choose a new one.');
  if (s.agentRuns.some(r => (r.state === 'queued' || r.state === 'running') && r.purpose === 'discover')) fail('invalid_state', 'Workers are already looking for ideas.');
  enqueueRun(s, ctx, 'discover', 'You asked for more ideas', null);
}

function newBallot(s: OrgState, ctx: CommandContext, round: 1 | 2, candidateIds: string[], budget: number, hours: number | null, runoffOf: string | null): IdeaBallot {
  const charter = currentCharter(s);
  const weights = s.members.map(m => ({ memberId: m.id, units: memberUnits(s, m.id) })).filter(w => w.units > 0);
  const b: IdeaBallot = {
    id: ctx.newId(), number: s.ideaBallots.length + 1, round, runoffOf, candidateIds, budget, status: 'OPEN',
    snapshot: { rulesVersion: charter.version, threshold: structuredClone(charter.rules.ordinaryThreshold), quorum: structuredClone(charter.rules.quorum), weights, eligibleUnits: weights.reduce((a, w) => a + w.units, 0) },
    ballots: [], tally: null, winnerId: null, note: null, openedAt: ctx.now, deadline: hours === null ? null : addHours(ctx.now, hours), resolvedAt: null,
  };
  s.ideaBallots.push(b);
  return b;
}

function openIdeaBallot(s: OrgState, budget: number, deadlineHours: number | null | undefined, ctx: CommandContext) {
  if (!directionComplete(s)) fail('invalid_state', 'Decide the mission, where we look and the idea criteria first.');
  if (activeVenture(s)) fail('venture_already_active', 'A venture is already active.');
  if (s.ideaBallots.some(b => b.status === 'OPEN')) fail('invalid_state', 'An idea vote is already open.');
  const candidates = s.ideas.filter(i => i.state === 'candidate').map(i => i.id);
  if (!candidates.length) fail('invalid_state', 'Add at least one idea to the pool first.');
  int(budget, 'Starting budget', 0, 1_000_000);
  if (budget > creditSummary(s).available) fail('insufficient_credits', `The starting budget is ${budget} credits but only ${creditSummary(s).available} credits are available.`);
  const hours = deadlineHours === undefined ? currentCharter(s).rules.defaultDeadlineHours : deadlineHours;
  if (hours !== null) int(hours, 'Deadline (hours)', 1, 720);
  const b = newBallot(s, ctx, 1, candidates, budget, hours, null);
  audit(s, ctx, 'idea_vote_opened', 'idea_ballot', b.id, `Idea vote #${b.number} opened: ${candidates.length} candidate${candidates.length === 1 ? '' : 's'}, ${budget} credits starting budget for the winner`);
}

function castIdeaBallot(s: OrgState, ballotId: string, ideaIds: string[], ctx: CommandContext) {
  const b = s.ideaBallots.find(x => x.id === ballotId) ?? fail('not_found', 'Idea vote not found.');
  if (b.status !== 'OPEN') fail('invalid_state', 'This idea vote is closed.');
  if (!b.snapshot.weights.some(w => w.memberId === ctx.actorId)) fail('not_eligible', 'You held no voting weight when this vote opened.');
  const picks = [...new Set(ideaIds ?? [])];
  if (!picks.length) fail('invalid_input', 'Select at least one idea.');
  if (b.round === 2 && picks.length !== 1) fail('invalid_input', 'This is a runoff: pick exactly one idea.');
  if (picks.some(id => !b.candidateIds.includes(id))) fail('invalid_input', 'You can only vote for ideas on this ballot.');
  const existing = b.ballots.find(x => x.memberId === ctx.actorId);
  if (existing) { existing.ideaIds = picks; existing.castAt = ctx.now; } else b.ballots.push({ memberId: ctx.actorId, ideaIds: picks, castAt: ctx.now });
  const ev = audit(s, ctx, 'idea_vote_cast', 'idea_ballot', b.id, `Voted on idea vote #${b.number}${b.round === 2 ? ' (runoff)' : ''}: ${picks.length} idea${picks.length === 1 ? '' : 's'} selected`);
  unlock(s, ctx, 'first_vote', ev);
  if (b.ballots.length === b.snapshot.weights.length) resolveIdeaBallot(s, b, ctx, false);
}

function cancelIdeaBallot(s: OrgState, ballotId: string, reason: string, ctx: CommandContext) {
  const b = s.ideaBallots.find(x => x.id === ballotId) ?? fail('not_found', 'Idea vote not found.');
  if (b.status !== 'OPEN') fail('invalid_state', 'Only an open vote can be cancelled.');
  b.status = 'CANCELLED'; b.resolvedAt = ctx.now; b.note = text(reason, 'Reason', { required: true, max: 500 });
  audit(s, ctx, 'idea_vote_cancelled', 'idea_ballot', b.id, `Idea vote #${b.number} cancelled: ${b.note}`);
}

/** Share-weighted approval tally. Round 1: majority + top weight wins; ties go to a pick-one runoff. Round 2: top weight wins. */
export function ideaTally(b: IdeaBallot) {
  const w = new Map(b.snapshot.weights.map(x => [x.memberId, x.units]));
  const units = new Map(b.candidateIds.map(id => [id, 0]));
  let participated = 0;
  for (const v of b.ballots) {
    const wt = w.get(v.memberId) ?? 0;
    participated += wt;
    for (const id of v.ideaIds) units.set(id, (units.get(id) ?? 0) + wt);
  }
  return { units, participated };
}

function resolveIdeaBallot(s: OrgState, b: IdeaBallot, ctx: CommandContext, atDeadline: boolean) {
  const { units, participated } = ideaTally(b);
  b.tally = b.candidateIds.map(id => ({ ideaId: id, units: units.get(id) ?? 0 }));
  b.resolvedAt = ctx.now;
  const eligible = b.snapshot.eligibleUnits;
  const noDecision = (note: string) => {
    b.status = 'NO_DECISION'; b.note = note;
    audit(s, ctx, 'idea_vote_resolved', 'idea_ballot', b.id, `Idea vote #${b.number}: no decision. ${note}`, atDeadline ? 'system' : 'human');
  };
  if (participated * b.snapshot.quorum.den < b.snapshot.quorum.num * eligible) return noDecision('Not enough owners voted.');
  const pool = b.round === 1 ? b.candidateIds.filter(id => thresholdMet(b.snapshot.threshold, units.get(id) ?? 0, eligible)) : [...b.candidateIds];
  if (!pool.length) return noDecision('No idea was approved by a majority of owners.');
  const top = Math.max(...pool.map(id => units.get(id) ?? 0));
  if (top <= 0) return noDecision('No idea received votes.');
  let leaders = pool.filter(id => (units.get(id) ?? 0) === top);
  if (leaders.length > 1 && b.round === 1) {
    b.status = 'RUNOFF'; b.note = `${leaders.length} ideas tied; runoff opened.`;
    audit(s, ctx, 'idea_vote_resolved', 'idea_ballot', b.id, `Idea vote #${b.number}: ${leaders.length} ideas tied. Runoff opened.`, 'system');
    const hours = b.deadline ? Math.max(1, Math.round((new Date(b.deadline).getTime() - new Date(b.openedAt).getTime()) / 3_600_000)) : null;
    const r = newBallot(s, ctx, 2, leaders, b.budget, hours, b.id);
    audit(s, ctx, 'idea_vote_opened', 'idea_ballot', r.id, `Runoff #${r.number}: pick one of ${leaders.length} tied ideas`, 'system');
    return;
  }
  if (leaders.length > 1) {
    // Deterministic tie-break in a runoff: the idea that entered the pool first.
    leaders = leaders.sort((x, y) => (s.ideas.find(i => i.id === x)!.createdAt < s.ideas.find(i => i.id === y)!.createdAt ? -1 : 1));
    b.note = 'Runoff tied; the earliest-added idea wins (documented tie-break).';
  }
  const idea = s.ideas.find(i => i.id === leaders[0])!;
  if (activeVenture(s)) return noDecision('Another venture became active while the vote was open.');
  if (b.budget > creditSummary(s).available) return noDecision(`The starting budget (${b.budget} credits) is no longer available.`);
  const ventureId = createVenture(s, ctx, { name: idea.name, customer: idea.customer, problem: idea.problem, hypothesis: idea.hypothesis, founderFit: idea.founderFit, validationPlan: idea.howToTest, successCriteria: '', stopCriteria: '' }, b.budget, { proposalId: null, ballotId: b.id });
  idea.state = 'chosen'; idea.ventureId = ventureId;
  b.status = 'DECIDED'; b.winnerId = idea.id;
  audit(s, ctx, 'idea_vote_resolved', 'idea_ballot', b.id, `Idea vote #${b.number}: “${idea.name}” chosen as the venture`, 'system');
  // D50: the venture opens right away with the default proof goal; workers suggest one for this idea.
  enqueueRun(s, ctx, 'execute', `“${idea.name}” chosen by vote`, b.id);
}
