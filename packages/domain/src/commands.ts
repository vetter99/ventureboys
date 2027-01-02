import { fail, DomainError } from './errors';
import {
  ACTIVE_STAGES, DEFAULT_RULES, FOUNDING_ALLOWANCE, INITIAL_CREDITS, INITIAL_SHARE_UNITS, STAGE_ORDER,
  activeVenture, categoryFor, creditSummary, currentCharter, evaluateOpen,
  DEFAULT_PROOF_GOAL, TESTING_STAGES, proofCriteria, proofStatus,
  formatShares, foundingComplete, directionComplete, profileHasText, memberUnits, thresholdMet, requestedCreditsFor, tally,
} from './rules';
import {
  AgentOutcome, AgentOutput, AgentPurpose, AgentRun, AgentStep, CharterChanges, Idea, IdeaBallot, IdeaDraft, IdeaVerdict, VentureDraft, CharterRules, CommandContext, FindingLabel, FounderProfile,
  FoundingValue, HiredWorker, ModelSettings, ModelTier, OrgState, ProofGoal, WorkerInput, Proposal, ProposalAction, ProposalInput, ProposalSource, StartPath, TaskDraft, Venture, VentureStage, VoteChoice, WorkerJob,
} from './types';

// ---------------------------------------------------------------- inputs


export type Command =
  | { type: 'CompleteSetup'; orgName: string; founderName: string; profile?: FounderProfile | null; startPath: StartPath; idea: string | null; seedIdea?: IdeaDraft | null }
  | { type: 'UpdateProfile'; profile: FounderProfile }
  /** D80: someone with the invite link joins as a new owner. The server gives them a fresh member id (ctx.actorId). */
  | { type: 'JoinOrganization'; name: string; profile: FounderProfile }
  /** D80: the server says whether it is the hosted app (no local model). */
  | { type: 'SetHosting'; hosted: boolean }
  | { type: 'CreateProposal'; input: ProposalInput; source: ProposalSource; openNow: boolean }
  | { type: 'SponsorAndOpen'; proposalId: string }
  | { type: 'DismissDraft'; proposalId: string }
  | { type: 'CastVote'; proposalId: string; choice: VoteChoice; feedback: string | null }
  | { type: 'CancelProposal'; proposalId: string; reason: string }
  | { type: 'CommentOnProposal'; proposalId: string; body: string }
  | { type: 'Tick' }
  | { type: 'PublishHumanTask'; task: TaskDraft }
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
  | { type: 'RequestNextStep'; workerId?: string | null }
  | { type: 'HireWorker'; input: WorkerInput }
  | { type: 'UpdateWorker'; workerId: string; input: WorkerInput }
  | { type: 'LetGoWorker'; workerId: string }
  | { type: 'AssignWork'; workerId: string; instruction: string }
  | { type: 'AskTeamLead'; message: string }
  | { type: 'RequestFoundingAdvice' }
  | { type: 'AddIdea'; idea: IdeaDraft }
  | { type: 'WithdrawIdea'; ideaId: string; reason?: string | null }
  | { type: 'RequestMoreIdeas' }
  | { type: 'UseSharpenedIdea'; ideaId: string }
  | { type: 'DismissSharpenedIdea'; ideaId: string }
  | { type: 'RequestBuild'; instruction?: string | null }
  | { type: 'StartVentureWork'; hires: WorkerInput[] }
  | { type: 'UpdateModelSettings'; dailyCapUsd: number; fallbackToLocal: boolean }
  | { type: 'SetModelConnection'; connected: boolean; label: string | null }
  | { type: 'RecordModelUsage'; runId: string | null; workerId: string | null; tier: ModelTier; inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number }
  | { type: 'LogConversation'; who: string; notes: string; confirmed: boolean; committed: boolean; taskId?: string | null }
  | { type: 'RemoveConversation'; conversationId: string }
  | { type: 'OpenIdeaBallot'; budget: number }
  | { type: 'SetIdeaVoteReady'; ready: boolean }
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
/** Commands only the server issues: the agent runtime, and (D60) model connection and usage, so the browser can't fake either. */
export const AGENT_ONLY_COMMANDS: Command['type'][] = ['StartAgentRun', 'RecordAgentStep', 'PersistAgentOutput', 'FinishAgentRun', 'MarkInterruptedRuns', 'SetModelConnection', 'RecordModelUsage', 'SetHosting', 'JoinOrganization'];

import { FOUNDING_TITLES, JOBS_FOR_PURPOSE, MAX_TEAM_SIZE, WORKER_JOBS, WORKER_STYLES, describeFoundingValue, describeProofGoal, jobTitle,
  JOB_TIER, MODEL_TIERS, STARTER_WORKER_NAME, tierDef, DEFAULT_DAILY_CAP_USD, MAX_DAILY_CAP_USD, HOSTED_AUTO_RUNS_PER_DAY, SPEND_CAP_MESSAGE, AUTO_CAP_MESSAGE, AUTO_SPEND_SHARE, isSpendCapStop, DEFAULT_PROFILE_CRITERIA } from './catalog';
import { SHORT, LONG, text, int, addHours, audit, unlock, getProposal, getTask, label, reserveCredits, releaseReservation } from './helpers';
import { ACTION_REWARD_UNITS, outstanding, outstandingUnits } from './rules';

// ---------------------------------------------------------------- entry points

