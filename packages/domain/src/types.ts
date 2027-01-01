// VentureBoys domain types. Framework-free: no Angular, no storage imports.
// CR = integer credits. SH = integer tenths of a share ("units"): 1,000 SH = 10,000 units.

export type ISODate = string;

export interface Fraction {
  num: number;
  den: number;
  /** strict: approve × den > num × eligible. non-strict: ≥. */
  strict: boolean;
}

export interface CharterRules {
  ordinaryThreshold: Fraction;
  constitutionalThreshold: Fraction;
  quorum: { num: number; den: number };
  creditPrices: { modelCall: number; pageRead: number; webSearch: number };
  runCaps: { toolCalls: number; modelCalls: number; minutes: number };
  dailySearchCap: number;
}

export interface CharterVersion {
  id: string;
  version: number;
  rules: CharterRules;
  effectiveAt: ISODate;
  sourceProposalId: string | null;
}

export type StartPath = 'discover' | 'own_idea';

/** D52: for-profit only (non-profit options removed). */
export type Mission = 'for_profit' | 'experimental';
export type FoundingKey = 'mission' | 'focus_areas' | 'selection_criteria';
/** `additions`: the founders' own extra context for this decision (D41). Everything here is shared with all workers. */
export type FoundingValue =
  | { key: 'mission'; mission: Mission; additions?: string[] }
  | { key: 'focus_areas'; areas: string[]; additions?: string[] }
  | { key: 'selection_criteria'; criteria: string[]; additions?: string[] };

/** How much real customer evidence a venture needs before the owners can vote to build it (D50). */
export interface ProofGoal {
  /** Real conversations with potential customers. */
  conversations: number;
  /** Of those, how many confirm they have the problem now. */
  confirmations: number;
  /** Of those, how many do something real: pay a deposit, pre-order, or try a done-by-hand version. */
  commitments: number;
}

/** One logged conversation with a potential customer (D50). */
export interface CustomerConversation {
  id: string;
  ventureId: string;
  who: string;
  notes: string;
  confirmed: boolean;
  committed: boolean;
  taskId: string | null;
  loggedBy: string;
  at: ISODate;
}

/** Founding track (REVIEW.md D40): fixed decisions, voted on before workers start venture work. */
export interface FoundingState {
  decided: Partial<Record<FoundingKey, { value: FoundingValue; proposalId: string; decidedAt: ISODate }>>;
  advice: Partial<Record<FoundingKey, { value: FoundingValue; rationale: string; runId: string; at: ISODate }>>;
}

export interface Organization {
  id: string;
  name: string;
  /** Deprecated: the mission is a founding decision now (see FoundingState). */
  mission: Mission | null;
  startPath: StartPath;
  idea: string | null;
  agentPaused: boolean;
  createdAt: ISODate;
}

export interface Member {
  id: string;
  displayName: string;
  founder: boolean;
}

export interface FounderProfile {
  skills: string;
  experience: string;
  problems: string;
  customerAccess: string;
  assets: string;
  interests: string;
  /** Existing products the founder wishes they had thought of. Inspiration for the kind of idea they like, not ideas to copy. */
  inspiration: string;
  constraints: string;
  /** D69: what an idea must have before the owners pursue it. Workers judge every idea by these. */
  ideaCriteria: string[];
}

export type ProposalSource = 'human' | 'agent_manual' | 'agent';
export type ProposalCategory = 'ordinary' | 'constitutional';
export type ProposalStatus = 'DRAFT' | 'OPEN' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED' | 'DISMISSED';
export type ExecutionStatus = 'NONE' | 'PENDING' | 'EXECUTING' | 'COMPLETED' | 'FAILED';

/** D51: 'TESTING' replaced Discovery and Validation, which meant the same thing once ventures had a proof goal. */
export type VentureStage = 'TESTING' | 'BUILD' | 'PILOT' | 'PAUSED' | 'STOPPED' | 'COMPLETED';

export interface VentureDraft {
  name: string;
  customer: string;
  problem: string;
  hypothesis: string;
  founderFit: string;
  validationPlan: string;
  successCriteria: string;
  stopCriteria: string;
}

/** A candidate venture in the idea pool (D43). */
export interface IdeaDraft {
  name: string;
  customer: string;
  problem: string;
  hypothesis: string;
  founderFit: string;
  howToTest: string;
}

export type IdeaVerdict = 'strong' | 'mixed' | 'weak';

