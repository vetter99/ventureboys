import { AchievementKey, ActionKind, FoundingKey, FoundingValue, Mission, ProposalAction, RewardTier, VentureStage } from './types';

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
  REWARD_EXCEPTION: 'Reward exception',
  AMEND_CHARTER: 'Amend charter',
  FOUNDING_DECISION: 'Founding decision',
  RECORD_DECISION: 'Record decision',
};

export const ACTION_HELP: Record<ActionKind, string> = {
  CREATE_VENTURE: 'Start a new venture and reserve its research budget. Only one venture can be active at a time.',
  AUTHORIZE_BUDGET: 'Reserve more credits for the active venture or for operations.',
  CHANGE_VENTURE_STAGE: 'Move the venture to another stage, pivot its hypothesis, pause, stop or complete it.',
  REWARD_EXCEPTION: 'Publish a human task with an exceptional share reward.',
  AMEND_CHARTER: 'Change governance rules, rewards or worker limits. Needs the higher constitutional threshold.',
  FOUNDING_DECISION: 'One of the four founding decisions. Made on the Founding page.',
  RECORD_DECISION: 'Record a decision. Nothing executes automatically.',
};

export const TIER_LABELS: Record<RewardTier, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  exceptional: 'Exceptional',
};

/** Plain-language statement of what an approval does — and what it does not. */
export function describeEffect(a: ProposalAction, ventureName: (id: string) => string): { does: string[]; doesNot: string[] } {
  const cr = (n: number) => `${n.toLocaleString('en-US')} CR`;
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
        does: [`Publishes the human task “${a.task.title}” with a ${(a.rewardTenths / 10).toLocaleString('en-US')} SH reward reserved from the reward reserve.`],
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
    case 'RECORD_DECISION':
      return { does: ['Records the decision in the organization’s history.'], doesNot: ['Nothing executes automatically.', 'No credits or shares move.'] };
  }
}

// ---------------------------------------------------------------- founding track (D40, PG-reviewed D41)

export const MISSION_OPTIONS: { value: Mission; label: string; description: string }[] = [
  { value: 'for_profit', label: 'For-profit', description: 'Make something people want badly enough to pay for. Revenue is the clearest proof you created value.' },
  { value: 'philanthropy', label: 'Philanthropy', description: 'Pursue measurable positive impact. Success is verified outcomes, not revenue.' },
  { value: 'hybrid', label: 'Hybrid', description: 'Earn revenue and create impact. Harder to balance; be explicit about which wins in a conflict.' },
  { value: 'experimental', label: 'Experimental', description: 'Mainly learn and explore. Fine for a first season; revisit once something works.' },
];

export const FOUNDING_TITLES: Record<FoundingKey, string> = {
  mission: 'Mission',
  focus_areas: 'Where we look',
  selection_criteria: 'Idea selection criteria',
  validation_bar: 'Validation bar',
};

export interface FoundingDef { key: FoundingKey; title: string; question: string; why: string; practice: string[] }

/** Fixed, best-practice founding track. Deterministic: workers may recommend, never change the questions. */
export const FOUNDING_DECISIONS: FoundingDef[] = [
  {
    key: 'mission', title: 'Mission', question: 'What does success mean for this organization?',
    why: 'Everything else (which ideas count, how progress is measured) depends on what you are optimizing for.',
    practice: [
      'Make something people want. For most small founding teams that means for-profit: people paying is the least ambiguous proof.',
      'Pick one primary mission. "A bit of everything" makes every later decision harder.',
    ],
  },
  {
    key: 'focus_areas', title: 'Where we look', question: 'Which problems and communities do we know from the inside?',
    why: 'Good startup ideas are noticed, not brainstormed. They come from problems you have lived and people you know.',
    practice: [
      'Name communities and problems you are part of ("our rec leagues", "small sports clubs we play in"), not industries ("sports tech").',
      'Live in the future, then build what\u2019s missing: what do you already wish existed?',
      'Beware "sitcom ideas" that sound plausible but nobody actually wants, and "tar pits" that many people have tried and failed at.',
    ],
  },
  {
    key: 'selection_criteria', title: 'Idea selection criteria', question: 'What must an idea have before we pursue it?',
    why: 'Deciding your filters before you fall in love with an idea is how you avoid fooling yourself.',
    practice: [
      'A few people who want it urgently (a deep, narrow well) beat many people who mildly like it.',
      'Don\u2019t skip an idea just because it is tedious or unglamorous. That\u2019s often why it\u2019s still open ("schlep blindness").',
      'Prefer ideas you can test right away by doing things that don\u2019t scale: serving the first users by hand.',
    ],
  },
  {
    key: 'validation_bar', title: 'Validation bar', question: 'How much real evidence do we need before building anything?',
    why: 'Set the bar before you see results, so a few friendly conversations can\u2019t talk you into building.',
    practice: [
      'Talk to users before you build. Ask about specific past behavior ("the last time this happened, what did you do?"), not opinions about your idea.',
      'Count commitments, not compliments: someone trying a manual version, pre-ordering or paying.',
      'If fewer than half confirm the pain, pivot or stop.',
    ],
  },
];