export function emptyState(): OrgState {
  return {
    schemaVersion: 1,
    organization: null,
    members: [],
    profile: null,
    ownerProfiles: {},
    ideaVoteReady: [],
    charters: [],
    proposals: [],
    votes: [],
    comments: [],
    reservations: [],
    creditJournal: [],
    shareJournal: [],
    ventures: [],
    findings: [],
    artifacts: [],
    humanTasks: [],
    questions: [],
    audit: [],
    achievements: [],
    agentRuns: [],
    workers: [],
    builds: [],
    modelUsage: [],
    modelSettings: defaultModelSettings(),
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
  s.ownerProfiles = s.ownerProfiles ?? {};
  s.ideaVoteReady = s.ideaVoteReady ?? [];
  // D76: the Discussion page is gone; drop any saved threads.
  delete (s as Partial<OrgState> & { discussions?: unknown }).discussions;
  s.workers = s.workers ?? [];
  s.builds = s.builds ?? [];
  // D60: every worker has a model tier; saved workers run Local. An organization with no team gets the starter worker.
  for (const w of s.workers) {
    w.tier = w.tier ?? 'local';
    // D78: the Frontier tier was removed; its workers move to Advanced.
    if ((w.tier as string) === 'frontier') w.tier = 'advanced';
    // The starter was first called Rook; give it the current name unless there's a clash.
    if (w.templateKey === 'starter' && w.name === 'Rook' && !s.workers.some(x => x.name === STARTER_WORKER_NAME)) w.name = STARTER_WORKER_NAME;
  }
  s.modelUsage = s.modelUsage ?? [];
  s.modelSettings = { ...defaultModelSettings(), ...(s.modelSettings ?? {}) };
  // D65: the Generalist became the Team Lead. The starter takes the role; any other generalist becomes a researcher on the same model.
  for (const w of s.workers) {
    if ((w.job as string) !== 'generalist') continue;
    w.job = w.templateKey === 'starter' ? 'team_lead' : 'market_research_analyst';
  }
  // Every team has exactly one active team lead: bring back the starter, or add one.
  if (s.organization && !s.workers.some(w => w.state === 'active' && w.job === 'team_lead')) {
    const old = s.workers.find(w => w.templateKey === 'starter');
    const owner = s.members.find(m => m.founder)?.id ?? s.members[0]?.id;
    const tier = s.modelSettings.noLocal ? 'light' : 'local';
    if (old) Object.assign(old, { job: 'team_lead', tier, state: 'active', letGoAt: null });
    else if (owner) s.workers.push(starterWorker('starter-worker', owner, s.organization.createdAt, tier));
  }
  if (s.profile) {
    // D69: the idea criteria moved into the profile; carry over a decided criteria list.
    const old = (s.founding?.decided as Record<string, { value?: { criteria?: string[] } } | undefined> | undefined)?.['selection_criteria']?.value?.criteria;
    s.profile = { ...s.profile, inspiration: s.profile.inspiration ?? '', ideaCriteria: s.profile.ideaCriteria ?? (old?.length ? [...old] : [...DEFAULT_PROFILE_CRITERIA]) };
  }
  const decided = (s.founding?.decided ?? {}) as Record<string, { value: { conversations?: number; confirmations?: number; commitments?: number } } | undefined>;
  const bar = decided['validation_bar']?.value;
  const legacyGoal: ProofGoal | null = bar && bar.conversations && bar.confirmations
    ? { conversations: bar.conversations, confirmations: bar.confirmations, commitments: bar.commitments ?? 0 } : null;
  const oldTesting = (x: string | null | undefined) => x === 'DISCOVERY' || x === 'VALIDATION';
  // D62: ventures from before team picking count as already staffed, so their work carries on.
  for (const v of s.ventures) if (v.teamReadyAt === undefined) v.teamReadyAt = v.createdAt;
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
  // D52: non-profit missions removed. A decided or advised philanthropy/hybrid mission becomes for-profit.
  const oldMission = (m: unknown) => m === 'philanthropy' || m === 'hybrid';
  if (s.founding) {
    const dm = (s.founding.decided as Record<string, { value: { mission?: string } } | undefined>)['mission'];
    if (dm && oldMission(dm.value.mission)) dm.value.mission = 'for_profit';
    const am = (s.founding.advice as Record<string, { value?: { mission?: string } } | undefined>)['mission'];
    if (am?.value && oldMission(am.value.mission)) am.value.mission = 'for_profit';
  }
  s.achievements = s.achievements.filter(a => (a.key as string) !== 'greater_good');
  for (const p of s.proposals) {
    const m = p.action as { kind: string; value?: { key?: string; mission?: string } };
    if (m.kind === 'FOUNDING_DECISION' && m.value?.key === 'mission' && oldMission(m.value.mission) && (p.status === 'DRAFT' || p.status === 'OPEN')) {
      p.status = 'CANCELLED'; p.resolutionNote = 'Non-profit missions were removed; ventures are for-profit.'; p.resolvedAt = p.resolvedAt ?? now;
    }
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
  if (cmd.type !== 'CompleteSetup' && cmd.type !== 'SetHosting' && cmd.type !== 'SetModelConnection' && !s.organization) fail('not_set_up', 'Set up your organization first.');
  switch (cmd.type) {
    case 'CompleteSetup': completeSetup(s, cmd, ctx); break;
    case 'UpdateProfile': updateProfile(s, cmd.profile, ctx); break;
    case 'JoinOrganization': joinOrganization(s, cmd.name, cmd.profile, ctx); break;
    case 'SetHosting': setHosting(s, cmd.hosted, ctx); break;
    case 'CreateProposal': createProposal(s, cmd, ctx); break;
    case 'SponsorAndOpen': openProposal(s, getProposal(s, cmd.proposalId), ctx); break;
    case 'DismissDraft': dismissDraft(s, cmd.proposalId, ctx); break;
    case 'CastVote': castVote(s, cmd, ctx); break;
    case 'CancelProposal': cancelProposal(s, cmd.proposalId, cmd.reason, ctx); break;
    case 'CommentOnProposal': comment(s, cmd.proposalId, cmd.body, ctx); break;
    case 'Tick': tick(s, ctx); break;
    case 'PublishHumanTask': publishHumanTask(s, cmd.task, ctx); break;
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
    case 'RequestNextStep': requestNextStep(s, ctx, cmd.workerId ?? null); break;
    case 'HireWorker': hireWorker(s, cmd.input, ctx); break;
    case 'UpdateWorker': updateWorker(s, cmd.workerId, cmd.input, ctx); break;
    case 'LetGoWorker': letGoWorker(s, cmd.workerId, ctx); break;
    case 'AssignWork': assignWork(s, cmd.workerId, cmd.instruction, ctx); break;
    case 'AskTeamLead': askTeamLead(s, cmd.message, ctx); break;
    case 'RequestFoundingAdvice': requestFoundingAdvice(s, ctx); break;
    case 'AddIdea': addIdea(s, cmd.idea, 'human', ctx); break;
    case 'WithdrawIdea': withdrawIdea(s, cmd.ideaId, cmd.reason ?? null, ctx); break;
    case 'RequestMoreIdeas': requestMoreIdeas(s, ctx); break;
    case 'UseSharpenedIdea': useSharpened(s, cmd.ideaId, true, ctx); break;
    case 'DismissSharpenedIdea': useSharpened(s, cmd.ideaId, false, ctx); break;
    case 'RequestBuild': requestBuild(s, cmd.instruction ?? null, ctx); break;
    case 'StartVentureWork': startWithTeam(s, cmd.hires ?? [], ctx); break;
    case 'UpdateModelSettings': updateModelSettings(s, cmd.dailyCapUsd, cmd.fallbackToLocal, ctx); break;
    case 'SetModelConnection': setModelConnection(s, cmd.connected, cmd.label, ctx); break;
    case 'RecordModelUsage': recordModelUsage(s, cmd, ctx); break;
    case 'LogConversation': logConversation(s, cmd, ctx); break;
    case 'RemoveConversation': removeConversation(s, cmd.conversationId, ctx); break;
    case 'OpenIdeaBallot': openIdeaBallot(s, cmd.budget, ctx); break;
    case 'SetIdeaVoteReady': setIdeaVoteReady(s, cmd.ready, ctx); break;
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
  if (ctx.manual && cmd.type !== 'CompleteSetup') rewardAction(s, ctx);
  // D55: after anything except the worker's own bookkeeping, the team moves on by itself when nothing waits on the owners.
  if (!['StartAgentRun', 'RecordAgentStep', 'PersistAgentOutput', 'CancelAgentRun', 'MarkInterruptedRuns', 'CompleteSetup', 'RecordModelUsage', 'SetHosting'].includes(cmd.type) && s.organization) autoContinue(s, ctx);
  return s;
}

/**
 * D83: share mining. An owner earns ACTION_REWARD_UNITS (0.1 share) for each thing they do in the app.
 * One ledger line per owner per day, topped up with each action, so the ledger stays readable.
 */
function rewardAction(s: OrgState, ctx: CommandContext) {
  if (!s.members.some(m => m.id === ctx.actorId)) return;
  const key = `action:${ctx.actorId}:${ctx.now.slice(0, 10)}`;
  const e = s.shareJournal.find(x => x.key === key);
  const units = (e?.unitsDelta ?? 0) + ACTION_REWARD_UNITS;
  const n = Math.round(units / ACTION_REWARD_UNITS);
  const reason = `${n} ${n === 1 ? 'thing' : 'things'} done in the app today`;
  if (e) { e.unitsDelta = units; e.reason = reason; e.at = ctx.now; }
  else s.shareJournal.push({ id: ctx.newId(), memberId: ctx.actorId, unitsDelta: units, sourceType: 'action', sourceId: null, reason, reviewerId: null, key, at: ctx.now });
}

/** True when Tick would change anything (avoids needless writes). */
export function tickDue(state: OrgState, now: string): boolean {
  return state.reservations.some(r => r.state === 'active' && r.expiresAt !== null && r.expiresAt <= now);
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
    inspiration: text(p.inspiration ?? '', 'Ideas you wish you had thought of', { max: 2000 }),
    constraints: text(p.constraints, 'Constraints', { max: 2000 }),
    ideaCriteria: cleanCriteria(p.ideaCriteria),
  };
  if (!profileHasText(out)) fail('invalid_input', 'Fill in at least one part of your founder profile.');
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
  // D60: everyone starts with one generalist on the free local model.
  s.workers.push(starterWorker(ctx.newId(), ctx.actorId, ctx.now, s.modelSettings.noLocal ? 'light' : 'local'));
  s.organization = { id: ctx.newId(), name, mission: null, startPath: cmd.startPath, idea, agentPaused: false, createdAt: ctx.now };
  // A starting idea for prototyping, already written as one page, so it goes straight into the pool (no sharpen run).
  if (cmd.seedIdea) {
    const seed: Idea = { id: ctx.newId(), ...cleanIdea(cmd.seedIdea, 'human'), source: 'human', authorId: ctx.actorId, state: 'candidate', check: null, ventureId: null, createdAt: ctx.now };
    s.ideas.push(seed);
    audit(s, ctx, 'idea_added', 'idea', seed.id, `Starting idea added at setup: ${seed.name}`);
  }
  s.profile = profile;
  s.charters.push({ id: ctx.newId(), version: 1, rules: structuredClone(DEFAULT_RULES), effectiveAt: ctx.now, sourceProposalId: null });
  s.creditJournal.push({ id: ctx.newId(), type: 'issue', amount: INITIAL_CREDITS, reservationId: null, reason: 'Initial treasury', actorType: 'system', key: 'issue:initial', at: ctx.now });
  reserveCredits(s, ctx, { scope: 'operations', ventureId: null, proposalId: null, allowedUse: 'Founding allowance: initial discovery, drafting and next-step assessments', amount: FOUNDING_ALLOWANCE, expiresAt: null });
  s.shareJournal.push({ id: ctx.newId(), memberId: ctx.actorId, unitsDelta: INITIAL_SHARE_UNITS, sourceType: 'founding', sourceId: null, reason: 'Founding shares', reviewerId: null, key: 'issue:founding', at: ctx.now });
  const ev = audit(s, ctx, 'charter_activated', 'organization', s.organization.id, `Charter activated for ${name}: 10,000 credits treasury (500-credit founding allowance), 1,000 shares to ${founderName}`);
  unlock(s, ctx, 'founder', ev);
  // D47: the profile is filled in during setup. The profile task (D32) remains only for setups without one.
  // D69: no founding decisions; with a profile, the team goes straight to gathering ideas.
  if (profileHasText(profile)) { enqueueRun(s, ctx, 'discover', 'Setup complete', null); return; }
  const taskId = ctx.newId();
  s.humanTasks.push({
    id: taskId, ventureId: null, title: 'Complete your founder profile',
    instructions: 'Describe your skills, experience, problems you have run into, people you can reach, resources and constraints. Your team lead uses this to find opportunities where you have a real advantage.',
    evidenceRequirements: 'A completed founder profile. The problems you have run into matter most.',
    state: 'claimed', assigneeId: ctx.actorId, evidence: null, revisionNote: null,
    reviewerId: null, selfVerified: false, sourceProposalId: null, special: 'founder_profile', createdAt: ctx.now, verifiedAt: null,
  });
  audit(s, ctx, 'human_task_published', 'human_task', taskId, 'Human task published: Complete your founder profile', 'system');
}

const EMPTY_PROFILE: FounderProfile = { skills: '', experience: '', problems: '', customerAccess: '', assets: '', interests: '', inspiration: '', constraints: '', ideaCriteria: [...DEFAULT_PROFILE_CRITERIA] };

/** D69: up to 12 short must-haves; none given means the defaults. */
function cleanCriteria(list: string[] | undefined): string[] {
  const out = [...new Set((list ?? []).map(c => text(c, 'Idea criterion', { max: 200 })).filter(Boolean))];
  if (out.length > 12) fail('invalid_input', 'Use at most 12 idea criteria.');
  return out.length ? out : [...DEFAULT_PROFILE_CRITERIA];
}

function profileText(p: FounderProfile): string {
  const rows: [string, string][] = [['Skills', p.skills], ['Experience', p.experience], ['Problems', p.problems], ['Customer access', p.customerAccess], ['Assets', p.assets], ['Interests', p.interests], ['Ideas they wish they had thought of', p.inspiration], ['Constraints', p.constraints]];
  return rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');
}

function updateProfile(s: OrgState, profile: FounderProfile, ctx: CommandContext) {
  setProfile(s, ctx.actorId, cleanProfile(profile));
  audit(s, ctx, 'profile_updated', 'profile', ctx.actorId, `${ownerName(s, ctx.actorId)} updated their founder profile`);
}

/**
 * D80: each owner has a profile. The founder's lives in s.profile, the others' in s.ownerProfiles.
 * The idea criteria are one shared list (kept on s.profile), so any owner's edit changes them for everyone.
 */
export function profileOf(s: OrgState, memberId: string | null | undefined): FounderProfile | null {
  if (!memberId) return null;
  const founder = s.members.find(m => m.founder)?.id;
  const criteria = s.profile?.ideaCriteria ?? [...DEFAULT_PROFILE_CRITERIA];
  if (memberId === founder) return s.profile;
  const p = s.ownerProfiles?.[memberId];
  return p ? { ...p, ideaCriteria: criteria } : null;
}

function setProfile(s: OrgState, memberId: string, p: FounderProfile) {
  const founder = s.members.find(m => m.founder)?.id;
  if (memberId === founder || !founder) { s.profile = p; return; }
  s.ownerProfiles = { ...(s.ownerProfiles ?? {}), [memberId]: { ...p, ideaCriteria: [] } };
  s.profile = { ...(s.profile ?? EMPTY_PROFILE), ideaCriteria: [...p.ideaCriteria] };
}

/** Every owner's profile with something in it, founder first. */
export function ownerProfiles(s: OrgState): { memberId: string; name: string; profile: FounderProfile }[] {
  return s.members.map(m => ({ memberId: m.id, name: m.displayName, profile: profileOf(s, m.id) }))
    .filter((x): x is { memberId: string; name: string; profile: FounderProfile } => profileHasText(x.profile));
}

/**
 * D80: a new owner joins with the invite link. They get an equal share: the average current holding,
 * so equal owners stay equal and everyone else's percentage shrinks the same way.
 */
function joinOrganization(s: OrgState, rawName: string, profile: FounderProfile, ctx: CommandContext) {
  const name = text(rawName, 'Your name', { required: true, max: 60 });
  if (s.members.some(m => m.id === ctx.actorId)) fail('invalid_state', 'You are already an owner.');
  if (s.members.some(m => m.displayName.trim().toLowerCase() === name.toLowerCase())) fail('invalid_input', `${name} is already an owner. Sign in as them instead, or use another name.`);
  const p = cleanProfile({ ...profile, ideaCriteria: s.profile?.ideaCriteria ?? [...DEFAULT_PROFILE_CRITERIA] });
  const before = s.members.length;
  const units = before ? Math.max(1, Math.round(outstandingUnits(s) / before)) : INITIAL_SHARE_UNITS;
  s.members.push({ id: ctx.actorId, displayName: name, founder: false });
  s.ownerProfiles = { ...(s.ownerProfiles ?? {}), [ctx.actorId]: { ...p, ideaCriteria: [] } };
  s.shareJournal.push({ id: ctx.newId(), memberId: ctx.actorId, unitsDelta: units, sourceType: 'joined', sourceId: null, reason: 'Joined as an owner (equal share)', reviewerId: null, key: `issue:join:${ctx.actorId}`, at: ctx.now });
  const pct = ((units / outstandingUnits(s)) * 100).toFixed(1).replace(/\.0$/, '');
  audit(s, ctx, 'member_joined', 'member', ctx.actorId, `${name} joined as an owner with ${formatShares(units)} shares (${pct}%)`);
}

function setHosting(s: OrgState, hosted: boolean, ctx: CommandContext) {
  s.modelSettings = { ...s.modelSettings, noLocal: !!hosted, fallbackToLocal: hosted ? false : s.modelSettings.fallbackToLocal };
  // The team lead starts on Local; with no local model it moves to Light, the cheapest Claude model.
  if (hosted) for (const w of s.workers) if (w.state === 'active' && w.tier === 'local') {
    w.tier = 'light';
    audit(s, ctx, 'worker_model_changed', 'worker', w.id, `${w.name} moved to Light: there is no local model on the hosted app`, 'system');
  }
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
      return fail('invalid_input', 'Choose what this decision does.');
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
      break;
    }
    case 'SET_PROOF_GOAL': {
      const v = s.ventures.find(x => x.id === a.ventureId) ?? fail('not_found', 'Venture not found.');
      if (!TESTING_STAGES.includes(v.stage)) fail('invalid_state', `The proof goal applies while a venture is in Testing; “${v.name}” is in ${v.stage.toLowerCase()}.`);
      break;
    }
    case 'AMEND_CHARTER':
      validateRules(a.changes, currentCharter(s).rules);
      break;
  }
}

