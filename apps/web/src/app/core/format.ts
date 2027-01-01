import { Pipe, PipeTransform } from '@angular/core';
import { ProposalStatus, formatShares } from '@cw/domain';
import { Tip } from './tip';

@Pipe({ name: 'cr' })
export class CrPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    const n = value ?? 0;
    return `${n.toLocaleString('en-US')} ${n === 1 ? 'credit' : 'credits'}`;
  }
}

@Pipe({ name: 'sh' })
export class ShPipe implements PipeTransform {
  transform(units: number | null | undefined, suffix = true): string {
    const text = formatShares(units ?? 0);
    return suffix ? `${text} ${text === '1' ? 'share' : 'shares'}` : text;
  }
}

@Pipe({ name: 'pnum' })
export class ProposalNumberPipe implements PipeTransform {
  transform(n: number): string {
    return `P-${String(n).padStart(3, '0')}`;
  }
}

export function relativeTime(iso: string | null | undefined, nowIso: string): string {
  if (!iso) return '—';
  const diff = new Date(iso).getTime() - new Date(nowIso).getTime();
  const abs = Math.abs(diff);
  const units: [number, string][] = [[86_400_000, 'day'], [3_600_000, 'hour'], [60_000, 'minute']];
  for (const [ms, name] of units) {
    if (abs >= ms) {
      const n = Math.round(abs / ms);
      const word = `${n} ${name}${n === 1 ? '' : 's'}`;
      return diff < 0 ? `${word} ago` : `in ${word}`;
    }
  }
  return diff <= 0 ? 'just now' : 'in under a minute';
}

@Pipe({ name: 'ago' })
export class AgoPipe implements PipeTransform {
  transform(iso: string | null | undefined, nowIso: string): string {
    return relativeTime(iso, nowIso);
  }
}

export function statusTone(status: ProposalStatus): string {
  switch (status) {
    case 'OPEN': return 'info';
    case 'APPROVED': return 'good';
    case 'REJECTED': return 'bad';
    case 'EXPIRED': case 'CANCELLED': case 'DISMISSED': return 'muted';
    default: return 'neutral';
  }
}

/** Only http(s) links are ever rendered as clickable. */
export function safeUrl(value: string): string | null {
  return /^https?:\/\/\S+$/i.test(value.trim()) ? value.trim() : null;
}

/** Plain-language explanations reused by tooltips across pages. */
export const TERMS = {
  credits: 'Credits are the virtual budget your workers spend. Every model call, web search and page read costs a few credits. They have no cash value.',
  reserved: 'Credits set aside by an approved budget that the workers have not used yet.',
  balance: 'All credits issued minus credits the workers have spent.',
  shares: 'Shares set your voting weight. They are virtual: no cash value and not real equity in any business.',
  sharePct: 'Your share of all outstanding shares, which is also your share of every vote.',
  outstanding: 'All shares held by owners right now.',
  rewardReserve: 'A fixed pool of extra shares that can only be paid out as rewards for verified human tasks.',
  quorum: 'The minimum part of all share weight that must vote (approve, reject or abstain) for a result to count.',
  ordinary: 'An everyday decision. Passes with a simple majority of share weight.',
  constitutional: 'A change to the charter or another big decision. Needs a larger majority (two thirds by default).',
  threshold: 'How much of all share weight must approve for the decision to pass.',
  eligible: 'All shares that were allowed to vote when the vote opened.',
  charter: 'The rule book for your organization: voting thresholds, rewards and worker limits.',
  proposalNumber: 'Decision number. Every decision gets the next number in order.',
} as const;

export const SHARED_PIPES = [CrPipe, ShPipe, ProposalNumberPipe, AgoPipe, Tip];