export interface IdeaCheck {
  verdict: IdeaVerdict;
  notes: string;
  citations: string[];
  runId: string;
  at: ISODate;
}

export interface Idea extends IdeaDraft {
  id: string;
  source: 'human' | 'agent';
  authorId: string;
  /** The hired worker who suggested it (D53). */
  workerId?: string | null;
  state: 'candidate' | 'chosen' | 'withdrawn';
  check: IdeaCheck | null;
  ventureId: string | null;
  createdAt: ISODate;
  /** Why the owners withdrew it. Workers read these to look for better ideas (D48). */
  withdrawnReason?: string | null;
  withdrawnAt?: ISODate | null;
  /** A worker's sharpened, one-page version of an owner's idea (D59). The owners choose whether to use it. */
  sharpened?: SharpenedIdea | null;
}

export interface SharpenedIdea {
  draft: IdeaDraft;
  /** What was left out to keep it to one page that does one job. */
  cut: string;
  workerId: string | null;
  runId: string;
  at: ISODate;
}

/** One version of the venture's product: a single self-contained web page built by a worker (D59). */
export interface ProductBuild {
  id: string;
  ventureId: string;
  version: number;
  html: string;
  summary: string;
  /** What the owners asked to change, if this build was a revision. */
  instruction: string | null;
  workerId: string | null;
  runId: string;
  at: ISODate;
}

/** Approval vote over the idea pool; round 2 is a pick-one runoff between tied ideas (D43). */
export interface IdeaBallot {
  id: string;
  number: number;
  round: 1 | 2;
  runoffOf: string | null;
  candidateIds: string[];
  budget: number;
  status: 'OPEN' | 'DECIDED' | 'NO_DECISION' | 'RUNOFF' | 'CANCELLED';
  snapshot: VoteSnapshot;
  ballots: { memberId: string; ideaIds: string[]; castAt: ISODate }[];
  tally: { ideaId: string; units: number }[] | null;
  winnerId: string | null;
  note: string | null;
  openedAt: ISODate;
  resolvedAt: ISODate | null;
}

export interface TaskDraft {
  title: string;
  instructions: string;
  evidenceRequirements: string;
}

export type CharterChanges = Partial<CharterRules>;

export type ProposalAction =
  | { kind: 'CREATE_VENTURE'; venture: VentureDraft; budget: number }
  | { kind: 'AUTHORIZE_BUDGET'; scope: 'venture' | 'operations'; amount: number; allowedUse: string; expiresInDays: number | null }
  | { kind: 'CHANGE_VENTURE_STAGE'; ventureId: string; toStage: VentureStage; pivotHypothesis: string | null }
  | { kind: 'AMEND_CHARTER'; changes: CharterChanges }
  | { kind: 'FOUNDING_DECISION'; value: FoundingValue }
  | { kind: 'SET_PROOF_GOAL'; ventureId: string; goal: ProofGoal }
  | { kind: 'RECORD_DECISION' };

export type ActionKind = ProposalAction['kind'];

export interface VoteSnapshot {
  rulesVersion: number;
  threshold: Fraction;
  quorum: { num: number; den: number };
  weights: { memberId: string; units: number }[];
  eligibleUnits: number;
}

export interface Proposal {
  id: string;
  number: number;
  source: ProposalSource;
  authorId: string;
  sponsorId: string | null;
  category: ProposalCategory;
  title: string;
  summary: string;
  rationale: string;
  action: ProposalAction;
  requestedCredits: number;
  citations: string[];
  risks: string;
  successCriteria: string;
  stopCriteria: string;
  /** Agent's internal self-review notes (agent drafts only). */
  selfReviewNotes?: string | null;
  /** The hired worker who drafted it (D53). */
  workerId?: string | null;
  status: ProposalStatus;
  executionStatus: ExecutionStatus;
  executionError: string | null;
  snapshot: VoteSnapshot | null;
  createdAt: ISODate;
  openedAt: ISODate | null;
  resolvedAt: ISODate | null;
  resolutionNote: string | null;
}

export type VoteChoice = 'approve' | 'reject' | 'abstain';

export interface Vote {
  proposalId: string;
  memberId: string;
  choice: VoteChoice;
  feedback: string | null;
  castAt: ISODate;
  revisedAt: ISODate | null;
}

/**
 * D72: a place for the owners to talk. Anyone can start one; the team lead starts one when an
 * owner's request conflicts with the plan or another owner. With options it is also a poll,
 * decided by shares: an option wins once its owners hold more than half, or once everyone
 * has answered and it leads.
 */
