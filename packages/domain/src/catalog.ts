import { AchievementKey, ActionKind, AgentPurpose, WorkerJob, WorkerStyle, FoundingKey, FoundingValue, Mission, ProofGoal, ProposalAction, VentureStage, ModelTier } from './types';

export interface AchievementDef {
  key: AchievementKey;
  name: string;
  description: string;
  /** Locked achievements need real, founder-reported outcomes (future). */
  locked: boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: 'founder', name: 'Founder', description: 'Activated the charter.', locked: false },
  { key: 'first_vote', name: 'First Vote', description: 'Cast your first explicit vote.', locked: false },
  { key: 'first_venture', name: 'First Venture', description: 'Created a venture through an approved decision.', locked: false },
  { key: 'field_work', name: 'Field Work', description: 'Verified your first real-world human task.', locked: false },
  { key: 'evidence_based', name: 'Evidence-Based', description: 'Changed a venture stage backed by founder evidence.', locked: false },
  { key: 'pivot', name: 'Pivot', description: 'Authorized a pivot or a stop.', locked: false },
  { key: 'team_assembled', name: 'Team Assembled', description: 'Picked a team for your venture and put them to work.', locked: false },
  { key: 'first_build', name: 'First Build', description: 'Your team built the MVP of your product.', locked: false },
  { key: 'launched', name: 'Launched', description: 'A product is live on the internet for anyone to use. Coming when workers can ship.', locked: true },
  { key: 'first_user', name: 'First Real User', description: 'Someone outside the organization uses the product. Coming when workers can ship.', locked: true },
  { key: 'users_100', name: '100 Users', description: '100 real people have used the product. Coming when workers can ship.', locked: true },
  { key: 'users_1000', name: '1,000 Users', description: '1,000 real people have used the product. Coming when workers can ship.', locked: true },
  { key: 'page_one', name: 'Page One', description: 'The product shows up on the first page of Google for a search it targets. Coming when workers can ship.', locked: true },
  { key: 'first_dollar', name: 'First Dollar', description: 'The product earns its first real dollar (ads, affiliate or a sale). Coming when workers can ship.', locked: true },
  { key: 'month_100', name: '$100 Month', description: 'The product earns $100 in one calendar month. Coming when workers can ship.', locked: true },
  { key: 'break_even', name: 'Break Even', description: 'Real revenue covers real costs. Coming when workers can ship.', locked: true },
  { key: 'month_1000', name: '$1,000 Month', description: 'The product earns $1,000 in one calendar month. Coming when workers can ship.', locked: true },
];

export const STAGE_LABELS: Record<VentureStage, string> = {
  TESTING: 'Testing',
  BUILD: 'Build',
  PILOT: 'Pilot',
  PAUSED: 'Paused',
  STOPPED: 'Stopped',
  COMPLETED: 'Completed',
};

export const ACTION_LABELS: Record<ActionKind, string> = {
  CREATE_VENTURE: 'Create venture',
  AUTHORIZE_BUDGET: 'Authorize budget',
  CHANGE_VENTURE_STAGE: 'Change venture stage',
  AMEND_CHARTER: 'Amend charter',
  FOUNDING_DECISION: 'Founding decision',
  SET_PROOF_GOAL: 'Proof goal',
  RECORD_DECISION: 'Record decision',
};

export const ACTION_HELP: Record<ActionKind, string> = {
  CREATE_VENTURE: 'Start a new venture and reserve its research budget. Only one venture can be active at a time.',
  AUTHORIZE_BUDGET: 'Reserve more credits for the active venture or for operations.',
  CHANGE_VENTURE_STAGE: 'Advanced: move the venture to another stage, pivot its hypothesis, pause or complete it. To drop the venture and pick a new idea, use Start over instead.',
  AMEND_CHARTER: 'Change governance rules or worker limits. Needs the higher constitutional threshold.',
  FOUNDING_DECISION: 'One of the three founding decisions. Made on the Getting started page.',
  SET_PROOF_GOAL: 'Change how much customer proof the venture needs before the owners can vote to build it.',
  RECORD_DECISION: 'Record a decision. Nothing executes automatically.',
};


