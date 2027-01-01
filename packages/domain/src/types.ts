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
  /** Wall-clock hours. null = no deadline. */
  defaultDeadlineHours: number | null;
  rewardTiersTenths: { small: number; medium: number; large: number; exceptional: number };
  rewardReserveCapTenths: number;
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

export type Mission = 'for_profit' | 'philanthropy' | 'hybrid' | 'experimental';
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
  constraints: string;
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
  state: 'candidate' | 'chosen' | 'withdrawn';
  check: IdeaCheck | null;
  ventureId: string | null;
  createdAt: ISODate;
  /** Why the owners withdrew it. Workers read these to look for better ideas (D48). */
  withdrawnReason?: string | null;
  withdrawnAt?: ISODate | null;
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
  deadline: ISODate | null;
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
  | { kind: 'REWARD_EXCEPTION'; task: TaskDraft; rewardTenths: number }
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
  status: ProposalStatus;
  executionStatus: ExecutionStatus;
  executionError: string | null;
  snapshot: VoteSnapshot | null;
  createdAt: ISODate;
  openedAt: ISODate | null;
  deadline: ISODate | null;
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

export interface RewardReserve {
  capUnits: number;
  reservedUnits: number;
  issuedUnits: number;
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
}

export type FindingLabel = 'web_sourced' | 'founder_evidence' | 'hypothesis';

export interface Finding {
  id: string;
  ventureId: string | null;
  label: FindingLabel;
  statement: string;
  sourceUrl: string | null;
  humanTaskId: string | null;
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

/** 'none': tasks owners create for themselves carry no share reward (D46). */
export type RewardTier = 'none' | 'small' | 'medium' | 'large' | 'exceptional';
export type HumanTaskState = 'open' | 'claimed' | 'submitted' | 'verified' | 'rejected' | 'cancelled';

export interface HumanTask {
  id: string;
  ventureId: string | null;
  title: string;
  instructions: string;
  evidenceRequirements: string;
  tier: RewardTier;
  rewardUnits: number;
  state: HumanTaskState;
  assigneeId: string | null;
  evidence: string | null;
  revisionNote: string | null;
  reviewerId: string | null;
  selfVerified: boolean;
  sourceProposalId: string | null;
  /** Built-in task with its own form. 'founder_profile' = the onboarding task created at setup. */
  special?: 'founder_profile' | null;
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

// ---------- agent ----------

export type AgentPurpose = 'founding_advice' | 'check_ideas' | 'discover' | 'validate_idea' | 'execute' | 'redraft' | 'incorporate_evidence' | 'incorporate_answer' | 'next_step';
export type AgentRunState = 'queued' | 'running' | 'completed' | 'blocked' | 'failed' | 'interrupted' | 'cancelled';
export type AgentOutcome =
  | 'completed_scope' | 'needs_decision' | 'needs_input'
  | 'blocked' | 'budget_exhausted' | 'cap_reached'
  | 'failed' | 'cancelled' | 'interrupted';

export interface AgentStep {
  seq: number;
  kind: 'model' | 'search' | 'read_page' | 'review' | 'output' | 'note';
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
}

/** The only ways the agent can affect state. Every one passes the policy gate. */
export type AgentOutput =
  | { type: 'draft_proposal'; input: ProposalInput; selfReviewNotes: string }
  | { type: 'request_human_task'; task: TaskDraft; tier: 'small' | 'medium' | 'large' }
  | { type: 'ask_question'; prompt: string; options: string[] }
  | { type: 'record_finding'; label: 'web_sourced' | 'hypothesis'; statement: string; sourceUrl: string | null }
  | { type: 'create_artifact'; title: string; artifactType: string; content: string }
  | { type: 'founding_recommendation'; value: FoundingValue; rationale: string }
  | { type: 'proof_suggestion'; goal: ProofGoal; rationale: string }
  | { type: 'suggest_idea'; idea: IdeaDraft; verdict: IdeaVerdict; notes: string; citations: string[] }
  | { type: 'check_idea'; ideaId: string; verdict: IdeaVerdict; notes: string; citations: string[] }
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
  | 'first_dollar' | 'break_even' | 'greater_good';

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
  reservations: CreditReservation[];
  creditJournal: CreditEntry[];
  shareJournal: ShareEntry[];
  rewardReserve: RewardReserve;
  ventures: Venture[];
  findings: Finding[];
  artifacts: Artifact[];
  humanTasks: HumanTask[];
  questions: Question[];
  audit: AuditEvent[];
  achievements: AchievementUnlock[];
  agentRuns: AgentRun[];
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