export interface Discussion {
  id: string;
  ventureId: string | null;
  title: string;
  body: string;
  /** The owner who started it; null when the team lead raised it. */
  startedBy: string | null;
  /** Set when the team lead raised it, so the lead picks the work back up once it is decided. */
  runId: string | null;
  workerId: string | null;
  options: string[];
  answers: { memberId: string; option: string; at: ISODate }[];
  posts: DiscussionPost[];
  state: 'open' | 'decided' | 'closed';
  outcome: string | null;
  createdAt: ISODate;
  closedAt: ISODate | null;
}

export interface DiscussionPost {
  id: string;
  /** An owner, or null for the team lead. */
  memberId: string | null;
  workerId: string | null;
  body: string;
  at: ISODate;
}

export interface ProposalComment {
  id: string;
  proposalId: string;
  memberId: string;
  body: string;
  createdAt: ISODate;
}

export type ReservationState = 'active' | 'released' | 'expired';

export interface CreditReservation {
  id: string;
  scope: 'operations' | 'venture';
  ventureId: string | null;
  proposalId: string | null;
  allowedUse: string;
  amount: number;
  consumed: number;
  released: number;
  state: ReservationState;
  createdAt: ISODate;
  expiresAt: ISODate | null;
}

export type CreditEntryType = 'issue' | 'reserve' | 'consume' | 'release';

export interface CreditEntry {
  id: string;
  type: CreditEntryType;
  amount: number;
  reservationId: string | null;
  reason: string;
  actorType: 'human' | 'system' | 'agent';
  key: string;
  at: ISODate;
}

export interface ShareEntry {
  id: string;
  memberId: string;
  unitsDelta: number;
  sourceType: 'founding' | 'human_task';
  sourceId: string | null;
  reason: string;
  reviewerId: string | null;
  key: string;
  at: ISODate;
}


export interface Venture {
  id: string;
  name: string;
  customer: string;
  problem: string;
  hypothesis: string;
  founderFit: string;
  validationPlan: string;
  successCriteria: string;
  stopCriteria: string;
  /** D50: the evidence needed before building. */
  proofGoal: ProofGoal;
  /** The workers' suggested goal for this idea, if any. */
  proofSuggestion?: { goal: ProofGoal; rationale: string; runId: string; at: ISODate } | null;
  stage: VentureStage;
  stageBeforePause: VentureStage | null;
  pivots: { at: ISODate; previousHypothesis: string; proposalId: string }[];
  createdByProposalId: string | null;
  createdByBallotId?: string | null;
  createdAt: ISODate;
  archivedAt: ISODate | null;
  /** D62: when the owners picked the team and started work. Nothing runs on a venture before this. */
  teamReadyAt?: ISODate | null;
  /** D71: the team lead's short kickoff plan, written before the MVP is built. */
  kickoff?: KickoffPlan | null;
}

/** D71: what the team lead writes first on a new venture. Short on purpose: a page, not a business plan. */
export interface KickoffPlan {
  /** Who exactly the MVP is for. */
  customer: string;
  /** The one belief that, if wrong, sinks the idea. The MVP tests it first. */
  riskiestAssumption: string;
  /** What the MVP does: the smallest version that tests the assumption. */
  mvp: string;
  /** What the MVP deliberately leaves out. */
  notInMvp: string;
  /** The one number that shows it is working, and the target. */
  measure: string;
  /** Where the first users come from: specific searches, communities, directories. */
  firstUsers: string;
  /** D72: the roles this venture needs, which the team picker suggests. */
  rolesNeeded?: { job: WorkerJob; why: string }[];
  workerId: string | null;
  runId: string;
  at: ISODate;
}

export type FindingLabel = 'web_sourced' | 'founder_evidence' | 'hypothesis';

export interface Finding {
  id: string;
  ventureId: string | null;
  label: FindingLabel;
  statement: string;
  sourceUrl: string | null;
  humanTaskId: string | null;
  /** The hired worker who recorded it (D53). */
  workerId?: string | null;
  createdAt: ISODate;
}

export interface Artifact {
  id: string;
  ventureId: string | null;
  title: string;
  type: string;
  content: string;
  createdAt: ISODate;
}

export type HumanTaskState = 'open' | 'claimed' | 'submitted' | 'verified' | 'rejected' | 'cancelled';