/** Plain-language statement of what an approval does — and what it does not. */
export function describeEffect(a: ProposalAction, ventureName: (id: string) => string): { does: string[]; doesNot: string[] } {
  const cr = (n: number) => `${n.toLocaleString('en-US')} credits`;
  switch (a.kind) {
    case 'CREATE_VENTURE':
      return {
        does: [`Creates the venture “${a.venture.name}” in Testing.`, a.budget > 0 ? `Reserves ${cr(a.budget)} for its research and validation.` : 'Reserves no credits.'],
        doesNot: ['Does not spend credits by itself; agent work draws them down later.', 'Does not change ownership or anyone’s shares.'],
      };
    case 'AUTHORIZE_BUDGET':
      return {
        does: [`Reserves ${cr(a.amount)} for ${a.scope === 'venture' ? 'the active venture' : 'operations'}: ${a.allowedUse}.`, a.expiresInDays ? `Unused credits return to the treasury after ${a.expiresInDays} days.` : 'The reservation has no expiry.'],
        doesNot: ['Does not authorize work outside the stated use.', 'Does not change ownership.'],
      };
    case 'CHANGE_VENTURE_STAGE': {
      const name = ventureName(a.ventureId);
      const does = [`Moves “${name}” to ${STAGE_LABELS[a.toStage]}.`];
      if (a.pivotHypothesis) does.push(`Replaces its hypothesis with: “${a.pivotHypothesis}”.`);
      if (a.toStage === 'STOPPED' || a.toStage === 'COMPLETED') does.push('Archives the venture, releases its unused credits and cancels its open human tasks.');
      return { does, doesNot: ['Does not reserve new credits.', 'Does not change ownership.'] };
    }
    case 'AMEND_CHARTER':
      return {
        does: ['Creates a new charter version with the listed changes, effective immediately.'],
        doesNot: ['Does not change votes already open (they keep their snapshot).', 'Does not apply retroactively.'],
      };
    case 'FOUNDING_DECISION':
      return {
        does: [`Sets the founding decision “${FOUNDING_TITLES[a.value.key]}” to: ${describeFoundingValue(a.value)}.`, 'Workers follow this from their next run on.'],
        doesNot: ['Does not move credits or shares.', 'Can be revisited later with another founding-decision vote.'],
      };
    case 'SET_PROOF_GOAL':
      return {
        does: [`Sets the proof goal for “${ventureName(a.ventureId)}” to: ${describeProofGoal(a.goal)}.`, 'Building can be voted on once the goal is met.'],
        doesNot: ['Does not delete conversations already logged.', 'Does not move credits or shares.'],
      };
    case 'RECORD_DECISION':
      return { does: ['Records the decision in the organization’s history.'], doesNot: ['Nothing executes automatically.', 'No credits or shares move.'] };
  }
}

// ---------------------------------------------------------------- founding track (D40, reviewed D41, side-business focus D44)

export const MISSION_OPTIONS: { value: Mission; label: string; description: string }[] = [
  { value: 'for_profit', label: 'For-profit', description: 'A solid side business: steady profit from customers who pay for something we deliver online. Revenue is the clearest proof you created value.' },
  { value: 'experimental', label: 'Experimental', description: 'Mainly learn and explore. Fine for a first season; revisit once something works.' },
];

export const FOUNDING_TITLES: Record<FoundingKey, string> = {
  mission: 'Mission',
  focus_areas: 'Where we look',
  selection_criteria: 'Idea selection criteria',
};

export interface FoundingDef { key: FoundingKey; title: string; question: string; why: string; practice: string[] }

