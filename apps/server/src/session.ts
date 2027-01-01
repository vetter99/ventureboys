import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { config } from './config';
import { Store } from './store';

/**
 * D80: who is using the app, MVP-style.
 * - Access: opening the invite link (/join/<secret>) gives the browser an access cookie. On the hosted app,
 *   nothing else works without it. Locally there is no check: the server only listens on this computer.
 * - Who: the owner picks their name (or joins as new) and gets a member cookie. There are no passwords:
 *   anyone with the link can sign in as any owner. That's accepted for now.
 */
const ACCESS = 'vb_access';
const MEMBER = 'vb_member';
const YEAR = 60 * 60 * 24 * 365;

export function cookies(req: http.IncomingMessage): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function cookie(name: string, value: string, maxAge: number): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${config.hosted ? '; Secure' : ''}`;
}

export const newToken = () => randomBytes(24).toString('base64url');

export class Sessions {
  constructor(private store: Store) {}

  /** The invite secret; made on first use (or taken from JOIN_SECRET). */
  inviteSecret(): string {
    let s = this.store.db.getInviteSecret();
    if (!s) {
      s = config.joinSecret || newToken();
      this.store.db.setInviteSecret(s);
    }
    return s;
  }

  regenerateInvite(): string {
    const s = newToken();
    this.store.db.setInviteSecret(s);
    return s;
  }

  hasAccess(req: http.IncomingMessage): boolean {
    return !config.hosted || this.store.db.hasAccess(cookies(req)[ACCESS] ?? '');
  }

  /** Opening the invite link. Returns the cookie to set, or null when the link is wrong or old. */
  join(secret: string): string | null {
    if (!secret || secret !== this.inviteSecret()) return null;
    const token = newToken();
    this.store.db.grantAccess(token);
    return cookie(ACCESS, token, YEAR);
  }

  /** The signed-in owner. Locally, with nobody picked, the founder (so the single-owner app works as before). */
  memberId(req: http.IncomingMessage): string | null {
    const id = cookies(req)[MEMBER];
    if (this.store.isMember(id)) return id;
    return config.hosted ? null : this.store.founderId();
  }

  /** Whether the browser picked who it is (as opposed to the local founder default). */
  picked(req: http.IncomingMessage): boolean {
    return this.store.isMember(cookies(req)[MEMBER]);
  }

  signIn(memberId: string): string {
    return cookie(MEMBER, memberId, YEAR);
  }

  signOut(): string {
    return cookie(MEMBER, '', 0);
  }
}