export interface HumanTask {
  id: string;
  ventureId: string | null;
  title: string;
  instructions: string;
  evidenceRequirements: string;
  state: HumanTaskState;
  assigneeId: string | null;
  evidence: string | null;
  revisionNote: string | null;
  reviewerId: string | null;
  selfVerified: boolean;
  sourceProposalId: string | null;
  /** Built-in task with its own form. 'founder_profile' = the onboarding task created at setup. */
  special?: 'founder_profile' | null;
  /** The hired worker who requested it (D53). */
  workerId?: string | null;
  createdAt: ISODate;
  verifiedAt: ISODate | null;
}

export type QuestionState = 'open' | 'answered' | 'dismissed';

export interface Question {
  id: string;
  ventureId: string | null;
  prompt: string;
  options: string[];
  answer: string | null;
  /** Set when the agent asked it. */
  runId?: string | null;
  state: QuestionState;
  createdAt: ISODate;
  answeredAt: ISODate | null;
}

export interface ProposalInput {
  title: string;
  summary: string;
  rationale: string;
  action: ProposalAction;
  citations: string[];
  risks: string;
  successCriteria: string;
  stopCriteria: string;
}

// ---------- hired workers (D53) ----------

export type WorkerJob = 'team_lead' | 'market_research_analyst' | 'product_manager' | 'seo_specialist' | 'software_engineer' | 'growth_marketer' | 'data_analyst';
export type WorkerStyle = 'careful' | 'bold' | 'thorough' | 'fast';

export interface WorkerInput {
  name: string;
  job: WorkerJob;
  style: WorkerStyle;
  /** The owner's standing direction, e.g. "look for calculator niches with real search traffic". */
  direction: string;
  /** Set when hired from a ready-made worker. */
  templateKey?: string | null;
  /** D75: the model the owners chose. Left out, the job's recommended tier (JOB_TIER). */
  tier?: ModelTier;
}

/** D60: which model a worker runs on. Local is free; Standard and Advanced are hosted (Claude) and cost money. */
export type ModelTier = 'local' | 'standard' | 'advanced';

export interface HiredWorker extends WorkerInput {
  id: string;
  /** The model this worker runs on (D60). */
  tier: ModelTier;
  hiredBy: string;
  state: 'active' | 'let_go';
  hiredAt: ISODate;
  letGoAt: ISODate | null;
}

/** One hosted model call's usage and cost (D60). Company costs are the sum of these. */
export interface ModelUsage {
  id: string;
  /** Null for a connection test. */
  runId: string | null;
  workerId: string | null;
  /** The owner the spend counts against: whoever hired the worker (or ran the test). */
  ownerId: string;
  tier: ModelTier;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
  at: ISODate;
}

export interface ModelSettings {
  /** Hosted spend allowed per day (UTC), in US dollars. */
  dailyCapUsd: number;
  /** Use the local model when the hosted one is unavailable or capped. Off by default: never switch silently. */
  fallbackToLocal: boolean;
  /** Set by the server after a successful connection test. No secret is ever stored in state. */
  connected: boolean;
  connectionLabel: string | null;
}

// ---------- agent ----------

export type AgentPurpose = 'founding_advice' | 'check_ideas' | 'discover' | 'validate_idea' | 'execute' | 'redraft' | 'incorporate_evidence' | 'incorporate_answer' | 'next_step' | 'assignment' | 'build' | 'lead_request' | 'kickoff';
export type AgentRunState = 'queued' | 'running' | 'completed' | 'blocked' | 'failed' | 'interrupted' | 'cancelled';
export type AgentOutcome =
  | 'completed_scope' | 'needs_decision' | 'needs_input'
  | 'blocked' | 'budget_exhausted' | 'cap_reached'
  | 'failed' | 'cancelled' | 'interrupted';

export interface AgentStep {
  seq: number;
  /** 'plan' = the worker's own words about what it is doing next and why. */
  kind: 'model' | 'plan' | 'search' | 'read_page' | 'review' | 'output' | 'note';
  input: string;
  result: string;
  cost: number;
  status: 'ok' | 'refused' | 'error';
  at: ISODate;
}