function checkCredits(s: OrgState, amount: number) {
  const { available } = creditSummary(s);
  if (amount > available) fail('insufficient_credits', `This needs ${amount.toLocaleString('en-US')} credits but only ${available.toLocaleString('en-US')} credits are available.`);
}

function createProposal(s: OrgState, cmd: Extract<Command, { type: 'CreateProposal' }>, ctx: CommandContext) {
  if (cmd.source !== 'human' && cmd.source !== 'agent_manual') fail('forbidden', 'Agent decisions come only through the agent runtime.');
  const p = buildDraft(s, cmd.input, cmd.source, ctx);
  if (cmd.openNow && cmd.source === 'human') openProposal(s, p, ctx);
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
    resolvedAt: null,
    resolutionNote: null,
  };
  s.nextProposalNumber++;
  s.proposals.push(p);
  const note = p.source === 'agent_manual' ? ' (agent draft, entered manually)' : p.source === 'agent' ? ' by the workers' : '';
  audit(s, ctx, 'proposal_created', 'proposal', p.id, `${label(p)} drafted${note}: ${p.title}`, p.source === 'agent' ? 'agent' : 'human');
  return p;
}

/** Votes stay open until they're decided: enough weight approves, or everyone has voted, or an owner cancels. */
function openProposal(s: OrgState, p: Proposal, ctx: CommandContext) {
  if (p.status !== 'DRAFT') fail('invalid_state', `${label(p)} is ${p.status.toLowerCase()}, not a draft.`);
  checkPreconditions(s, p.action);
  checkCredits(s, p.requestedCredits);
  const charter = currentCharter(s);
  const weights = s.members.map(m => ({ memberId: m.id, units: memberUnits(s, m.id) })).filter(w => w.units > 0);
  p.snapshot = {
    rulesVersion: charter.version,
    threshold: structuredClone(p.category === 'constitutional' ? charter.rules.constitutionalThreshold : charter.rules.ordinaryThreshold),
    quorum: structuredClone(charter.rules.quorum),
    weights,
    eligibleUnits: weights.reduce((sum, w) => sum + w.units, 0),
  };
  p.status = 'OPEN';
  p.openedAt = ctx.now;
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
  if (p.status !== 'DRAFT' && p.status !== 'OPEN') fail('invalid_state', 'Only drafts and open decisions can be cancelled.');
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
  if (p.status !== 'OPEN') fail('invalid_state', 'Voting is closed on this decision.');
  if (!p.snapshot?.weights.some(w => w.memberId === ctx.actorId)) fail('not_eligible', 'You held no voting weight when this decision opened.');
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
    startVentureWork(s, ctx, `${label(p)} approved`, p.id);
  } else if (a.kind === 'CHANGE_VENTURE_STAGE' && (a.toStage === 'STOPPED' || a.toStage === 'COMPLETED')) {
    enqueueRun(s, ctx, 'next_step', `${label(p)} approved: venture ${a.toStage.toLowerCase()}`, p.id);
  }
}

function createVenture(s: OrgState, ctx: CommandContext, v: VentureDraft, budget: number, src: { proposalId: string | null; ballotId: string | null }): string {
  const id = ctx.newId();
  const goal = { ...DEFAULT_PROOF_GOAL };
  s.ventures.push({ id, ...v, proofGoal: goal, proofSuggestion: null, stage: 'TESTING', stageBeforePause: null, pivots: [], createdByProposalId: src.proposalId, createdByBallotId: src.ballotId, createdAt: ctx.now, archivedAt: null, teamReadyAt: null });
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
        }
      }
      const verb = a.pivotHypothesis !== null ? `pivoted (${from} → ${a.toStage})` : `${from} → ${a.toStage}`;
      const ev = audit(s, ctx, 'venture_stage_changed', 'venture', v.id, `${v.name}: ${verb}`, 'system');
      if (hadEvidence) unlock(s, ctx, 'evidence_based', ev);
      if (a.pivotHypothesis !== null || a.toStage === 'STOPPED') unlock(s, ctx, 'pivot', ev);
      break;
    }
    case 'AMEND_CHARTER': {
      const prev = currentCharter(s);
      const rules = validateRules(a.changes, prev.rules);
      s.charters.push({ id: ctx.newId(), version: prev.version + 1, rules, effectiveAt: ctx.now, sourceProposalId: p.id });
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
        if (activeVenture(s)) startVentureWork(s, ctx, 'Founding track complete', null);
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
      if (!['for_profit', 'experimental'].includes(v.mission)) fail('invalid_input', 'Choose a mission.');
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

function publishHumanTask(s: OrgState, draft: TaskDraft, ctx: CommandContext) {
  const task = cleanTask(draft);
  const id = ctx.newId();
  s.humanTasks.push({
    id, ventureId: activeVenture(s)?.id ?? null, ...task, state: 'open',
    assigneeId: null, evidence: null, revisionNote: null, reviewerId: null, selfVerified: false,
    sourceProposalId: null, special: null, createdAt: ctx.now, verifiedAt: null,
  });
  audit(s, ctx, 'human_task_published', 'human_task', id, `Human task published: ${task.title}`);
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
  const clean = cleanProfile(profile);
  setProfile(s, ctx.actorId, clean);
  t.evidence = profileText(clean);
  t.state = 'submitted';
  audit(s, ctx, 'evidence_submitted', 'human_task', t.id, 'Founder profile submitted');
  // D69: with the profile in, the team starts gathering ideas (owners can add their own too).
  if (!activeVenture(s)) enqueueRun(s, ctx, 'discover', 'Founder profile submitted', null);
}

function verifyTask(s: OrgState, id: string, ctx: CommandContext) {
  const t = getTask(s, id);
  if (t.state !== 'submitted') fail('invalid_state', t.state === 'verified' ? 'This task is already verified.' : 'There is no submitted evidence to verify.');
  // D46: with more than one owner, nobody verifies their own work (the founder profile is onboarding and exempt).
  if (s.members.length > 1 && t.assigneeId === ctx.actorId && t.special !== 'founder_profile') fail('forbidden', 'Another owner has to verify a task you did yourself.');
  t.state = 'verified'; t.reviewerId = ctx.actorId; t.selfVerified = t.reviewerId === t.assigneeId; t.verifiedAt = ctx.now;
  const isProfile = t.special === 'founder_profile';
  // The profile task is onboarding, not demand evidence, and not real-world field work.
  if (!isProfile) s.findings.push({ id: ctx.newId(), ventureId: t.ventureId, label: 'founder_evidence', statement: `${t.title}: ${t.evidence}`, sourceUrl: null, humanTaskId: t.id, createdAt: ctx.now });
  const ev = audit(s, ctx, 'human_task_verified', 'human_task', t.id, `Verified${t.selfVerified ? ' (self-verified)' : ''}: ${t.title}`);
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
  audit(s, ctx, 'human_task_rejected', 'human_task', t.id, `Rejected: ${t.title}`);
}

function cancelTask(s: OrgState, id: string, ctx: CommandContext) {
  const t = getTask(s, id);
  if (t.state !== 'open' && t.state !== 'claimed') fail('invalid_state', 'Only open or claimed tasks can be cancelled.');
  t.state = 'cancelled';
  audit(s, ctx, 'human_task_cancelled', 'human_task', t.id, `Cancelled: ${t.title}`);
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
  const stuck = q.runId ? s.agentRuns.find(r => r.id === q.runId && STOPPED.includes(r.state)) : undefined;
  if (stuck) {
    // D66: a question about stuck work. Go again, skip it, or use the owner's words to decide what's next.
    if (q.answer === STUCK_AGAIN || q.answer === STUCK_RESUME) {
      if (!s.agentRuns.some(x => x.state === 'queued' && x.purpose === stuck.purpose)) {
        // Same worker if they're still on the team; otherwise whoever suits the work now.
        const still = stuck.workerId && s.workers.some(w => w.id === stuck.workerId && w.state === 'active') ? stuck.workerId : null;
        enqueueRun(s, ctx, stuck.purpose, `Retry: ${stuck.trigger}`, stuck.triggerRef, stuck.id, still);
      }
    } else if (q.answer !== STUCK_SKIP) enqueueRun(s, ctx, 'incorporate_answer', 'Question answered', q.id);
    return;
  }
  if (q.runId) enqueueRun(s, ctx, 'incorporate_answer', 'Question answered', q.id);
}

// ---------------------------------------------------------------- stuck work becomes a question (D66)

const STOPPED: AgentRun['state'][] = ['interrupted', 'failed', 'blocked'];
const FOUNDING_GATE = 'Waiting for the founding decisions.';
const STUCK_RESUME = 'Pick it back up';
const STUCK_AGAIN = 'Try again';
const STUCK_SKIP = 'Skip it';

/** Work that stopped short asks the owners what to do, instead of leaving the team idle behind a Retry button. */
function askAboutStuckRun(s: OrgState, r: AgentRun, ctx: CommandContext) {
  if (!STOPPED.includes(r.state) || isSpendCapStop(r.summary) || r.blocker === FOUNDING_GATE) return;
  if (s.questions.some(q => q.runId === r.id)) return;
  const w = r.workerId ? s.workers.find(x => x.id === r.workerId) : null;
  const who = w ? `Your ${jobTitle(w.job)}` : 'The team';
  const what = PURPOSE_TEXT[r.purpose].toLowerCase();
  const why = clip(r.blocker || firstLine(r.summary) || 'No reason was given.', 400);
  const [prompt, go] = r.state === 'interrupted'
    ? [`${who} was in the middle of "${what}" when the app stopped. Pick it back up?`, STUCK_RESUME]
    : r.state === 'blocked'
      ? [`${who} is stuck on "${what}": ${why} How should the team go on?`, STUCK_AGAIN]
      : [`The work on "${what}" (${who.replace('Your ', 'your ')}) failed: ${why} What should the team do?`, STUCK_AGAIN];
  const id = ctx.newId();
  s.questions.push({ id, ventureId: r.ventureId ?? activeVenture(s)?.id ?? null, prompt, options: [go, STUCK_SKIP], answer: null, runId: r.id, state: 'open', createdAt: ctx.now, answeredAt: null });
  audit(s, ctx, 'question_asked', 'question', id, `Question added: ${prompt.slice(0, 80)}`, 'system');
}

const firstLine = (t: string | null | undefined) => (t ?? '').split('\n')[0].trim();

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
  validate_idea: 'Sharpen your idea',
  execute: 'Work on the approved scope',
  redraft: 'Redraft a rejected decision',
  incorporate_evidence: 'Use new evidence',
  incorporate_answer: 'Use your answer',
  next_step: 'Propose the next step',
  assignment: 'Do an assignment',
  build: 'Build the product',
  lead_request: 'Answer an owner',
  kickoff: 'Write the kickoff plan',
};
export function purposeText(p: AgentPurpose) { return PURPOSE_TEXT[p]; }