/** Fixed, best-practice founding track. Deterministic: workers may recommend, never change the questions. */
export const FOUNDING_DECISIONS: FoundingDef[] = [
  {
    key: 'mission', title: 'Mission', question: 'What does success mean for this organization?',
    why: 'Everything else (which ideas count, how progress is measured) depends on what you are optimizing for.',
    practice: [
      'For a side gig that means for-profit: real users and the first dollars from ads or payments are the clearest proof.',
      'Pick one primary mission. "A bit of everything" makes every later decision harder.',
    ],
  },
  {
    key: 'focus_areas', title: 'Where we look', question: 'Which communities and interests do we know well?',
    why: 'Good ideas are noticed, not brainstormed. They come from things you use and people you know.',
    practice: [
      'Name specific communities and interests ("fantasy football players", "rec league basketball teams"), not industries ("sports tech").',
      'Favor places where people already use online tools and search for answers: that is where a small product gets found.',
      'Beware ideas that sound plausible but nobody actually wants, and crowded ideas that many people have tried and failed at.',
    ],
  },
  {
    key: 'selection_criteria', title: 'Idea selection criteria', question: 'What must an idea have before we pursue it?',
    why: 'Deciding your filters before you fall in love with an idea is how you avoid fooling yourself.',
    practice: [
      'Proof that people already search for it beats a clever idea nobody looks for.',
      'Software has to do the work once it is live: no services, sales calls or heavy support.',
      'Don\u2019t skip an idea just because it is boring. A plain, useful calculator can earn for years.',
    ],
  },
];

export const DEFAULT_CRITERIA: string[] = [
  'Software does all the work once it is live, with no service or sales work',
  'People already search for it or ask for it online',
  'It is one page that does one job, buildable in a weekend',
  'It can earn from ads, affiliate links or a small payment',
  'It costs almost nothing to run',
  'The current options are clunky, outdated or buried in ads',
  'We use it ourselves, or know the people who would',
]

const CRITERION_STOPWORDS = new Set(['a','an','the','it','we','our','us','can','would','for','with','within','no','of','to','is','or','and','at','most','on','in','be','by','that','this','something','someone','people','they','you','your','its']);
const CRITERION_SYNONYMS: Record<string, string> = { little: 'low', cheap: 'low', startup: 'start', inexpensive: 'low', customer: 'pay', paid: 'pay' };

function criterionWords(c: string): Set<string> {
  const words = c.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/[\s-]+/).filter(w => w && !CRITERION_STOPWORDS.has(w));
  return new Set(words.map(w => {
    let x = w;
    for (const suf of ['able', 'ing', 'ed', 'es', 's']) if (x.length > suf.length + 2 && x.endsWith(suf)) { x = x.slice(0, -suf.length); break; }
    return CRITERION_SYNONYMS[x] ?? x;
  }));
}

/** Returns the option that says the same thing as `c` in other words, or `c` when none does. */
/** D69: the criteria a new profile starts with. */
export const DEFAULT_PROFILE_CRITERIA: string[] = DEFAULT_CRITERIA.slice(0, 5);

export function matchCriterion(c: string, options: readonly string[] = DEFAULT_CRITERIA): string {
  const a = criterionWords(c);
  if (!a.size) return c;
  let best = c; let bestScore = 0;
  for (const o of options) {
    if (o.trim().toLowerCase() === c.trim().toLowerCase()) return o;
    const b = criterionWords(o);
    if (!b.size) continue;
    let shared = 0; for (const w of a) if (b.has(w)) shared++;
    const score = shared / Math.min(a.size, b.size);
    if (score > bestScore) { bestScore = score; best = o; }
  }
  return bestScore >= 0.6 ? best : c;
}

/** Maps each criterion onto `options` where one already says it, and drops repeats. */
export function dedupeCriteria(criteria: readonly string[], options: readonly string[] = DEFAULT_CRITERIA): string[] {
  const out: string[] = [];
  for (const c of criteria) {
    const m = matchCriterion(c.trim(), [...options, ...out]);
    if (m && !out.includes(m)) out.push(m);
  }
  return out;
}

/** D50: the plain-language goal, e.g. "talk to 10 potential customers; 5 confirm the problem; 2 commit". */
export function describeProofGoal(g: ProofGoal): string {
  return `talk to ${g.conversations} potential customers; ${g.confirmations} confirm the problem${g.commitments ? `; ${g.commitments} make a real commitment (pay a deposit, pre-order or try it)` : ''}`;
}

