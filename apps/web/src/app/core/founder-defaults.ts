import { DEFAULT_PROFILE_CRITERIA, FounderProfile, IdeaDraft } from '@cw/domain';

/**
 * Prefilled answers for the founder-profile forms. Edit these to change what
 * new setups start with. Everything stays editable in the form and in Settings.
 */
export const DEFAULT_FOUNDER_NAME = 'Josh';
export const DEFAULT_ORG_NAME = 'The Fyrd';

export const FOUNDER_DEFAULTS: FounderProfile = {
  skills: 'Application software engineering: designing, building and shipping applications.',
  experience: 'Application software engineer.',
  problems: '',
  customerAccess: 'Teammates, opponents and fans from the sports I play, watch and compete in.',
  assets: '',
  interests: 'Playing, watching and competing in sports.',
  inspiration: '',
  constraints: 'A side business: a few hours a week around a full-time job. Online only, no in-person work. Low startup cost.',
  ideaCriteria: [...DEFAULT_PROFILE_CRITERIA],
};

/**
 * The idea every new setup starts with, for prototyping: it lands in the idea pool ready to vote on and build.
 * Set to null to start with an empty pool. Setup has a checkbox to leave it out.
 */
export const DEFAULT_SEED_IDEA: IdeaDraft | null = {
  name: 'Golf IQ: predict your handicap',
  customer: 'Weekend golfers, roughly 5 to 30 handicap, who enjoy quizzes and want to know how their course knowledge stacks up against their friends.',
  problem: 'A handicap only measures scores. Golfers argue about smart shot choices, but there is no quick, fun way to test on-course decision-making and compare it with friends.',
  hypothesis: 'A one-page quiz game. It plays 12 on-course scenarios (lie, distance, wind, hazards, pin position, match situation), each with 3 or 4 choices covering club selection, target, shot type and rules calls. Each answer is scored against what strong players would do, with a one-line explanation. At the end it predicts a "knowledge handicap" (for example, "You think like an 8 handicap"), breaks it down by course management, short game, rules and strategy, and gives a shareable result. Everything runs in the browser from a built-in question set, with no account.',
  founderFit: 'We play, watch and compete in sports and can build and ship it ourselves as application engineers.',
  howToTest: 'Share it in golf communities (r/golf, golf forums, club group chats) and track completions and shares. Ask 10 golfers to play and compare the predicted handicap with their real one. Check search interest for "golf quiz" and "golf IQ test".',
};

/** A profile form's starting values: the saved profile where it says something, the defaults elsewhere. */
export function profileFormFrom(saved: FounderProfile | null | undefined): FounderProfile {
  const out: FounderProfile = { ...FOUNDER_DEFAULTS, ideaCriteria: [...(saved?.ideaCriteria?.length ? saved.ideaCriteria : FOUNDER_DEFAULTS.ideaCriteria)] };
  if (saved) for (const k of TEXT_KEYS) if (saved[k]) out[k] = saved[k];
  return out;
}
const TEXT_KEYS = ['skills', 'experience', 'problems', 'customerAccess', 'assets', 'interests', 'inspiration', 'constraints'] as const;

type ProfileField = { key: Exclude<keyof FounderProfile, 'ideaCriteria'>; label: string; hint: string; full?: boolean };

/** The founder profile form, shared by setup, joining and the getting-started page. Kept short on purpose: three questions. */
export const PROFILE_FIELDS: ProfileField[] = [
  { key: 'skills', label: 'Skills and experience', hint: 'What you can do well, and where you have worked' },
  { key: 'interests', label: 'Interests', hint: 'What you would enjoy working on' },
  { key: 'problems', label: 'Problems you have run into', hint: 'Recurring pains you have seen firsthand. This matters most.', full: true },
];

/** Older questions, no longer asked. Settings still shows one when it has an answer, so nothing saved disappears. */
export const MORE_PROFILE_FIELDS: ProfileField[] = [
  { key: 'experience', label: 'Work experience', hint: 'Jobs, industries, communities' },
  { key: 'customerAccess', label: 'People you can reach', hint: 'Who could you message or call this week?' },
  { key: 'assets', label: 'Tools and resources', hint: 'Software, audience, savings' },
  { key: 'inspiration', label: 'Ideas you wish you had thought of', hint: 'Products you admire and why.', full: true },
  { key: 'constraints', label: 'Constraints', hint: 'Time per week, budget, anything off-limits' },
];

/** A starting "founder fit" line for venture proposals, built from the saved profile. */
export function founderFitFrom(p: FounderProfile | null): string {
  if (!p) return '';
  return [p.skills && `Skills: ${p.skills}`, p.experience && `Experience: ${p.experience}`, p.interests && `Interests: ${p.interests}`]
    .filter(Boolean)
    .join(' ');
}