const MAX_DRAFTS_PER_RUN = 3;
const OPERATIONS_PURPOSES: AgentPurpose[] = ['founding_advice', 'check_ideas', 'discover', 'validate_idea'];
const VENTURE_PURPOSES: AgentPurpose[] = ['execute', 'next_step', 'incorporate_evidence', 'build', 'kickoff'];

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

/** D59: a venture's first job is a first version the owners can see; after that, regular venture work. */
function startVentureWork(s: OrgState, ctx: CommandContext, trigger: string, ref: string | null) {
  const v = activeVenture(s);
  // D71/D72: the team lead writes a short kickoff plan first, even before the team is picked, so the plan can say which roles it needs.
  if (v && needsKickoff(s, v, ctx.now)) { queueKickoff(s, ctx, v, trigger, ref); return; }
  // D62: other work waits until the owners pick the team and press Start work.
  if (v && !v.teamReadyAt) return;
  // A kickoff still being written goes first; the team's loop queues the MVP build after it.
  if (v && kickoffPending(s, v)) return;
  const built = !!v && s.builds.some(b => b.ventureId === v.id);
  enqueueRun(s, ctx, built ? 'execute' : 'build', trigger, ref);
}

/**
 * D71: a venture needs a kickoff plan when it has no plan, a team lead who can run, and no kickoff run
 * waiting, running or stuck. A skipped kickoff stays skipped: the MVP build goes ahead without it.
 */
function needsKickoff(s: OrgState, v: Venture, now: string): boolean {
  const lead = teamLead(s);
  if (v.kickoff || !lead || !tierReady(s, lead.tier, now)) return false;
  return !s.agentRuns.some(r => r.purpose === 'kickoff' && r.ventureId === v.id && r.state !== 'cancelled');
}

function kickoffPending(s: OrgState, v: Venture): boolean {
  return s.agentRuns.some(r => r.purpose === 'kickoff' && r.ventureId === v.id && (r.state === 'queued' || r.state === 'running'));
}

function queueKickoff(s: OrgState, ctx: CommandContext, v: Venture, trigger: string, ref: string | null, auto = false): void {
  const lead = teamLead(s);
  if (!lead) return;
  const before = s.agentRuns.length;
  enqueueRun(s, ctx, 'kickoff', trigger, ref ?? v.id, null, lead.id);
  const run = s.agentRuns[before];
  if (!run) return;
  run.assignedBecause = `A new venture starts with a kickoff plan from ${lead.name}, the team lead.`;
  if (auto) run.auto = true;
  jumpLine(s, run);
}

function enqueueRun(s: OrgState, ctx: CommandContext, purpose: AgentPurpose, trigger: string, triggerRef: string | null, retryOf: string | null = null, workerId: string | null = null, onlyAuto = false) {
  // Founding gate (D40, reordered D49): founding advice can always run; finding and checking ideas
  // waits for the three direction decisions; venture work waits for all four.
  if (purpose !== 'founding_advice' && !directionComplete(s)) return;
  if (!OPERATIONS_PURPOSES.includes(purpose) && purpose !== 'assignment' && purpose !== 'lead_request' && !foundingComplete(s)) return;
  // Venture work needs a venture (a stop or completion leaves none).
  if (VENTURE_PURPOSES.includes(purpose) && !activeVenture(s)) return;
  const ventureId = OPERATIONS_PURPOSES.includes(purpose) ? null : activeVenture(s)?.id ?? null;
  // One waiting run per kind of work; sharpening is per idea (D59), so each idea gets its own.
  if (purpose !== 'assignment' && purpose !== 'lead_request' && s.agentRuns.some(r => r.state === 'queued' && r.purpose === purpose && r.ventureId === ventureId && (purpose !== 'validate_idea' || r.triggerRef === triggerRef))) return;
  const run: AgentRun = {
    id: ctx.newId(), purpose, trigger, triggerRef, ventureId, reservationId: pickReservation(s, purpose),
    state: 'queued', outcome: null, summary: null, blocker: null, creditsUsed: 0, steps: [],
    createdAt: ctx.now, startedAt: null, endedAt: null, retryOf,
  };
  assign(s, run, ctx.actorId, workerId, onlyAuto);
  s.agentRuns.push(run);
  audit(s, ctx, 'agent_run_queued', 'agent_run', run.id, `${workerLabel(s, run.workerId)} queued: ${PURPOSE_TEXT[purpose]} (${trigger})`, 'system');
}

function getRun(s: OrgState, id: string): AgentRun {
  return s.agentRuns.find(r => r.id === id) ?? fail('not_found', 'Worker run not found.');
}

function runningRun(s: OrgState, id: string): AgentRun {
  const r = getRun(s, id);
  if (r.state !== 'running') fail('invalid_state', `This run is ${r.state}, not running.`);
  return r;
}

function requestNextStep(s: OrgState, ctx: CommandContext, workerId: string | null) {
  if (!foundingComplete(s)) fail('invalid_state', 'Finish the founding decisions first. Workers start venture work once all four are decided.');
  if (s.agentRuns.some(r => r.state === 'queued' || r.state === 'running')) fail('invalid_state', 'The workers already have work queued or running.');
  if (workerId) activeWorker(s, workerId);
  enqueueRun(s, ctx, 'next_step', workerId ? `${ownerName(s, ctx.actorId)} asked ${workerLabel(s, workerId)} for the next step` : 'You asked for the next step', null, null, workerId);
}

// ---------------------------------------------------------------- hired workers (D53)

const ownerName = (s: OrgState, id: string) => s.members.find(m => m.id === id)?.displayName ?? 'An owner';

export function workerLabel(s: OrgState, id: string | null | undefined): string {
  const w = id ? s.workers.find(x => x.id === id) : null;
  return w ? `${w.name} (${jobTitle(w.job)})` : 'Workers';
}

function activeWorker(s: OrgState, id: string): HiredWorker {
  const w = s.workers.find(x => x.id === id) ?? fail('not_found', 'Worker not found.');
  if (w.state !== 'active') fail('invalid_state', `${w.name} no longer works here.`);
  return w;
}

/** Best-suited active worker for a run: the right job first, then whoever worked least recently. D72: no owner has their own workers. */
function pickWorker(s: OrgState, purpose: AgentPurpose, actorId: string, now = new Date().toISOString(), onlyAuto = false): string | null {
  // onlyAuto: work the team queues by itself goes only to workers who may take automatic turns (D60).
  const all = s.workers.filter(w => w.state === 'active' && (!onlyAuto || autoEligible(s, w, now)));
  if (!all.length) return null;
  // D60: prefer workers whose model can run now (hosted ones pause when Claude isn't connected or the cap is hit).
  const ready = all.filter(w => tierReady(s, w.tier, now));
  const active = ready.length ? ready : all;
  const prefs = JOBS_FOR_PURPOSE[purpose] ?? [];
  // D65: the team lead does other work only when nobody better suited is on the team.
  const jobRank = (w: HiredWorker) => { const i = prefs.indexOf(w.job); return i >= 0 ? i : w.job === 'team_lead' ? prefs.length + 1 : prefs.length; };
  const lastRun = (w: HiredWorker) => s.agentRuns.filter(r => r.workerId === w.id).reduce((m, r) => (r.createdAt > m ? r.createdAt : m), '');
  const ranked = [...active].sort((a, b) =>
    jobRank(a) - jobRank(b)
    || lastRun(a).localeCompare(lastRun(b)));
  return ranked[0].id;
}

/** Give a run to a worker and say why, so the owners can see the reasoning (D54). */
function assign(s: OrgState, r: AgentRun, actorId: string, chosen: string | null = null, onlyAuto = false) {
  r.workerId = chosen ?? pickWorker(s, r.purpose, actorId, r.createdAt, onlyAuto);
  const w = r.workerId ? s.workers.find(x => x.id === r.workerId) : null;
  if (!w) { r.assignedBecause = null; return; }
  const task = `“${PURPOSE_TEXT[r.purpose]}”`;
  const prefs = JOBS_FOR_PURPOSE[r.purpose] ?? [];
  if (chosen) r.assignedBecause = `${ownerName(s, actorId)} gave this to ${w.name} directly.`;
  else if (prefs[0] === w.job) r.assignedBecause = `${task} is ${article(jobTitle(w.job))} job, so it went to ${w.name}.`;
  else if (prefs.includes(w.job)) r.assignedBecause = `Nobody on the team is ${article(jobTitle(prefs[0]))}, so ${task} went to ${w.name}, the next best fit.`;
  else r.assignedBecause = `Nobody on the team specializes in ${task}, so it went to ${w.name}.`;
}

/** D55: an owner gives one worker a specific job in their own words. It goes to the front of the line. */
function assignWork(s: OrgState, workerId: string, instruction: string, ctx: CommandContext) {
  const w = activeWorker(s, workerId);
  const words = text(instruction, 'Assignment', { required: true, max: 600 });
  // D72: one front door. With a team lead, work for a teammate goes through the lead, who checks it against the plan and the other owners.
  if (teamLead(s) && w.job !== 'team_lead') { askTeamLead(s, `Please give this to ${w.name} (${jobTitle(w.job)}): ${words}`, ctx); return; }
  if (s.agentRuns.some(r => r.state === 'queued' && r.workerId === w.id && r.purpose === 'assignment')) fail('invalid_state', `${w.name} already has an assignment waiting. Cancel it or wait until it starts.`);
  const before = s.agentRuns.length;
  enqueueRun(s, ctx, 'assignment', `${ownerName(s, ctx.actorId)}: \u201c${clip(words, 80)}\u201d`, null, null, w.id);
  const run = s.agentRuns[before] ?? fail('invalid_state', 'Could not queue the assignment.');
  run.instruction = words;
  run.assignedBecause = `${ownerName(s, ctx.actorId)} assigned this to ${w.name}.`;
  // Jump the line: move it ahead of other waiting work.
  s.agentRuns.splice(before, 1);
  const firstQueued = s.agentRuns.findIndex(r => r.state === 'queued');
  s.agentRuns.splice(firstQueued < 0 ? s.agentRuns.length : firstQueued, 0, run);
}