export function describeFoundingValue(v: FoundingValue): string {
  let base: string;
  switch (v.key) {
    case 'mission': base = MISSION_OPTIONS.find(o => o.value === v.mission)?.label ?? v.mission; break;
    case 'focus_areas': base = v.areas.join('; '); break;
    case 'selection_criteria': base = v.criteria.join('; '); break;
  }
  return v.additions?.length ? `${base}. Also: ${v.additions.join('; ')}` : base;
}

// ---------------------------------------------------------------- side business principles (D41, refocused D44)

export interface Principle { title: string; text: string; source: string }

/**
 * Initial guardrails and permanent context for every worker run and self-review.
 * Aimed at a simple, solid side business run online around day jobs, not a high-growth startup.
 * Paraphrased from Paul Graham, The Mom Test and bootstrapping advice.
 */
export const BUSINESS_PRINCIPLES: Principle[] = [
  { title: 'Software does the work', text: 'Build products that earn on their own once they are live: tools, calculators, templates, content sites, small apps. Avoid services, sales calls, in-person work and anything that needs heavy support.', source: 'VentureBoys principles' },
  { title: 'A small, real win', text: 'Aim for real users and steady small income (ads, affiliate links, a small payment), not a unicorn. A side gig that works beats a big idea that never ships.', source: 'VentureBoys principles' },
  { title: 'Find real demand', text: 'Look for things people already search for or ask about in forums and communities, unprompted. That is the best early sign someone wants it.', source: 'VentureBoys principles' },
  { title: 'Beat what is there', text: 'Know why ours would be better than the current options: those that are clunky, outdated, slow on phones or buried in ads are open doors.', source: 'VentureBoys principles' },
  { title: 'One problem, one page', text: 'Start with the smallest version that solves one problem well. Ship it, learn, then improve.', source: 'VentureBoys principles' },
  { title: 'Nearly free to run', text: 'Prefer static pages and free hosting. No servers, logins or databases unless they are truly needed.', source: 'VentureBoys principles' },
  { title: 'Plan how people find it', text: 'Decide from day one how people will find the product: search, communities or directories. A product nobody finds earns nothing.', source: 'VentureBoys principles' },
  { title: 'Notice ideas from our world', text: 'The best ideas come from things the owners use or see in their own hobbies and communities, where they know what people need.', source: 'Paul Graham, "How to Get Startup Ideas"' },
  { title: 'Judge by numbers', text: 'Visitors, users and revenue decide what works, not opinions. Set a simple target and check it honestly.', source: 'VentureBoys principles' },
  { title: 'Earn honestly', text: 'Ads and payments should not ruin the product. Be useful first; people come back to tools that respect them.', source: 'VentureBoys principles' },
]

/**
 * D71: how the team works in a venture's first weeks. BUSINESS_PRINCIPLES say what to build;
 * these say how to move while the idea is still unproven.
 */
export const EARLY_DAYS: Principle[] = [
  { title: 'Riskiest thing first', text: 'Name the one belief that sinks the idea if it is wrong, and test that before anything else. Everything else waits.', source: 'Lean Startup' },
  { title: 'An MVP, not a product', text: 'The first version is a minimum viable product: the smallest page that lets real people try the core job. Plain is fine; missing extras are fine; broken is not.', source: 'Lean Startup' },
  { title: 'Ship in days', text: 'Put the MVP in front of people within days, not weeks. Polish what people use, not what we imagine they will.', source: 'Y Combinator, "launch early"' },
  { title: 'One number', text: 'Pick one number that shows the idea is working (for example, people a week who finish a calculation) and a target. Report it; do not invent others.', source: 'VentureBoys principles' },
  { title: 'Cut before adding', text: 'Weigh every new feature against what the kickoff plan left out of the MVP. Say no by default until the number moves.', source: 'VentureBoys principles' },
  { title: 'Go where the users are', text: 'The first users come from specific places: named searches, subreddits, forums and directories. Plan them by name.', source: 'VentureBoys principles' },
  { title: 'Learn out loud', text: 'Write down what we learn as findings. When the number is not moving after a fair test, say so and suggest a pivot or a stop instead of more polish.', source: 'VentureBoys principles' },
];

// ---------------------------------------------------------------- hired workers (D53)

