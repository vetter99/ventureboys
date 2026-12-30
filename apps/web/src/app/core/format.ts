import { Pipe, PipeTransform } from '@angular/core';
import { ProposalStatus, formatShares } from '@cw/domain';

@Pipe({ name: 'cr' })
export class CrPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return `${(value ?? 0).toLocaleString('en-US')} CR`;
  }
}

@Pipe({ name: 'sh' })
export class ShPipe implements PipeTransform {
  transform(units: number | null | undefined, suffix = true): string {
    return `${formatShares(units ?? 0)}${suffix ? ' SH' : ''}`;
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
  return diff < 0 ? 'just now' : 'in under a minute';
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

export const SHARED_PIPES = [CrPipe, ShPipe, ProposalNumberPipe, AgoPipe];