function cleanRoles(x: unknown): { job: WorkerJob; why: string }[] {
  if (!Array.isArray(x)) return [];
  const jobs: WorkerJob[] = WORKER_JOBS.map(j => j.key as WorkerJob).filter(k => k !== 'team_lead');
  const seen = new Set<string>();
  return x.map(r => ({ job: String((r as { job?: unknown })?.job ?? '') as WorkerJob, why: String((r as { why?: unknown })?.why ?? '').trim().slice(0, 240) }))
    .filter(r => jobs.includes(r.job) && !seen.has(r.job) && seen.add(r.job))
    .slice(0, MAX_TEAM_SIZE);
}

/** D65: the team lead, who takes the owners' questions and hands work out. */
export function teamLead(s: OrgState): HiredWorker | null {
  return s.workers.find(w => w.state === 'active' && w.job === 'team_lead') ?? null;
}

const MAX_LEAD_WAITING = 3;
const MAX_DELEGATIONS_PER_RUN = 2;
const MAX_KICKOFF_ASSIGNMENTS = 3;

/** Move a just-queued run to the front of the line. */
function jumpLine(s: OrgState, run: AgentRun) {
  s.agentRuns.splice(s.agentRuns.indexOf(run), 1);
  const firstQueued = s.agentRuns.findIndex(r => r.state === 'queued');
  s.agentRuns.splice(firstQueued < 0 ? s.agentRuns.length : firstQueued, 0, run);
}

/** D65: an owner asks the team lead something. The lead answers, or hands it to the right teammate. */
function askTeamLead(s: OrgState, message: string, ctx: CommandContext) {
  const lead = teamLead(s) ?? fail('invalid_state', 'Your team has no team lead.');
  const words = text(message, 'Message', { required: true, max: 600 });
  const waiting = s.agentRuns.filter(r => r.state === 'queued' && r.purpose === 'lead_request').length;
  if (waiting >= MAX_LEAD_WAITING) fail('invalid_state', `${lead.name} already has ${MAX_LEAD_WAITING} questions waiting. Give them a moment.`);
  const before = s.agentRuns.length;
  enqueueRun(s, ctx, 'lead_request', `${ownerName(s, ctx.actorId)}: \u201c${clip(words, 80)}\u201d`, null, null, lead.id);
  const run = s.agentRuns[before] ?? fail('invalid_state', 'Could not send the question.');
  run.instruction = words;
  run.reply = null;
  run.assignedBecause = `${ownerName(s, ctx.actorId)} asked the team lead.`;
  run.requestedBy = ctx.actorId;
  jumpLine(s, run);
}

/** The team lead hands work to a teammate: a build for product changes, an assignment for anything else. */
function delegate(s: OrgState, r: AgentRun, o: Extract<AgentOutput, { type: 'delegate' }>, ctx: CommandContext) {
  if (r.purpose !== 'lead_request' && r.purpose !== 'kickoff') fail('forbidden', 'Only the team lead hands out work, while answering an owner or kicking off a venture.');
  const most = r.purpose === 'kickoff' ? MAX_KICKOFF_ASSIGNMENTS : MAX_DELEGATIONS_PER_RUN;
  if (s.agentRuns.filter(x => x.delegatedFrom === r.id).length >= most) fail('forbidden', `Hand out at most ${most} pieces of work per ${r.purpose === 'kickoff' ? 'kickoff' : 'request'}.`);
  if (r.purpose === 'kickoff' && !activeVenture(s)?.kickoff) fail('invalid_state', 'Save the kickoff plan with save_kickoff_plan first, then hand out the first work.');
  if (r.purpose === 'kickoff' && !activeVenture(s)?.teamReadyAt) fail('invalid_state', 'The owners haven\u2019t picked the team yet. The plan is enough for now: the MVP build starts when they press Start work.');
  const key = String(o.worker ?? '').trim().toLowerCase();
  const active = s.workers.filter(w => w.state === 'active');
  const w = active.find(x => x.id.toLowerCase() === key) ?? active.find(x => x.name.toLowerCase() === key)
    ?? active.find(x => x.name.toLowerCase().split(' ')[0] === key.split(' ')[0])
    ?? fail('not_found', `Nobody on the team matches "${o.worker}". Use a name from the team list.`);
  if (!tierReady(s, w.tier, ctx.now)) fail('invalid_state', `${w.name} can't run right now (${tierDef(w.tier).name} model not available). Pick someone else or do it yourself.`);
  const lead = s.workers.find(x => x.id === r.workerId);
  const words = text(o.instruction, 'Instruction', { required: true, max: 600 });
  const why = text(o.reason, 'Reason', { max: 200 });
  const because = `${lead?.name ?? 'The team lead'}, the team lead, gave this to ${w.name}${why ? `: ${why}` : '.'}`;
  let run: AgentRun | undefined;
  if (o.build) {
    requestBuild(s, words, ctx);
    run = s.agentRuns.filter(x => x.state === 'queued' && x.purpose === 'build').at(-1);
  } else {
    if (s.agentRuns.some(x => x.state === 'queued' && x.workerId === w.id && x.purpose === 'assignment')) fail('invalid_state', `${w.name} already has an assignment waiting. Pick someone else or answer yourself.`);
    const before = s.agentRuns.length;
    enqueueRun(s, ctx, 'assignment', `${lead?.name ?? 'Team lead'}: \u201c${clip(words, 80)}\u201d`, null, null, w.id);
    run = s.agentRuns[before];
    if (run) { run.instruction = words; jumpLine(s, run); }
  }
  if (!run) fail('invalid_state', 'Could not hand out the work.');
  run.workerId = w.id;
  run.assignedBecause = because;
  run.delegatedFrom = r.id;
  // Work the lead hands out during an automatic turn is automatic too, so it counts against the automatic share (D79).
  if (r.auto) run.auto = true;
  audit(s, ctx, 'work_delegated', 'agent_run', run.id, because, 'agent');
}

export const AUTO_RUNS_PER_DAY = 12;

// ---------- D60: model tiers, spend and the daily cap ----------

function starterName(s: OrgState) {
  return s.workers.find(w => w.templateKey === 'starter' && w.state === 'active')?.name ?? 'the team';
}

/** D62: the owners pick the venture's team (hiring any new workers) and put them to work. */
function startWithTeam(s: OrgState, hires: WorkerInput[], ctx: CommandContext) {
  const v = activeVenture(s) ?? fail('no_active_venture', 'Choose a venture first.');
  if (v.teamReadyAt) fail('invalid_state', 'Work on this venture has already started.');
  if (!Array.isArray(hires) || hires.length > MAX_TEAM_SIZE) fail('invalid_input', `Hire at most ${MAX_TEAM_SIZE} workers at once.`);
  for (const h of hires) hireWorker(s, h, ctx);
  const team = s.workers.filter(w => w.state === 'active');
  if (!team.length) fail('invalid_state', 'Hire at least one worker to start.');
  v.teamReadyAt = ctx.now;
  const ev = audit(s, ctx, 'team_assembled', 'venture', v.id, `${ownerName(s, ctx.actorId)} started work on ${v.name} with ${team.map(w => `${w.name} (${jobTitle(w.job)})`).join(', ')}`);
  unlock(s, ctx, 'team_assembled', ev);
  startVentureWork(s, ctx, 'Team assembled', v.id);
}

export function defaultModelSettings(): ModelSettings {
  return { dailyCapUsd: DEFAULT_DAILY_CAP_USD, fallbackToLocal: false, connected: false, connectionLabel: null };
}

function starterWorker(id: string, ownerId: string, at: string, tier: ModelTier): HiredWorker {
  return {
    id, name: STARTER_WORKER_NAME, job: 'team_lead', style: 'careful', templateKey: 'starter',
    direction: 'Keep the team focused on the one next thing that matters, and keep things simple.',
    tier, hiredBy: ownerId, state: 'active', hiredAt: at, letGoAt: null,
  };
}

/** Hosted spend is counted per UTC day. */
const dayOf = (iso: string) => iso.slice(0, 10);
const monthOf = (iso: string) => iso.slice(0, 7);

/** Hosted spend: today, this month, all time, and per owner (the company's model costs). */
export function modelSpend(s: OrgState, now: string) {
  const day = dayOf(now), month = monthOf(now);
  const byOwner = new Map<string, { today: number; month: number; total: number }>();
  let today = 0, thisMonth = 0, total = 0, runsToday = 0;
  for (const u of s.modelUsage) {
    const o = byOwner.get(u.ownerId) ?? { today: 0, month: 0, total: 0 };
    o.total += u.costUsd; total += u.costUsd;
    if (monthOf(u.at) === month) { o.month += u.costUsd; thisMonth += u.costUsd; }
    if (dayOf(u.at) === day) { o.today += u.costUsd; today += u.costUsd; }
    byOwner.set(u.ownerId, o);
  }
  for (const r of s.agentRuns) if (r.auto && dayOf(r.createdAt) === day && tierOfRun(s, r) !== 'local') runsToday++;
  const capUsd = s.modelSettings.dailyCapUsd;
  const autoCapUsd = Math.round(capUsd * AUTO_SPEND_SHARE * 100) / 100;
  return {
    today, month: thisMonth, total, hostedAutoRunsToday: runsToday,
    capUsd, capReached: today >= capUsd,
    autoCapUsd, autoCapReached: today >= autoCapUsd,
    owners: s.members.map(m => ({ ownerId: m.id, name: m.displayName, ...(byOwner.get(m.id) ?? { today: 0, month: 0, total: 0 }) })),
  };
}

function tierOfRun(s: OrgState, r: AgentRun): ModelTier {
  return s.workers.find(w => w.id === r.workerId)?.tier ?? 'local';
}

/** Can a worker on this tier run right now? Local always can. */
export function tierReady(s: OrgState, tier: ModelTier, now: string): boolean {
  if (tier === 'local') return true;
  return s.modelSettings.connected && !modelSpend(s, now).capReached;
}

/** May this worker take an automatic turn? Hosted workers get at most HOSTED_AUTO_RUNS_PER_DAY a day, within the automatic share of the cap (D79). */
function autoEligible(s: OrgState, w: HiredWorker, now: string): boolean {
  if (w.tier === 'local') return true;
  const spend = modelSpend(s, now);
  return tierReady(s, w.tier, now) && !spend.autoCapReached && spend.hostedAutoRunsToday < HOSTED_AUTO_RUNS_PER_DAY;
}

/**
 * Which model a run uses, decided before it starts (D60). Never switches silently: a hosted worker that
 * can't run either pauses, or runs on Local only when the owners ticked the fallback, and the reason says so.
 */
export function runModelPlan(s: OrgState, runId: string, now: string):
  | { ok: true; tier: ModelTier; model: string; fellBack: string | null }
  | { ok: false; reason: string } {
  const run = s.agentRuns.find(r => r.id === runId);
  const tier = run ? tierOfRun(s, run) : 'local';
  if (tier === 'local') return { ok: true, tier, model: tierDef('local').model, fellBack: null };
  const spend = modelSpend(s, now);
  const why = !s.modelSettings.connected ? 'Claude isn’t connected.' : spend.capReached ? SPEND_CAP_MESSAGE : run?.auto && spend.autoCapReached ? AUTO_CAP_MESSAGE : null;
  if (!why) return { ok: true, tier, model: tierDef(tier).model, fellBack: null };
  if (s.modelSettings.fallbackToLocal) return { ok: true, tier: 'local', model: tierDef('local').model, fellBack: `${why} Ran on the local model instead, as the owners chose.` };
  return { ok: false, reason: isSpendCapStop(why) ? why : `${why} Connect it in Settings → Models.` };
}

