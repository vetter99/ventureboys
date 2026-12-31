import { AchievementKey, ActionKind, FoundingKey, FoundingValue, Mission, ProofGoal, ProposalAction, RewardTier, VentureStage } from './types';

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
  { key: 'first_venture', name: 'First Venture', description: 'Created a venture through an approved proposal.', locked: false },
  { key: 'field_work', name: 'Field Work', description: 'Verified your first real-world human task.', locked: false },
  { key: 'evidence_based', name: 'Evidence-Based', description: 'Changed a venture stage backed by founder evidence.', locked: false },
  { key: 'pivot', name: 'Pivot', description: 'Authorized a pivot or a stop.', locked: false },
  { key: 'first_dollar', name: 'First Dollar', description: 'Real revenue, reported by the founders. Coming later.', locked: true },
  { key: 'break_even', name: 'Break Even', description: 'Real revenue covers real costs. Coming later.', locked: true },
  { key: 'greater_good', name: 'Greater Good', description: 'Verified real-world impact. Coming later.', locked: true },
];

export const STAGE_LABELS: Record<VentureStage, string> = {
  DISCOVERY: 'Discovery',
  VALIDATION: 'Validation',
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
  REWARD_EXCEPTION: 'Rewarded task',
  AMEND_CHARTER: 'Amend charter',
  FOUNDING_DECISION: 'Founding decision',
  SET_PROOF_GOAL: 'Proof goal',
  RECORD_DECISION: 'Record decision',
};

export const ACTION_HELP: Record<ActionKind, string> = {
  CREATE_VENTURE: 'Start a new venture and reserve its research budget. Only one venture can be active at a time.',
  AUTHORIZE_BUDGET: 'Reserve more credits for the active venture or for operations.',
  CHANGE_VENTURE_STAGE: 'Move the venture to another stage, pivot its hypothesis, pause, stop or complete it.',
  REWARD_EXCEPTION: 'Publish a human task that pays a share reward. Tasks you create yourself pay nothing; a reward needs the owners\u2019 approval.',
  AMEND_CHARTER: 'Change governance rules, rewards or worker limits. Needs the higher constitutional threshold.',
  FOUNDING_DECISION: 'One of the three founding decisions. Made on the Getting started page.',
  SET_PROOF_GOAL: 'Change how much customer proof the venture needs before the owners can vote to build it.',
  RECORD_DECISION: 'Record a decision. Nothing executes automatically.',
};

export const TIER_LABELS: Record<RewardTier, string> = {
  none: 'No reward',
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  exceptional: 'Approved by vote',
};

/** Plain-language statement of what an approval does — and what it does not. */
export function describeEffect(a: ProposalAction, ventureName: (id: string) => string): { does: string[]; doesNot: string[] } {
  const cr = (n: number) => `${n.toLocaleString('en-US')} credits`;
  switch (a.kind) {
    case 'CREATE_VENTURE':
      return {
        does: [`Creates the venture “${a.venture.name}” in Discovery.`, a.budget > 0 ? `Reserves ${cr(a.budget)} for its research and validation.` : 'Reserves no credits.'],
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
    case 'REWARD_EXCEPTION':
      return {
        does: [`Publishes the human task “${a.task.title}” with a ${(a.rewardTenths / 10).toLocaleString('en-US')} shares reward reserved from the reward reserve.`],
        doesNot: ['Does not issue shares until the task’s evidence is verified.'],
      };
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
  { value: 'philanthropy', label: 'Philanthropy', description: 'Pursue measurable positive impact. Success is verified outcomes, not revenue.' },
  { value: 'hybrid', label: 'Hybrid', description: 'Earn revenue and create impact. Harder to balance; be explicit about which wins in a conflict.' },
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
      'For a side business that means for-profit: a few customers paying every month is the least ambiguous proof.',
      'Pick one primary mission. "A bit of everything" makes every later decision harder.',
    ],
  },
  {
    key: 'focus_areas', title: 'Where we look', question: 'Which problems and communities do we know from the inside?',
    why: 'Good business ideas are noticed, not brainstormed. They come from problems you have lived and people you know.',
    practice: [
      'Name communities and problems you know ("local businesses with outdated websites", "coaches who struggle to spot talent"), not industries ("sports tech").',
      'Favor problems you can solve from a laptop: websites, software, automation, data. Skip anything that needs you on site.',
      'Beware ideas that sound plausible but nobody actually wants, and crowded ideas that many people have tried and failed at.',
    ],
  },
  {
    key: 'selection_criteria', title: 'Idea selection criteria', question: 'What must an idea have before we pursue it?',
    why: 'Deciding your filters before you fall in love with an idea is how you avoid fooling yourself.',
    practice: [
      'A few customers who will pay now beat many people who mildly like it.',
      'It has to fit your lives: online, a few hours a week, cheap to start.',
      'Don\u2019t skip an idea just because it is boring. Boring businesses are often the solid ones.',
    ],
  },
];

