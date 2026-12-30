export type ErrorCode =
  | 'not_set_up'
  | 'already_set_up'
  | 'not_found'
  | 'invalid_input'
  | 'invalid_state'
  | 'insufficient_credits'
  | 'reserve_exhausted'
  | 'venture_already_active'
  | 'no_active_venture'
  | 'not_eligible'
  | 'forbidden';

/** A rule violation. Carries a stable code plus a plain-language message for the UI. */
export class DomainError extends Error {
  constructor(public readonly code: ErrorCode, message: string) {
    super(message);
    this.name = 'DomainError';
  }
}

export function fail(code: ErrorCode, message: string): never {
  throw new DomainError(code, message);
}