/** Cost in US dollars of one call on a tier. */
export function usageCost(tier: ModelTier, u: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number }): number {
  const p = tierDef(tier);
  // D77: some models charge more for long prompts (Claude Haiku 5.5 above 100K input tokens).
  const prompt = u.inputTokens + u.cacheReadTokens + u.cacheWriteTokens;
  const m = p.longAbove && prompt > p.longAbove ? p.longMultiplier ?? 1 : 1;
  return (m * (u.inputTokens * p.inputPerM + u.outputTokens * p.outputPerM + u.cacheReadTokens * p.cacheReadPerM + u.cacheWriteTokens * p.cacheWritePerM)) / 1_000_000;
}

/** The model a job starts on: its recommended tier, or Light where there is no local model (D80). */
export function recommendedTier(s: Pick<OrgState, 'modelSettings'>, job: WorkerJob): ModelTier {
  const t = JOB_TIER[job];
  return t === 'local' && s.modelSettings.noLocal ? 'light' : t;
}

function updateModelSettings(s: OrgState, cap: number, fallbackToLocal: boolean, ctx: CommandContext) {
  if (s.modelSettings.noLocal) fallbackToLocal = false;
  const n = Number(cap);
  if (!Number.isFinite(n) || n < 0 || n > MAX_DAILY_CAP_USD) fail('invalid_input', `The daily cap must be between $0 and ${MAX_DAILY_CAP_USD}.`);
  const before = s.modelSettings;
  s.modelSettings = { ...before, dailyCapUsd: Math.round(n * 100) / 100, fallbackToLocal: !!fallbackToLocal };
  audit(s, ctx, 'model_settings_updated', 'organization', s.organization?.id ?? 'org',
    `${ownerName(s, ctx.actorId)} set the daily hosted spend cap to ${s.modelSettings.dailyCapUsd.toFixed(2)}${s.modelSettings.fallbackToLocal ? ', using the local model when hosted is unavailable' : ''}`);
}

function setModelConnection(s: OrgState, connected: boolean, label: string | null, ctx: CommandContext) {
  s.modelSettings = { ...s.modelSettings, connected: !!connected, connectionLabel: connected ? (label ? clip(String(label), 60) : null) : null };
  audit(s, ctx, connected ? 'model_connected' : 'model_disconnected', 'organization', s.organization?.id ?? 'org',
    connected ? `Claude connected${s.modelSettings.connectionLabel ? ` (${s.modelSettings.connectionLabel})` : ''}` : 'Claude disconnected', 'system');
}

function recordModelUsage(s: OrgState, c: Extract<Command, { type: 'RecordModelUsage' }>, ctx: CommandContext) {
  if (c.tier === 'local') return;
  const n = (x: unknown) => Math.max(0, Math.floor(Number(x) || 0));
  const u = { inputTokens: n(c.inputTokens), outputTokens: n(c.outputTokens), cacheReadTokens: n(c.cacheReadTokens), cacheWriteTokens: n(c.cacheWriteTokens) };
  const w = c.workerId ? s.workers.find(x => x.id === c.workerId) : null;
  const costUsd = usageCost(c.tier, u);
  s.modelUsage.push({ id: ctx.newId(), runId: c.runId, workerId: w?.id ?? null, ownerId: w?.hiredBy ?? ctx.actorId, tier: c.tier, model: tierDef(c.tier).model, ...u, costUsd, at: ctx.now });
  const run = c.runId ? s.agentRuns.find(r => r.id === c.runId) : null;
  if (run) run.costUsd = (run.costUsd ?? 0) + costUsd;
}

/** What the team is waiting on the owners for; the team doesn't move on by itself while any of this is open (D55). */
export function waitingOnOwners(s: OrgState) {
  return {
    votes: s.proposals.filter(p => p.status === 'DRAFT' || p.status === 'OPEN').length,
    questions: s.questions.filter(q => q.state === 'open').length,
    tasks: s.humanTasks.filter(t => (t.state === 'open' || t.state === 'claimed' || t.state === 'submitted') && t.special !== 'founder_profile').length,
  };
}

/** Why the team isn't moving on by itself right now, or null when it will (D55). */
export function autoHold(s: OrgState, now: string): string | null {
  if (!s.organization || s.organization.agentPaused) return 'paused';
  if (!foundingComplete(s) || !activeVenture(s)) return 'no_venture';
  if (!activeVenture(s)!.teamReadyAt) return 'staffing';
  if (!s.workers.some(w => w.state === 'active')) return 'no_team';
  if (s.agentRuns.some(r => r.state === 'queued' || r.state === 'running')) return 'busy';
  const w = waitingOnOwners(s);
  if (w.votes || w.questions || w.tasks) return 'waiting';
  const last = [...s.agentRuns].reverse().find(r => r.state !== 'cancelled');
  // Stuck work with a question about it isn't stuck: the question is in Needs you, or was answered (D66).
  if (last && (last.state === 'failed' || last.state === 'blocked' || last.state === 'interrupted') && !isSpendCapStop(last.summary) && !s.questions.some(q => q.runId === last.id)) return 'stuck';
  const today = now.slice(0, 10);
  if (s.agentRuns.filter(r => r.auto && r.createdAt.startsWith(today)).length >= AUTO_RUNS_PER_DAY) return 'daily_limit';
  // D60: hosted workers pause at the spend cap or their automatic-run limit; Local workers keep going.
  if (!s.workers.some(w => w.state === 'active' && autoEligible(s, w, now))) return !s.modelSettings.connected ? 'not_connected' : modelSpend(s, now).autoCapReached ? 'spend_cap' : 'hosted_limit';
  return null;
}

function autoContinue(s: OrgState, ctx: CommandContext) {
  if (autoHold(s, ctx.now)) return;
  // Workers take turns: whoever worked least recently goes next, so every role gets a say.
  const lastRun = (id: string) => s.agentRuns.filter(r => r.workerId === id).reduce((m, r) => (r.createdAt > m ? r.createdAt : m), '');
  // D59: a new venture's first job is a first version the owners can see.
  const v = activeVenture(s);
  // D71: the team lead's kickoff plan comes first, then the MVP.
  if (v && v.teamReadyAt && needsKickoff(s, v, ctx.now)) {
    if (!s.workers.some(w => w.state === 'active' && autoEligible(s, w, ctx.now))) return;
    queueKickoff(s, ctx, v, 'A new venture starts with a kickoff plan', v.id, true);
    return;
  }
  if (v && kickoffPending(s, v)) return;
  if (v && !s.builds.some(b => b.ventureId === v.id) && !s.agentRuns.some(r => r.purpose === 'build' && r.ventureId === v.id && ['queued', 'running', 'failed', 'blocked'].includes(r.state))) {
    // D60: only if someone can take it automatically (Local, or hosted under the cap and the hosted auto-run limit).
    if (!s.workers.some(w => w.state === 'active' && autoEligible(s, w, ctx.now))) return;
    const at = s.agentRuns.length;
    enqueueRun(s, ctx, 'build', 'A new venture starts with its MVP', v.id, null, null, true);
    if (s.agentRuns[at]) s.agentRuns[at].auto = true;
    return;
  }
  // D60: hosted workers take automatic turns only while Claude is connected, under the cap and the hosted auto-run limit.
  const next = s.workers.filter(w => w.state === 'active' && autoEligible(s, w, ctx.now)).sort((a, b) => lastRun(a.id).localeCompare(lastRun(b.id)))[0];
  if (!next) return;
  const before = s.agentRuns.length;
  enqueueRun(s, ctx, 'next_step', 'The team moved on by itself', null, null, next.id);
  const run = s.agentRuns[before];
  if (!run) return;
  run.auto = true;
  run.assignedBecause = `The team takes turns on next steps, and it was ${next.name}\u2019s turn.`;
}

const article = (title: string) => `${/^([AEIOU]|SEO)/i.test(title) ? 'an' : 'a'} ${title}`;

function cleanWorker(i: WorkerInput): WorkerInput {
  const name = text(i?.name, 'Name', { required: true, max: 40 });
  if (!WORKER_JOBS.some(j => j.key === i?.job)) fail('invalid_input', 'Choose a job.');
  if (WORKER_JOBS.find(j => j.key === i.job)?.lead) fail('invalid_input', 'Every team already has a team lead. Choose another job.');
  if (!WORKER_STYLES.some(x => x.key === i?.style)) fail('invalid_input', 'Choose a working style.');
  const direction = text(i?.direction, 'Direction', { max: 300 });
  if (i?.tier != null && !MODEL_TIERS.some(t => t.key === i.tier)) fail('invalid_input', 'Choose a model.');
  return { name, job: i.job, style: i.style, direction, templateKey: i.templateKey ? text(i.templateKey, 'Template', { max: 40 }) : null, tier: i?.tier ?? undefined };
}

function hireWorker(s: OrgState, input: WorkerInput, ctx: CommandContext) {
  // D62: the team forms for a venture. Before one is chosen, the starter worker does the groundwork.
  if (!activeVenture(s)) fail('invalid_state', `Your team forms once you pick a venture. Until then, your team lead, ${starterName(s)}, does the groundwork.`);
  const w = cleanWorker(input);
  // D72: the team belongs to the company: one limit for the whole team, whoever hires.
  const team = s.workers.filter(x => x.state === 'active' && x.job !== 'team_lead');
  if (team.length >= MAX_TEAM_SIZE) fail('invalid_state', `The team has ${MAX_TEAM_SIZE} workers besides the team lead, the most during the beta. Let one go to hire someone else.`);
  if (s.workers.some(x => x.state === 'active' && x.name.toLowerCase() === w.name.toLowerCase())) fail('invalid_input', `Someone named ${w.name} already works here. Pick another name.`);
  // D75: the owners pick the model; the job's recommended one when they don't.
  const tier = w.tier ?? recommendedTier(s, w.job);
  if (tier === 'local' && s.modelSettings.noLocal) fail('invalid_input', 'There is no local model on the hosted app. Pick Light, Standard or Advanced.');
  if (tier !== 'local' && !s.modelSettings.connected) fail('invalid_state', `Connect Claude to hire ${w.name} on ${tierDef(tier).name}, or pick Local. Settings → Models.`);
  const { tier: _chosen, ...rest } = w;
  const hired: HiredWorker = { ...rest, id: ctx.newId(), tier, hiredBy: ctx.actorId, state: 'active', hiredAt: ctx.now, letGoAt: null };
  s.workers.push(hired);
  // Queued work goes to the best-suited worker, now that the team changed.
  for (const r of s.agentRuns) if (r.state === 'queued' && !r.assignedBecause?.includes('directly')) assign(s, r, ctx.actorId);
  audit(s, ctx, 'worker_hired', 'worker', hired.id, `${ownerName(s, ctx.actorId)} hired ${hired.name} as ${jobTitle(hired.job)} on ${tierDef(tier).name}`);
}