/** D58: one-click reasons for withdrawing an idea. Owners can pick several, or write their own. */
export const WITHDRAW_REASONS: readonly string[] = [
  'Too big for a small team',
  'Needs too much human work',
  'Already exists or too crowded',
  'Unlikely to make money',
  'Serves no purpose; wouldn’t interest anyone',
  'Not interesting to us',
];

/** D72: the team belongs to the company. Up to this many workers besides the team lead, whoever hires them. */
export const MAX_TEAM_SIZE = 5;

export interface WorkerJobDef {
  key: WorkerJob;
  title: string;
  /** One line for cards. */
  summary: string;
  /** What this job focuses on; goes into every run this worker does. */
  focus: string;
  /** Work that needs tools the workers do not have yet. */
  comingLater?: string;
  /** D65: the team lead comes with every team; owners can't hire one. */
  lead?: boolean;
}

export const WORKER_JOBS: WorkerJobDef[] = [
  {
    key: 'team_lead', title: 'Team Lead', lead: true,
    summary: 'Every team has one. Takes your questions, decides who does what, and does the groundwork when nobody else can. Runs free on the local model.',
    focus: 'You lead the team: you answer the owners, hand work to the teammate best suited for it, and do the groundwork yourself (research, checking ideas, short plans, simple pages) when nobody else on the team can. Keep work small, concrete and honest.',
  },
  {
    key: 'market_research_analyst', title: 'Market Research Analyst',
    summary: 'Finds small problems people search for, sizes demand and checks the competition.',
    focus: 'You find and check ideas: real search demand, who already solves it, and gaps a small software product could fill. Back claims with sources.',
  },
  {
    key: 'product_manager', title: 'Product Manager',
    summary: 'Turns research into a plan, keeps the scope small and proposes the next step.',
    focus: 'You turn research into a plan: the smallest product that solves one problem well, what to do next, and when to ask the owners for a decision.',
  },
  {
    key: 'seo_specialist', title: 'SEO Specialist',
    summary: 'Finds searches worth ranking for and plans how the product gets found on Google.',
    focus: 'You think about how people find the product on Google: searches with steady monthly volume and weak competition, page titles, descriptions and content that answers the search.',
  },
  {
    key: 'software_engineer', title: 'Software Engineer',
    summary: 'Plans how to build the product simply. Building and publishing come later.',
    focus: 'You think about how to build the product as simply as possible: a fast, static, mobile-friendly page with no servers or logins unless truly needed, and what could go wrong.',
    comingLater: 'Writing code and publishing sites needs tools the workers do not have yet.',
  },
  {
    key: 'growth_marketer', title: 'Growth Marketer',
    summary: 'Finds where the users already are and plans how to reach them for free.',
    focus: 'You find where the target users already gather online (forums, communities, directories) and plan low-cost ways to reach them without spam.',
  },
  {
    key: 'data_analyst', title: 'Data Analyst',
    summary: 'Sets the numbers to watch and judges what is working. Live tracking comes later.',
    focus: 'You think in numbers: which measures show the product is working (visitors, users, revenue), realistic targets, and what the evidence so far does and does not show.',
    comingLater: 'Tracking visitors and revenue needs tools the workers do not have yet.',
  },
];

export const WORKER_STYLES: { key: WorkerStyle; label: string; description: string; prompt: string }[] = [
  { key: 'careful', label: 'Careful', description: 'Double-checks, prefers safe bets and says when evidence is thin.', prompt: 'Be careful: prefer safe, proven bets, double-check claims and say plainly when evidence is thin.' },
  { key: 'bold', label: 'Bold', description: 'Goes after bigger opportunities and proposes ambitious next steps.', prompt: 'Be bold: look for bigger opportunities and propose ambitious next steps, while staying honest about risk.' },
  { key: 'thorough', label: 'Thorough', description: 'Researches deeply and compares several options before deciding.', prompt: 'Be thorough: research deeply and compare several options before recommending one.' },
  { key: 'fast', label: 'Fast', description: 'Keeps things short and moves to the next step quickly.', prompt: 'Be fast: keep outputs short, skip nice-to-haves and move to the next concrete step quickly.' },
];