export const DEFAULT_CRITERIA: string[] = [
  'We can deliver it entirely online, with no in-person work',
  'Someone would pay for it within the first month',
  'It runs on a few hours a week around our day jobs',
  'It costs little to start (a few hundred dollars at most)',
  'We want this ourselves, or have watched people we know struggle with it',
  'We can test it within 2 weeks with something small or done by hand',
  'Real people describe the pain unprompted',
  'It is not a crowded idea, or we know why we would win',
];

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
  { title: 'A solid side business, not a unicorn', text: 'Aim for steady profit from a small number of happy paying customers. Fundraising, hyper-growth and a big exit are not the goal.', source: 'Bootstrapping advice; Rob Walling, "Start Small, Stay Small"' },
  { title: 'Delivered with technology', text: 'Favor businesses the owners can run entirely online: software, websites, automation, email and video calls. Avoid anything that needs the owners in person.', source: 'VentureBoys founding focus' },
  { title: 'Fits around a day job', text: 'The business should run on a few hours a week per owner. Prefer work that can be done asynchronously and on your own schedule.', source: 'VentureBoys founding focus' },
  { title: 'Get paid early', text: 'A customer paying, even a small amount, is the clearest proof. Charge from the start instead of growing first and earning later.', source: 'Paul Graham, "Ramen Profitable"' },
  { title: 'Start with a service, productize later', text: 'Doing the work for a few clients (for example redoing their websites) teaches you the problem. Turn repeated work into templates or software once you see the pattern.', source: 'Rob Walling, "The Stair Step Approach to Bootstrapping"' },
  { title: 'Make something people want', text: 'Build something a specific group wants badly enough to pay for. Measure that, not activity.', source: 'Y Combinator motto; Paul Graham' },
  { title: 'Notice ideas, don\u2019t brainstorm them', text: 'The best ideas come from problems the owners have themselves or see up close at work, in hobbies and in their communities.', source: 'Paul Graham, "How to Get Startup Ideas"' },
  { title: 'Avoid ideas nobody asked for', text: 'Ideas that sound plausible but no real person has asked for are the most common trap. Look for real pain described unprompted.', source: 'Paul Graham, "How to Get Startup Ideas"' },
  { title: 'Have a specific customer in mind', text: 'Know exactly who pays ("independent gyms with outdated websites"), not "small businesses" or "everyone".', source: 'Paul Graham, "The 18 Mistakes That Kill Startups"' },
  { title: 'Talk to customers', text: 'Ask about specific past behavior and what they already pay for. Count commitments (time, money), not compliments. Video calls, email and messages all count.', source: 'Rob Fitzpatrick, "The Mom Test"' },
  { title: 'Don\u2019t fear boring work', text: 'Tedious, unglamorous problems are often open because others avoid them, and boring businesses can be very solid.', source: 'Paul Graham, "Schlep Blindness"' },
  { title: 'Spend little', text: 'Keep costs near zero until customers pay. Use cheap, existing tools before building anything custom.', source: 'Paul Graham, "Default Alive or Default Dead?"' },
  { title: 'Be good to customers', text: 'Be honest and do good work. Repeat customers and referrals are how a small business lasts.', source: 'Paul Graham, "Be Good"' },
];
