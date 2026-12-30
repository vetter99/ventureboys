import { config } from '../config';

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export class SearchUnavailable extends Error {}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /(\+?\d[\d\s().-]{8,}\d)/;

/** Guard against personal identifiers leaking into queries sent to the search provider. */
export function checkQuery(q: string): string | null {
  if (!q.trim()) return 'The search query is empty.';
  if (q.length > 300) return 'The search query is too long.';
  if (EMAIL.test(q)) return 'Search queries must not contain email addresses.';
  if (PHONE.test(q)) return 'Search queries must not contain phone numbers.';
  return null;
}

const strip = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();

export async function braveSearch(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  if (!config.braveApiKey) throw new SearchUnavailable('Web search is not configured: add BRAVE_API_KEY to the .env file in the project folder, then restart.');
  const url = new URL('https://api.search.brave.com/res/v1/web/search');
  url.searchParams.set('q', query);
  url.searchParams.set('count', '6');
  let res: Response;
  try {
    res = await fetch(url, { headers: { accept: 'application/json', 'x-subscription-token': config.braveApiKey }, signal: signal ?? AbortSignal.timeout(15_000) });
  } catch {
    throw new SearchUnavailable('Brave Search could not be reached. Check the internet connection.');
  }
  if (res.status === 401 || res.status === 403) throw new SearchUnavailable('Brave Search rejected the API key. Check BRAVE_API_KEY in .env.');
  if (res.status === 429) throw new SearchUnavailable('Brave Search quota or rate limit reached. Try again later.');
  if (!res.ok) throw new SearchUnavailable(`Brave Search returned HTTP ${res.status}.`);
  const body = (await res.json()) as { web?: { results?: { title?: string; url?: string; description?: string }[] } };
  return (body.web?.results ?? []).filter(r => r.url).map(r => ({ title: strip(r.title ?? ''), url: r.url!, snippet: strip(r.description ?? '') }));
}