export interface WorkerTemplate { key: string; name: string; job: WorkerJob; style: WorkerStyle; direction: string }

/** Ready-made workers for the roles small online software businesses hire most. */
export const WORKER_TEMPLATES: WorkerTemplate[] = [
  { key: 'maya', name: 'Maya Chen', job: 'market_research_analyst', style: 'thorough', direction: 'Find small problems people search for every month where the current tools are clunky, outdated or buried in ads.' },
  { key: 'sam', name: 'Sam Ortiz', job: 'product_manager', style: 'careful', direction: 'Keep every product to one page that solves one problem well, and only ask us to vote on things that matter.' },
  { key: 'priya', name: 'Priya Nair', job: 'seo_specialist', style: 'thorough', direction: 'Target searches with steady monthly volume and weak competition that a simple tool can answer better than the current results.' },
  { key: 'jordan', name: 'Jordan Lee', job: 'software_engineer', style: 'careful', direction: 'Keep it simple: static pages that load fast and work well on phones, with nothing to maintain.' },
  { key: 'riley', name: 'Riley Brooks', job: 'growth_marketer', style: 'bold', direction: 'Find the communities where our target users already ask for help, and plan how to show up there without spamming.' },
  { key: 'noah', name: 'Noah Bennett', job: 'data_analyst', style: 'careful', direction: 'Pick the two or three numbers that show whether a product is working, and tell us honestly what the evidence says.' },
];

/** D60: the starter worker every organization begins with. Rename here. */
export const STARTER_WORKER_NAME = 'Alex Rivera';

/** D60: model tiers. Prices are US dollars per million tokens (cache writes at 1.25x input, reads at 0.05x). */
export interface ModelTierDef {
  key: ModelTier;
  name: string;
  provider: 'ollama' | 'anthropic';
  model: string;
  modelLabel: string;
  effort: 'low' | 'medium' | 'high' | null;
  inputPerM: number;
  outputPerM: number;
  cacheReadPerM: number;
  cacheWritePerM: number;
  summary: string;
  /** Rough cost of one run, for owners choosing a team. */
  runCostHint: string;
  /** D77: prompts over this many input tokens cost `longMultiplier` times as much (Claude Haiku 5.5 above 100K). */
  longAbove?: number;
  longMultiplier?: number;
}
export const MODEL_TIERS: ModelTierDef[] = [
  { key: 'local', name: 'Local', provider: 'ollama', model: 'qwen3:14b', modelLabel: 'qwen3:14b on this computer', effort: null, inputPerM: 0, outputPerM: 0, cacheReadPerM: 0, cacheWritePerM: 0, summary: 'Free, private, slower and less reliable.', runCostHint: 'Free' },
  { key: 'light', name: 'Light', provider: 'anthropic', model: 'claude-haiku-5-5', modelLabel: 'Claude Haiku 5.5', effort: 'medium', inputPerM: 0.1, outputPerM: 0.5, cacheReadPerM: 0.01, cacheWritePerM: 0.125, summary: 'Fast and very cheap. Good for quick research, checking ideas and simple answers.', runCostHint: 'About $0.01 a run', longAbove: 100_000, longMultiplier: 5 },
  { key: 'standard', name: 'Standard', provider: 'anthropic', model: 'claude-sonnet-5-5', modelLabel: 'Claude Sonnet 5.5', effort: 'medium', inputPerM: 2, outputPerM: 10, cacheReadPerM: 0.1, cacheWritePerM: 2.5, summary: 'Strong research and writing at a moderate cost.', runCostHint: 'About $0.05 to $0.25 a run' },
  { key: 'advanced', name: 'Advanced', provider: 'anthropic', model: 'claude-opus-5-5', modelLabel: 'Claude Opus 5.5', effort: 'high', inputPerM: 4, outputPerM: 20, cacheReadPerM: 0.2, cacheWritePerM: 5, summary: 'Strong at building pages and careful research.', runCostHint: 'About $0.30 to $0.60 a build' },
];
export const tierDef = (t: ModelTier | null | undefined): ModelTierDef => MODEL_TIERS.find(x => x.key === t) ?? MODEL_TIERS[0];
/** D75: the model each job is recommended to run on. Owners can pick any tier when hiring or editing. */
export const JOB_TIER: Record<WorkerJob, ModelTier> = {
  team_lead: 'local',
  market_research_analyst: 'standard',
  seo_specialist: 'standard',
  growth_marketer: 'standard',
  data_analyst: 'standard',
  product_manager: 'standard',
  software_engineer: 'advanced',
};
export const DEFAULT_DAILY_CAP_USD = 5;
export const MAX_DAILY_CAP_USD = 100;
/** Automatic (not owner-asked) runs on hosted tiers per day. The overall limit is AUTO_RUNS_PER_DAY. */
export const HOSTED_AUTO_RUNS_PER_DAY = 12;
/**
 * D79: automatic work may spend only this share of the daily cap ($3 of $5), so the rest is always there
 * for the owners' own requests.
 */