export interface AgentRun {
  id: string;
  purpose: AgentPurpose;
  trigger: string;
  triggerRef: string | null;
  ventureId: string | null;
  reservationId: string | null;
  state: AgentRunState;
  outcome: AgentOutcome | null;
  summary: string | null;
  blocker: string | null;
  creditsUsed: number;
  steps: AgentStep[];
  createdAt: ISODate;
  startedAt: ISODate | null;
  endedAt: ISODate | null;
  retryOf: string | null;
  /** The hired worker doing this run (D53); null = general staff, when nobody is hired. */
  workerId?: string | null;
  /** Why this worker got the run, in plain words (D54). */
  assignedBecause?: string | null;
  /** An owner's own words for an assignment (D55). */
  instruction?: string | null;
  /** Queued by the team on its own, not by an owner (D55). */
  auto?: boolean;
  /** Hosted model spend for this run, in US dollars (D60). */
  costUsd?: number;
  /** D65: the team lead's answer to an owner's request. */
  reply?: string | null;
  /** D65: the team lead's request run that handed this work out. */
  delegatedFrom?: string | null;
  /** D72: the owner who asked the team lead, so every owner can see who asked for what. */
  requestedBy?: string | null;
  /** D72: the discussion the team lead was asked to weigh in on. */
  discussionId?: string | null;
}

/** The only ways the agent can affect state. Every one passes the policy gate. */
export type AgentOutput =
  | { type: 'draft_proposal'; input: ProposalInput; selfReviewNotes: string }
  | { type: 'request_human_task'; task: TaskDraft }
  | { type: 'ask_question'; prompt: string; options: string[] }
  | { type: 'record_finding'; label: 'web_sourced' | 'hypothesis'; statement: string; sourceUrl: string | null }
  | { type: 'create_artifact'; title: string; artifactType: string; content: string }
  | { type: 'founding_recommendation'; value: FoundingValue; rationale: string }
  | { type: 'proof_suggestion'; goal: ProofGoal; rationale: string }
  | { type: 'suggest_idea'; idea: IdeaDraft; verdict: IdeaVerdict; notes: string; citations: string[] }
  | { type: 'check_idea'; ideaId: string; verdict: IdeaVerdict; notes: string; citations: string[] }
  | { type: 'sharpen_idea'; ideaId: string; idea: IdeaDraft; cut: string; verdict: IdeaVerdict; notes: string; citations: string[] }
  | { type: 'build_page'; html: string; summary: string }
  | { type: 'lead_reply'; text: string }
  | { type: 'kickoff_plan'; plan: Pick<KickoffPlan, 'customer' | 'riskiestAssumption' | 'mvp' | 'notInMvp' | 'measure' | 'firstUsers' | 'rolesNeeded'> }
  | { type: 'raise_with_owners'; title: string; question: string; options: string[] }
  | { type: 'delegate'; worker: string; instruction: string; reason: string; build?: boolean }
  | { type: 'report_blocker'; message: string };

export interface AuditEvent {
  id: string;
  actorType: 'human' | 'system' | 'agent';
  actorId: string | null;
  eventType: string;
  subjectType: string;
  subjectId: string | null;
  summary: string;
  at: ISODate;
}

export type AchievementKey =
  | 'founder' | 'first_vote' | 'first_venture' | 'field_work' | 'evidence_based' | 'pivot'
  // D52: tangible milestones, tracked once workers can ship products
  | 'team_assembled' | 'first_build' | 'launched' | 'first_user' | 'users_100' | 'users_1000' | 'page_one'
  | 'first_dollar' | 'month_100' | 'break_even' | 'month_1000';

export interface AchievementUnlock {
  key: AchievementKey;
  memberId: string;
  auditEventId: string | null;
  unlockedAt: ISODate;
}

export interface OrgState {
  schemaVersion: 1;
  organization: Organization | null;
  members: Member[];
  profile: FounderProfile | null;
  charters: CharterVersion[];
  proposals: Proposal[];
  votes: Vote[];
  comments: ProposalComment[];
  discussions: Discussion[];
  reservations: CreditReservation[];
  creditJournal: CreditEntry[];
  shareJournal: ShareEntry[];
  ventures: Venture[];
  findings: Finding[];
  artifacts: Artifact[];
  humanTasks: HumanTask[];
  questions: Question[];
  audit: AuditEvent[];
  achievements: AchievementUnlock[];
  agentRuns: AgentRun[];
  workers: HiredWorker[];
  /** Product versions built by workers (D59). */
  builds: ProductBuild[];
  /** Hosted model usage and cost (D60). */
  modelUsage: ModelUsage[];
  modelSettings: ModelSettings;
  founding: FoundingState;
  ideas: Idea[];
  ideaBallots: IdeaBallot[];
  conversations: CustomerConversation[];
  nextProposalNumber: number;
}

export interface CommandContext {
  now: ISODate;
  newId: () => string;
  /** The acting human member. In solo, the founder. */
  actorId: string;
}