export const DEFAULT_CRITERIA: string[] = [
  'We want this ourselves, or have watched people we know struggle with it',
  'A small group wants it urgently, even if the group is small at first',
  'We can talk to 5 of those people this week',
  'We can test it within 2 weeks with something small or done by hand',
  'It could grow well beyond the first users',
  'Real people describe the pain unprompted (not a "sitcom idea")',
  'It is not a crowded "tar pit" idea, or we know why we would win',
];

export function describeFoundingValue(v: FoundingValue): string {
  let base: string;
  switch (v.key) {
    case 'mission': base = MISSION_OPTIONS.find(o => o.value === v.mission)?.label ?? v.mission; break;
    case 'focus_areas': base = v.areas.join('; '); break;
    case 'selection_criteria': base = v.criteria.join('; '); break;
    case 'validation_bar': base = `${v.confirmations} of ${v.conversations} real conversations confirm the problem${v.commitments ? `, and ${v.commitments} make a real commitment (try it, pre-order or pay)` : ''}`; break;
  }
  return v.additions?.length ? `${base}. Also: ${v.additions.join('; ')}` : base;
}

// ---------------------------------------------------------------- startup principles (D41)

export interface Principle { title: string; text: string; source: string }

/**
 * Initial guardrails and permanent context for every worker run and self-review.
 * Paraphrased from Paul Graham's essays and closely related YC-style advice.
 */
export const STARTUP_PRINCIPLES: Principle[] = [
  { title: 'Make something people want', text: 'The only thing that matters at first is building something some people want badly. Measure that, not activity.', source: 'Y Combinator motto; Paul Graham' },
  { title: 'Notice ideas, don\u2019t brainstorm them', text: 'The best ideas come from problems the founders have themselves or see up close. Live in the future and build what\u2019s missing.', source: 'Paul Graham, "How to Get Startup Ideas"' },
  { title: 'Avoid sitcom ideas', text: 'Ideas that sound plausible but that no real person has asked for are the most common trap. Look for real pain described unprompted.', source: 'Paul Graham, "How to Get Startup Ideas"' },
  { title: 'Dig a deep, narrow well', text: 'Start with a small group who want it urgently, not a large group who mildly like it. Expand from there.', source: 'Paul Graham, "How to Get Startup Ideas"' },
  { title: 'Don\u2019t fear schleps', text: 'Tedious, unglamorous problems are often open precisely because others avoid them.', source: 'Paul Graham, "Schlep Blindness"' },
  { title: 'Do things that don\u2019t scale', text: 'Recruit the first users by hand and serve them manually. Delight a few before automating anything.', source: 'Paul Graham, "Do Things that Don\u2019t Scale"' },
  { title: 'Talk to users', text: 'Ask about specific past behavior and what they already tried. Count commitments (time, money, reputation), not compliments.', source: 'Y Combinator; Rob Fitzpatrick, "The Mom Test"' },
  { title: 'Launch early, iterate fast', text: 'Ship the smallest useful thing quickly, then improve it based on what users actually do.', source: 'Paul Graham, "The 18 Mistakes That Kill Startups"' },
  { title: 'Have a specific user in mind', text: 'Know exactly who you are building for. "Everyone" is no one.', source: 'Paul Graham, "The 18 Mistakes That Kill Startups"' },
  { title: 'Focus on growth', text: 'Once something works, pick one growth metric and improve it every week.', source: 'Paul Graham, "Startup = Growth"' },
  { title: 'Stay default alive', text: 'Spend little. Know whether current resources get you to the next proof point. Ramen profitability buys freedom.', source: 'Paul Graham, "Default Alive or Default Dead?", "Ramen Profitable"' },
  { title: 'Be good to users', text: 'Never sacrifice users\u2019 interests for short-term gain. Honest, helpful products win long-term.', source: 'Paul Graham, "Be Good"' },
];
