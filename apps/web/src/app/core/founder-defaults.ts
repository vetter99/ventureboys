import { FounderProfile } from '@cw/domain';

/**
 * Prefilled answers for the founder-profile forms. Edit these to change what
 * new setups start with. Everything stays editable in the form and in Settings.
 */
export const DEFAULT_FOUNDER_NAME = 'Josh';
export const DEFAULT_ORG_NAME = 'VentureBoys';

export const FOUNDER_DEFAULTS: FounderProfile = {
  skills: 'Application software engineering: designing, building and shipping applications.',
  experience: 'Application software engineer.',
  problems: '',
  customerAccess: 'Teammates, opponents and fans from the sports I play, watch and compete in.',
  assets: '',
  interests: 'Playing, watching and competing in sports.',
  constraints: '',
};

/** A starting "founder fit" line for venture proposals, built from the saved profile. */
export function founderFitFrom(p: FounderProfile | null): string {
  if (!p) return '';
  return [p.skills && `Skills: ${p.skills}`, p.experience && `Experience: ${p.experience}`, p.interests && `Interests: ${p.interests}`]
    .filter(Boolean)
    .join(' ');
}