function updateWorker(s: OrgState, id: string, input: WorkerInput, ctx: CommandContext) {
  const w = activeWorker(s, id);
  // D65: the team lead keeps its job; only the name, style and direction change.
  const c = w.job === 'team_lead' ? { ...cleanWorker({ ...input, job: 'market_research_analyst', templateKey: w.templateKey }), job: w.job } : cleanWorker({ ...input, templateKey: w.templateKey });
  if (s.workers.some(x => x.id !== id && x.state === 'active' && x.name.toLowerCase() === c.name.toLowerCase())) fail('invalid_input', `Someone named ${c.name} already works here. Pick another name.`);
  // D75: the owners pick the model; without a pick, a new job brings its recommended tier. Moving onto a hosted tier needs the connection.
  const tier = c.tier ?? (c.job === w.job ? w.tier : recommendedTier(s, c.job));
  if (tier === 'local' && tier !== w.tier && s.modelSettings.noLocal) fail('invalid_input', 'There is no local model on the hosted app. Pick Light, Standard or Advanced.');
  if (tier !== 'local' && tier !== w.tier && !s.modelSettings.connected) fail('invalid_state', `Connect Claude to put ${w.name} on ${tierDef(tier).name}, or keep Local. Settings → Models.`);
  if (tier !== w.tier) audit(s, ctx, 'worker_model_changed', 'worker', w.id, `${ownerName(s, ctx.actorId)} moved ${w.name} from ${tierDef(w.tier).name} to ${tierDef(tier).name}`);
  Object.assign(w, { name: c.name, job: c.job, style: c.style, direction: c.direction, tier });
  audit(s, ctx, 'worker_updated', 'worker', w.id, `${ownerName(s, ctx.actorId)} updated ${w.name} (${jobTitle(w.job)})`);
}

function letGoWorker(s: OrgState, id: string, ctx: CommandContext) {
  const w = activeWorker(s, id);
  if (w.job === 'team_lead') fail('invalid_state', `${w.name} is your team lead. Every team keeps one.`);
  if (s.workers.filter(x => x.state === 'active').length <= 1) fail('invalid_state', `${w.name} is your only worker. Hire someone else before letting ${w.name} go.`);
  if (s.agentRuns.some(r => r.state === 'running' && r.workerId === id)) fail('invalid_state', `${w.name} is working right now. Wait for the run to finish or cancel it first.`);
  w.state = 'let_go'; w.letGoAt = ctx.now;
  for (const r of s.agentRuns) if (r.state === 'queued' && r.workerId === id) assign(s, r, ctx.actorId);
  audit(s, ctx, 'worker_let_go', 'worker', w.id, `${ownerName(s, ctx.actorId)} let ${w.name} go`);
}

function requestFoundingAdvice(s: OrgState, ctx: CommandContext) {
  if (s.agentRuns.some(r => (r.state === 'queued' || r.state === 'running') && r.purpose === 'founding_advice')) fail('invalid_state', 'Workers are already preparing recommendations.');
  if (!ownerProfiles(s).length) fail('invalid_state', 'Fill in your founder profile first; recommendations are based on it.');
  enqueueRun(s, ctx, 'founding_advice', 'You asked for founding recommendations', null);
}

