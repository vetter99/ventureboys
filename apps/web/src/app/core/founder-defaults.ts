import { FounderProfile } from '@cw/domain';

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
  constraints: 'A side business: a few hours a week around a full-time job. Online only, no in-person work. Low startup cost.',
};

/** The founder profile form, shared by setup and the getting-started page. */
export const PROFILE_FIELDS: { key: keyof FounderProfile; label: string; hint: string; full?: boolean }[] = [
  { key: 'skills', label: 'Skills', hint: 'What can you do well?' },
  { key: 'experience', label: 'Work experience', hint: 'Jobs, industries, communities' },
  { key: 'problems', label: 'Problems you have run into', hint: 'Recurring pains you have seen firsthand. This matters most.', full: true },
  { key: 'customerAccess', label: 'People you can reach', hint: 'Who could you message or call this week?' },
  { key: 'assets', label: 'Tools and resources', hint: 'Software, audience, savings' },
  { key: 'interests', label: 'Interests', hint: 'What you would enjoy working on' },
  { key: 'constraints', label: 'Constraints', hint: 'Time per week, budget, anything off-limits' },
];

/** A starting "founder fit" line for venture proposals, built from the saved profile. */
export function founderFitFrom(p: FounderProfile | null): string {
  if (!p) return '';
  return [p.skills && `Skills: ${p.skills}`, p.experience && `Experience: ${p.experience}`, p.interests && `Interests: ${p.interests}`]
    .filter(Boolean)
    .join(' ');
}