export const AUTO_SPEND_SHARE = 0.6;
/** Shown when hosted workers pause for the day. */
export const SPEND_CAP_MESSAGE = 'Daily spend cap reached, resumes tomorrow.';
/** Shown when automatic work pauses for the day; owner requests still run (D79). */
export const AUTO_CAP_MESSAGE = 'Daily spend cap reached for automatic work, resumes tomorrow. Your own requests still run.';
/** A run that stopped at a spend cap isn't stuck: it waits for tomorrow. */
export const isSpendCapStop = (summary: string | null | undefined) => !!summary?.startsWith('Daily spend cap reached');

/**
 * D62: the team suggested for a venture, best first (at most 3, the per-owner beta limit).
 * A fixed rule set for now: an engineer always builds, a marketer always finds users,
 * and the product's own words decide the third seat.
 */
export function recommendedTeam(v: { name: string; customer: string; problem: string; hypothesis: string }): { job: WorkerJob; why: string }[] {
  const words = `${v.name} ${v.problem} ${v.hypothesis}`;
  const who = v.customer.split(/[,.;(]/)[0].trim().toLowerCase() || 'your customers';
  const team: { job: WorkerJob; why: string }[] = [
    { job: 'software_engineer', why: 'Builds the one-page product and fixes what you ask for.' },
    { job: 'growth_marketer', why: `Finds where ${who} already hang out and plans how to reach them without spamming.` },
  ];
  if (/scor|predict|stat|data|rank|handicap|number|metric|rate|odds|calculat/i.test(words)) team.push({ job: 'data_analyst', why: 'Checks that the scoring and numbers hold up, and picks the few numbers that show whether it works.' });
  else if (/search|google|seo|calculator|converter|chart|generator|lookup/i.test(words)) team.push({ job: 'seo_specialist', why: 'Targets the searches people already make for this, so it can be found.' });
  else team.push({ job: 'market_research_analyst', why: 'Checks real demand and what competitors miss.' });
  return team;
}

export const jobTitle = (j: WorkerJob | null | undefined) => WORKER_JOBS.find(x => x.key === j)?.title ?? 'Worker';

/** Which jobs suit each kind of run, best first. Any hired worker can take a run if none of these are hired. */
export const JOBS_FOR_PURPOSE: Record<AgentPurpose, WorkerJob[]> = {
  founding_advice: ['product_manager', 'market_research_analyst'],
  discover: ['market_research_analyst', 'seo_specialist', 'product_manager'],
  check_ideas: ['market_research_analyst', 'seo_specialist', 'product_manager'],
  validate_idea: ['market_research_analyst', 'seo_specialist', 'data_analyst'],
  execute: ['product_manager', 'market_research_analyst', 'software_engineer'],
  next_step: ['product_manager', 'market_research_analyst', 'growth_marketer'],
  redraft: ['product_manager', 'market_research_analyst'],
  incorporate_evidence: ['data_analyst', 'product_manager', 'market_research_analyst'],
  incorporate_answer: ['product_manager', 'market_research_analyst'],
  assignment: [],
  lead_request: ['team_lead'],
  kickoff: ['team_lead'],
  build: ['software_engineer', 'product_manager'],
};
