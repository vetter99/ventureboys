// Commonwealth domain types. Framework-free: no Angular, no storage imports.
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

export interface Organization {
  id: string;
  name: string;
  mission: 'for_profit';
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

export type ProposalSource = 'human' | 'agent_manual';
export type ProposalCategory = 'ordinary' | 'constitutional';
export type ProposalStatus = 'DRAFT' | 'OPEN' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED' | 'DISMISSED';
export type ExecutionStatus = 'NONE' | 'PENDING' | 'EXECUTING' | 'COMPLETED' | 'FAILED';

export type VentureStage = 'DISCOVERY' | 'VALIDATION' | 'BUILD' | 'PILOT' | 'PAUSED' | 'STOPPED' | 'COMPLETED';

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
  stage: VentureStage;
  stageBeforePause: VentureStage | null;
  pivots: { at: ISODate; previousHypothesis: string; proposalId: string }[];
  createdByProposalId: string;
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

export type RewardTier = 'small' | 'medium' | 'large' | 'exceptional';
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
  state: QuestionState;
  createdAt: ISODate;
  answeredAt: ISODate | null;
}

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
  nextProposalNumber: number;
}

export interface CommandContext {
  now: ISODate;
  newId: () => string;
  /** The acting human member. In solo, the founder. */
  actorId: string;
}
