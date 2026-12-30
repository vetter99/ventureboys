import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

/**
 * Hardened, read-only page fetcher (GUARDRAILS.md "Web access rules").
 * GET only · http/https · ports 80/443 · no cookies or auth · 15 s timeout ·
 * ≤ 2 MB · ≤ 3 redirects · private/loopback/link-local addresses blocked,
 * re-checked on every redirect, with the vetted IP pinned for the connection.
 */
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 15_000;
export const MAX_TEXT_CHARS = 4_000;

export class FetchBlocked extends Error {}

function v4ToInt(ip: string) {
  return ip.split('.').reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
}

const V4_BLOCKS: [string, number][] = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
];

export function isBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const n = v4ToInt(ip);
    return V4_BLOCKS.some(([base, bits]) => (n >>> (32 - bits)) === (v4ToInt(base) >>> (32 - bits)));
  }
  if (net.isIPv6(ip)) {
    const x = ip.toLowerCase();
    if (x === '::' || x === '::1') return true;
    const mapped = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isBlockedIp(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x) || x.startsWith('64:ff9b:') || x.startsWith('2001:db8');
  }
  return true;
}

async function vet(url: URL): Promise<{ address: string; family: 4 | 6 }> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new FetchBlocked('Only http and https links can be read.');
  if (url.username || url.password) throw new FetchBlocked('Links with credentials are not allowed.');
  if (url.port && url.port !== '80' && url.port !== '443') throw new FetchBlocked('Only standard web ports (80/443) are allowed.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) throw new FetchBlocked('Local network addresses are blocked.');
  const addrs = net.isIP(host) ? [{ address: host, family: net.isIPv6(host) ? 6 : 4 }] : await lookup(host, { all: true, verbatim: true });
  if (!addrs.length) throw new FetchBlocked('The address did not resolve.');
  // Block if ANY resolved address is private, so DNS tricks can't slip through.
  if (addrs.some(a => isBlockedIp(a.address))) throw new FetchBlocked('Private, loopback and local network addresses are blocked.');
  return { address: addrs[0].address, family: addrs[0].family === 6 ? 6 : 4 };
}

function getOnce(url: URL, pinned: { address: string; family: 4 | 6 }): Promise<{ status: number; location?: string; contentType: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(url, {
      method: 'GET',
      agent: false,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; research-reader/1.0)', accept: 'text/html,text/plain;q=0.9,*/*;q=0.1', 'accept-encoding': 'identity' },
      // Pin the vetted address. Newer Node asks for a list (opts.all) for happy-eyeballs.
      lookup: ((_h: string, opts: { all?: boolean }, cb: (...args: unknown[]) => void) =>
        opts?.all ? cb(null, [{ address: pinned.address, family: pinned.family }]) : cb(null, pinned.address, pinned.family)) as never,
      timeout: TIMEOUT_MS,
    }, res => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        res.resume();
        return resolve({ status, location: res.headers.location, contentType: '', body: Buffer.alloc(0) });
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (c: Buffer) => {
        size += c.length;
        if (size > MAX_BYTES) { req.destroy(new FetchBlocked('The page is larger than 2 MB.')); return; }
        chunks.push(c);
      });
      res.on('end', () => resolve({ status, contentType: String(res.headers['content-type'] ?? ''), body: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new FetchBlocked('The page took longer than 15 seconds.')));
    req.on('error', reject);
    req.end();
  });
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

export function htmlToText(html: string): { title: string; text: string } {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim();
  const text = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|br|header|footer|blockquote)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+|#39);/gi, (m, e: string) => {
      if (e[0] === '#') { const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(code) ? String.fromCodePoint(code) : ' '; }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title: htmlToTextTitle(title), text };
}

function htmlToTextTitle(t: string) {
  return t.replace(/\s+/g, ' ').replace(/&amp;/g, '&').slice(0, 200);
}

export async function readPage(rawUrl: string): Promise<{ url: string; title: string; text: string; truncated: boolean }> {
  let url: URL;
  try { url = new URL(rawUrl); } catch { throw new FetchBlocked('That is not a valid URL.'); }
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const pinned = await vet(url);
    const res = await getOnce(url, pinned);
    if (res.status >= 300 && res.status < 400) {
      if (!res.location) throw new FetchBlocked('Redirect without a location.');
      url = new URL(res.location, url);
      continue;
    }
    if (res.status >= 400) throw new FetchBlocked(`The site returned HTTP ${res.status}.`);
    const ct = res.contentType.toLowerCase();
    if (!/text\/html|text\/plain|application\/xhtml/.test(ct)) throw new FetchBlocked(`Unsupported content type (${ct || 'unknown'}). Only web pages and plain text are read.`);
    const raw = res.body.toString('utf8');
    const { title, text } = ct.includes('text/plain') ? { title: '', text: raw.trim() } : htmlToText(raw);
    return { url: url.toString(), title, text: text.slice(0, MAX_TEXT_CHARS), truncated: text.length > MAX_TEXT_CHARS };
  }
  throw new FetchBlocked('Too many redirects.');
}