function startRun(s: OrgState, id: string, ctx: CommandContext) {
  const r = getRun(s, id);
  if (r.state !== 'queued') fail('invalid_state', 'Only queued runs can start.');
  if (!OPERATIONS_PURPOSES.includes(r.purpose) && !foundingComplete(s)) {
    // Queued before the gate existed: close it out instead of leaving it stuck in the queue.
    r.state = 'blocked'; r.outcome = 'blocked'; r.endedAt = ctx.now; r.blocker = FOUNDING_GATE; r.summary = 'Not started: the founding decisions come first.';
    return;
  }
  if (s.organization!.agentPaused) fail('invalid_state', 'Workers are paused.');
  if (s.agentRuns.some(x => x.state === 'running')) fail('invalid_state', 'Another run is in progress.');
  // Re-pick in case the budget changed while queued.
  const res = s.reservations.find(x => x.id === r.reservationId);
  if (!res || res.state !== 'active' || outstanding(res) <= 0) r.reservationId = pickReservation(s, r.purpose);
  // The assigned worker may have been let go while the run waited.
  if ((r.workerId && s.workers.find(w => w.id === r.workerId)?.state !== 'active') || r.workerId === undefined) assign(s, r, ctx.actorId);
  r.state = 'running';
  r.startedAt = ctx.now;
  audit(s, ctx, 'agent_run_started', 'agent_run', r.id, `${workerLabel(s, r.workerId)} started: ${PURPOSE_TEXT[r.purpose]}`, 'agent');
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
      if (o.input?.action?.kind === 'CREATE_VENTURE') fail('forbidden', 'New ventures are chosen from the idea pool. Use suggest_idea instead of drafting a Create-venture decision.');
      if (o.input?.action?.kind === 'FOUNDING_DECISION') fail('forbidden', 'Founding decisions are made by the founders on the Founding page.');
      const act = o.input?.action;
      // D51: votes are for decisions (money, stage, rules). Work goes in as a human task, judgment calls as a question.
      if (act?.kind === 'AUTHORIZE_BUDGET') fail('forbidden', 'Credits are switched off for now, so there is no budget to ask for. Propose a stage change, or record what you found.');
      if (act?.kind === 'RECORD_DECISION') fail('forbidden', 'Owner votes are only for choices that spend credits or change the venture\u2019s stage. For work a person should do, use request_human_task; for a judgment call, use ask_question.');
      if (act?.kind === 'CHANGE_VENTURE_STAGE') {
        const v = s.ventures.find(x => x.id === act.ventureId);
        if (v) checkTransition(v.stage, act.toStage, !!act.pivotHypothesis, v.stageBeforePause);
      }
      const drafted = s.proposals.filter(p => p.source === 'agent' && p.createdAt >= (r.startedAt ?? '')).length;
      if (drafted >= MAX_DRAFTS_PER_RUN) fail('forbidden', `A run may draft at most ${MAX_DRAFTS_PER_RUN} decisions.`);
      buildDraft(s, o.input, 'agent', ctx, o.selfReviewNotes || null).workerId = r.workerId ?? null;
      break;
    }
    case 'request_human_task':
      publishHumanTask(s, o.task, ctx);
      s.humanTasks[s.humanTasks.length - 1].workerId = r.workerId ?? null;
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
      s.findings[s.findings.length - 1].workerId = r.workerId ?? null;
      break;
    case 'create_artifact':
      addArtifact(s, o.title, o.artifactType, o.content, ctx);
      break;
    case 'founding_recommendation': {
      if (r.purpose !== 'founding_advice') fail('forbidden', 'Founding recommendations are only made during the founding-advice run.');
      const value = cleanFoundingValue(o.value);
      s.founding.advice[value.key] = { value, rationale: text(o.rationale, 'Rationale', { max: 1500 }), runId: r.id, at: ctx.now };
      audit(s, ctx, 'founding_advice', 'founding', value.key, `${workerLabel(s, r.workerId)} recommended: ${FOUNDING_TITLES[value.key]} = ${describeFoundingValue(value)}`, 'agent');
      break;
    }
    case 'proof_suggestion': {
      const v = activeVenture(s) ?? fail('no_active_venture', 'There is no active venture.');
      if (!TESTING_STAGES.includes(v.stage)) fail('invalid_state', 'The proof goal applies while a venture is in Testing.');
      const goal = cleanProofGoal(o.goal);
      v.proofSuggestion = { goal, rationale: text(o.rationale, 'Rationale', { max: 1500 }), runId: r.id, at: ctx.now };
      audit(s, ctx, 'proof_suggested', 'venture', v.id, `${workerLabel(s, r.workerId)} suggested a proof goal for ${v.name}: ${describeProofGoal(goal)}`, 'agent');
      break;
    }
    case 'suggest_idea': {
      if (activeVenture(s)) fail('forbidden', 'A venture is already active. Suggest pivots through a decision instead.');
      const mine = s.ideas.filter(i => i.source === 'agent' && i.createdAt >= (r.startedAt ?? '')).length;
      if (mine >= MAX_DRAFTS_PER_RUN) fail('forbidden', `A run may suggest at most ${MAX_DRAFTS_PER_RUN} ideas.`);
      const idea = addIdea(s, o.idea, 'agent', ctx);
      idea.workerId = r.workerId ?? null;
      idea.check = cleanCheck(o.verdict, o.notes, o.citations, r.id, ctx);
      break;
    }
    case 'check_idea': {
      const idea = s.ideas.find(i => i.id === o.ideaId) ?? fail('not_found', 'No idea with that id is in the pool.');
      if (idea.state !== 'candidate') fail('invalid_state', 'That idea is no longer a candidate.');
      idea.check = cleanCheck(o.verdict, o.notes, o.citations, r.id, ctx);
      audit(s, ctx, 'idea_checked', 'idea', idea.id, `${workerLabel(s, r.workerId)} checked “${idea.name}”: ${idea.check.verdict}`, 'agent');
      break;
    }
    case 'sharpen_idea': {
      if (r.purpose !== 'validate_idea') fail('forbidden', 'Ideas are only sharpened in a sharpen-your-idea run.');
      const idea = s.ideas.find(i => i.id === (o.ideaId || r.triggerRef)) ?? s.ideas.find(i => i.id === r.triggerRef) ?? fail('not_found', 'No idea with that id is in the pool.');
      if (idea.state !== 'candidate') fail('invalid_state', 'That idea is no longer a candidate.');
      if (idea.source !== 'human') fail('forbidden', 'Only the founders\u2019 own ideas are sharpened.');
      const draft = cleanIdea(o.idea, 'agent');
      idea.sharpened = { draft, cut: text(o.cut, 'What was cut', { max: 1500 }), workerId: r.workerId ?? null, runId: r.id, at: ctx.now };
      idea.check = cleanCheck(o.verdict, o.notes, o.citations, r.id, ctx);
      audit(s, ctx, 'idea_sharpened', 'idea', idea.id, `${workerLabel(s, r.workerId)} sharpened “${idea.name}” (${idea.check.verdict})`, 'agent');
      break;
    }
    case 'lead_reply': {
      if (r.purpose !== 'lead_request') fail('forbidden', 'Replies to the owners go through the team lead.');
      const t = text(o.text, 'Reply', { required: true, max: 3000 });
      r.reply = clip([r.reply, t].filter(Boolean).join('\n\n'), 4000);
      break;
    }
    case 'delegate': delegate(s, r, o, ctx); break;
    case 'kickoff_plan': {
      if (r.purpose !== 'kickoff') fail('forbidden', 'The kickoff plan is written in the kickoff run.');
      const v = activeVenture(s) ?? fail('no_active_venture', 'There is no active venture.');
      const f = (x: unknown, name: string, max = 600) => text(String(x ?? ''), name, { required: true, max });
      v.kickoff = {
        customer: f(o.plan.customer, 'Who it is for'), riskiestAssumption: f(o.plan.riskiestAssumption, 'Riskiest assumption'),
        mvp: f(o.plan.mvp, 'What the MVP does', 1000), notInMvp: f(o.plan.notInMvp, 'Not in the MVP', 1000),
        measure: f(o.plan.measure, 'The number to watch'), firstUsers: f(o.plan.firstUsers, 'Where the first users come from'),
        rolesNeeded: cleanRoles(o.plan.rolesNeeded),
        workerId: r.workerId ?? null, runId: r.id, at: ctx.now,
      };
      audit(s, ctx, 'kickoff_planned', 'venture', v.id, `${workerLabel(s, r.workerId)} wrote the kickoff plan for ${v.name}`, 'agent');
      break;
    }
    case 'build_page': {
      if (r.purpose !== 'build') fail('forbidden', 'Pages are only built in a build run.');
      const v = activeVenture(s) ?? fail('no_active_venture', 'There is no active venture.');
      const html = String(o.html ?? '').replace(/^\s*```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
      if (html.length < 200 || !/<(html|body|main|div|form|section)\b/i.test(html)) fail('invalid_input', 'That is not a complete web page. Write the whole page as HTML.');
      if (html.length > 200_000) fail('invalid_input', 'The page is too big (over 200,000 characters). Keep it to one small page.');
      const version = s.builds.filter(b => b.ventureId === v.id).length + 1;
      const id = ctx.newId();
      s.builds.push({ id, ventureId: v.id, version, html, summary: text(o.summary, 'Summary', { max: 1000 }) || 'New version.', instruction: r.instruction ?? null, workerId: r.workerId ?? null, runId: r.id, at: ctx.now });
      const ev = audit(s, ctx, 'product_built', 'venture', v.id, `${workerLabel(s, r.workerId)} built version ${version} of ${v.name}`, 'agent');
      unlock(s, ctx, 'first_build', ev);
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
  audit(s, ctx, 'agent_run_finished', 'agent_run', r.id, `${workerLabel(s, r.workerId)} ${r.state}: ${PURPOSE_TEXT[r.purpose]}${r.creditsUsed ? ` (${r.creditsUsed} credits)` : ''}`, 'agent');
  askAboutStuckRun(s, r, ctx);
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
      r.summary = 'Interrupted (the app stopped while this work was in progress). You can retry it.';
      audit(s, ctx, 'agent_run_interrupted', 'agent_run', r.id, `Worker run interrupted: ${PURPOSE_TEXT[r.purpose]}`, 'system');
      askAboutStuckRun(s, r, ctx);
    }
  }
  // Work left stuck before D66 gets its question too.
  const last = lastStopped(s);
  if (last) askAboutStuckRun(s, last, ctx);
}

/** The most recent run that ended (cancelled ones aside), if it stopped short. */
export function lastStopped(s: OrgState): AgentRun | null {
  const last = [...s.agentRuns].reverse().find(r => r.state !== 'cancelled' && r.state !== 'queued' && r.state !== 'running');
  return last && STOPPED.includes(last.state) ? last : null;
}

// ---------------------------------------------------------------- idea pool & idea ballot (D43)

function cleanIdea(d: IdeaDraft, source: 'human' | 'agent' = 'agent'): IdeaDraft {
  const full = source === 'agent';
  return {
    name: text(d?.name, 'Idea name', { required: true, max: 80 }),
    customer: text(d?.customer, 'Who it is for', { required: full, max: 1000 }),
    problem: text(d?.problem, 'Problem', { required: full, max: 2000 }),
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
  const draft = cleanIdea(d, source);
  if (s.ideas.filter(i => i.state === 'candidate').length >= 20) fail('invalid_state', 'The idea pool is full (20). Withdraw some ideas first.');
  const idea: Idea = { id: ctx.newId(), ...draft, source, authorId: source === 'agent' ? 'agent' : ctx.actorId, state: 'candidate', check: null, ventureId: null, createdAt: ctx.now };
  s.ideas.push(idea);
  audit(s, ctx, 'idea_added', 'idea', idea.id, `Idea added${source === 'agent' ? ' by the workers' : ''}: ${idea.name}`, source === 'agent' ? 'agent' : 'human');
  // D59: owners bring the idea; a worker researches it and sends back a sharpened one-page version.
  if (source === 'human') enqueueRun(s, ctx, 'validate_idea', `Idea added: ${idea.name}`, idea.id);
  return idea;
}

function useSharpened(s: OrgState, id: string, use: boolean, ctx: CommandContext) {
  const idea = s.ideas.find(i => i.id === id) ?? fail('not_found', 'Idea not found.');
  const sh = idea.sharpened ?? fail('invalid_state', 'There is no sharpened version of this idea.');
  if (idea.state !== 'candidate') fail('invalid_state', 'Only ideas in the pool can change.');
  if (use && s.ideaBallots.some(b => b.status === 'OPEN' && b.candidateIds.includes(id))) fail('invalid_state', 'This idea is on an open vote. Cancel the vote first.');
  if (use) Object.assign(idea, cleanIdea(sh.draft, 'agent'));
  idea.sharpened = null;
  audit(s, ctx, use ? 'idea_sharpened_used' : 'idea_sharpened_dismissed', 'idea', idea.id, use ? `${ownerName(s, ctx.actorId)} used the sharpened version of “${idea.name}”` : `${ownerName(s, ctx.actorId)} kept their own version of “${idea.name}”`);
}

/** D59: owners ask the team to build (or change) the product. Changes pile onto a build that hasn't started yet. */
function requestBuild(s: OrgState, instruction: string | null, ctx: CommandContext) {
  const v = activeVenture(s) ?? fail('no_active_venture', 'Choose a venture first.');
  const words = instruction ? text(instruction, 'Changes', { max: 1000 }) : '';
  const waiting = s.agentRuns.find(r => r.state === 'queued' && r.purpose === 'build' && r.ventureId === v.id);
  if (waiting) {
    if (!words) fail('invalid_state', 'A build is already waiting to start.');
    waiting.instruction = clip([waiting.instruction, words].filter(Boolean).join('\n'), 1500);
    audit(s, ctx, 'build_requested', 'venture', v.id, `${ownerName(s, ctx.actorId)} added changes to the next build: ${clip(words, 120)}`);
    return;
  }
  const before = s.agentRuns.length;
  enqueueRun(s, ctx, 'build', words ? `${ownerName(s, ctx.actorId)} asked for changes` : `${ownerName(s, ctx.actorId)} asked for a build`, v.id);
  const run = s.agentRuns[before] ?? fail('invalid_state', 'Could not queue the build.');
  run.instruction = words || null;
}

function withdrawIdea(s: OrgState, id: string, reason: string | null, ctx: CommandContext) {
  const idea = s.ideas.find(i => i.id === id) ?? fail('not_found', 'Idea not found.');
  if (idea.state !== 'candidate') fail('invalid_state', 'Only candidate ideas can be withdrawn.');
  if (s.ideaBallots.some(b => b.status === 'OPEN' && b.candidateIds.includes(id))) fail('invalid_state', 'This idea is on an open ballot. Cancel the vote first.');
  // D48/D58: a reason is optional. When given, the next idea search learns from it.
  const why = text(reason ?? '', 'Reason', { max: 500 });
  idea.state = 'withdrawn'; idea.withdrawnReason = why || null; idea.withdrawnAt = ctx.now;
  audit(s, ctx, 'idea_withdrawn', 'idea', idea.id, `Idea withdrawn: ${idea.name}${why ? ` (${why})` : ''}`);
}

function requestMoreIdeas(s: OrgState, ctx: CommandContext) {
  if (activeVenture(s)) fail('invalid_state', 'A venture is already active. Pivot or stop it to choose a new one.');
  if (s.agentRuns.some(r => (r.state === 'queued' || r.state === 'running') && r.purpose === 'discover')) fail('invalid_state', 'Workers are already looking for ideas.');
  enqueueRun(s, ctx, 'discover', 'You asked for more ideas', null);
}

function newBallot(s: OrgState, ctx: CommandContext, round: 1 | 2, candidateIds: string[], budget: number, runoffOf: string | null): IdeaBallot {
  const charter = currentCharter(s);
  const weights = s.members.map(m => ({ memberId: m.id, units: memberUnits(s, m.id) })).filter(w => w.units > 0);
  const b: IdeaBallot = {
    id: ctx.newId(), number: s.ideaBallots.length + 1, round, runoffOf, candidateIds, budget, status: 'OPEN',
    snapshot: { rulesVersion: charter.version, threshold: structuredClone(charter.rules.ordinaryThreshold), quorum: structuredClone(charter.rules.quorum), weights, eligibleUnits: weights.reduce((a, w) => a + w.units, 0) },
    ballots: [], tally: null, winnerId: null, note: null, openedAt: ctx.now, resolvedAt: null,
  };
  s.ideaBallots.push(b);
  return b;
}

/** The winning idea's starting budget, in credits. */
export const IDEA_BALLOT_BUDGET = 300;

/**
 * D84: "ready up". Each owner says they're ready to vote; the idea vote opens by itself once every owner is ready.
 * Until then the pool stays open for new ideas. With one owner, ready opens the vote at once.
 */
function setIdeaVoteReady(s: OrgState, ready: boolean, ctx: CommandContext) {
  if (activeVenture(s)) fail('venture_already_active', 'A venture is already active.');
  if (s.ideaBallots.some(b => b.status === 'OPEN')) fail('invalid_state', 'An idea vote is already open.');
  const others = s.ideaVoteReady.filter(id => id !== ctx.actorId);
  if (!ready) { s.ideaVoteReady = others; return; }
  if (!s.ideas.some(i => i.state === 'candidate')) fail('invalid_state', 'Add at least one idea to the pool first.');
  s.ideaVoteReady = [...others, ctx.actorId];
  const name = s.members.find(m => m.id === ctx.actorId)?.displayName ?? 'An owner';
  if (s.members.every(m => s.ideaVoteReady.includes(m.id))) {
    s.ideaVoteReady = [];
    openIdeaBallot(s, IDEA_BALLOT_BUDGET, ctx);
  } else {
    audit(s, ctx, 'idea_vote_ready', 'member', ctx.actorId, `${name} is ready to vote on ideas (${s.ideaVoteReady.length} of ${s.members.length} owners ready)`);
  }
}

function openIdeaBallot(s: OrgState, budget: number, ctx: CommandContext) {
  if (activeVenture(s)) fail('venture_already_active', 'A venture is already active.');
  if (s.ideaBallots.some(b => b.status === 'OPEN')) fail('invalid_state', 'An idea vote is already open.');
  const candidates = s.ideas.filter(i => i.state === 'candidate').map(i => i.id);
  if (!candidates.length) fail('invalid_state', 'Add at least one idea to the pool first.');
  int(budget, 'Starting budget', 0, 1_000_000);
  if (budget > creditSummary(s).available) fail('insufficient_credits', `The starting budget is ${budget} credits but only ${creditSummary(s).available} credits are available.`);
  const b = newBallot(s, ctx, 1, candidates, budget, null);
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
  if (b.ballots.length === b.snapshot.weights.length) resolveIdeaBallot(s, b, ctx);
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

function resolveIdeaBallot(s: OrgState, b: IdeaBallot, ctx: CommandContext) {
  const { units, participated } = ideaTally(b);
  b.tally = b.candidateIds.map(id => ({ ideaId: id, units: units.get(id) ?? 0 }));
  b.resolvedAt = ctx.now;
  const eligible = b.snapshot.eligibleUnits;
  const noDecision = (note: string) => {
    b.status = 'NO_DECISION'; b.note = note;
    audit(s, ctx, 'idea_vote_resolved', 'idea_ballot', b.id, `Idea vote #${b.number}: no decision. ${note}`, 'human');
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
    const r = newBallot(s, ctx, 2, leaders, b.budget, b.id);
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
  startVentureWork(s, ctx, `“${idea.name}” chosen by vote`, b.id);
}
