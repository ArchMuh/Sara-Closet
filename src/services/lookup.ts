/**
 * Optional product lookup client. Off by default.
 *
 * The app never holds provider API keys. Without a server, barcodes are looked up for free in UPCitemdb's
 * public, keyless trial database; with the user's own lookup server (see /backend) style-code search and
 * paid databases are added, and that server keeps any keys. Only the identifiers the user confirmed are sent — barcode, brand, style code,
 * colour and size. Photos are never sent.
 *
 * The server returns raw candidates; classification (exact / possible / not found) is done here with the
 * same tested rules as everywhere else (core/match), so a server can't promote a guess to "exact".
 */
import * as Network from 'expo-network';

import { classifyAll, type LookupOutcome, type LookupQuery, type ProductCandidate, type SourceKind } from '../core/match';

export type ProviderStatus = 'ok' | 'notConfigured' | 'error' | 'skipped';

export interface LookupResult extends LookupOutcome {
  providers: { barcode: ProviderStatus; search: ProviderStatus };
}

export type LookupState =
  | { kind: 'off' }
  | { kind: 'notConfigured' }
  | { kind: 'offline' }
  | { kind: 'error'; reason: string }
  | { kind: 'done'; result: LookupResult };

const SOURCE_KINDS: SourceKind[] = ['barcodeDatabase', 'retailerFeed', 'webSearch'];
const STATUSES: ProviderStatus[] = ['ok', 'notConfigured', 'error', 'skipped'];

export function normalizeBaseUrl(url: string): string | null {
  const u = url.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+/i.test(u)) return null;
  return u;
}

function str(v: unknown, max = 300): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
}

/** Product photos: https only; many databases list plain http links that also work over https. */
function imageUrl(v: unknown): string | null {
  const s = str(v, 2000);
  if (!s) return null;
  const u = s.replace(/^http:\/\//i, 'https://');
  return /^https:\/\/[^\s]+$/i.test(u) ? u : null;
}

function safeUrl(v: unknown): string | null {
  const s = str(v, 2000);
  return s && /^https:\/\//i.test(s) ? s : null;
}

/** Validates untrusted server JSON into candidates; anything malformed is dropped. */
export function sanitizeCandidates(raw: unknown): ProductCandidate[] {
  if (!Array.isArray(raw)) return [];
  const out: ProductCandidate[] = [];
  for (const r of raw.slice(0, 20)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const title = str(o.title);
    const source = str(o.source, 80);
    const sourceKind = SOURCE_KINDS.includes(o.sourceKind as SourceKind) ? (o.sourceKind as SourceKind) : null;
    if (!title || !source || !sourceKind) continue;
    out.push({
      title,
      source,
      sourceKind,
      brand: str(o.brand, 80),
      gtins: Array.isArray(o.gtins) ? o.gtins.filter((g): g is string => typeof g === 'string' && /^\d{8,14}$/.test(g)) : [],
      styleCode: str(o.styleCode, 40),
      color: str(o.color, 60),
      size: str(o.size, 20),
      material: str(o.material, 120),
      category: str(o.category, 80),
      url: safeUrl(o.url),
      image: imageUrl(o.image),
      price: str(o.price, 40),
    });
  }
  return out;
}

function providerStatus(v: unknown): ProviderStatus {
  return STATUSES.includes(v as ProviderStatus) ? (v as ProviderStatus) : 'error';
}

async function isOnline(): Promise<boolean> {
  try {
    const s = await Network.getNetworkStateAsync();
    return s.isConnected !== false && s.isInternetReachable !== false;
  } catch {
    return true; // unknown → let the request decide
  }
}

async function fetchJson(url: string, init: RequestInit, ms = 12000): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('timed out');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Strips everything except the fields a lookup needs. */
export function minimalQuery(q: LookupQuery): LookupQuery {
  const clean = (s: string | null | undefined, max: number) => (s && s.trim() ? s.trim().slice(0, max) : null);
  return {
    gtin: q.gtin && /^\d{8,14}$/.test(q.gtin) ? q.gtin : null,
    brand: clean(q.brand, 60),
    styleCode: clean(q.styleCode, 40),
    color: clean(q.color, 40),
    size: clean(q.size, 16),
  };
}

const UPC_TRIAL = 'https://api.upcitemdb.com/prod/trial/lookup';

/** A listed shop price, else the lowest recorded one. */
export function upcPrice(it: Record<string, unknown>): string | null {
  const offers = Array.isArray(it.offers) ? (it.offers as Record<string, unknown>[]) : [];
  const o = offers.find((x) => x && typeof x.price === 'number' && x.price > 0);
  if (o) return `${(o.price as number).toFixed(2)} ${typeof o.currency === 'string' && o.currency ? o.currency : 'USD'}`;
  const low = it.lowest_recorded_price;
  return typeof low === 'number' && low > 0 ? `${low.toFixed(2)} ${typeof it.currency === 'string' && it.currency ? it.currency : 'USD'}` : null;
}

/** Maps UPCitemdb's public JSON to candidates (then validated like any untrusted server data). */
export function parseUpcItemDb(json: unknown): ProductCandidate[] {
  const items = json && typeof json === 'object' && Array.isArray((json as { items?: unknown }).items) ? (json as { items: Record<string, unknown>[] }).items : [];
  return sanitizeCandidates(
    items.slice(0, 5).map((it) => ({
      title: it.title,
      brand: it.brand,
      gtins: [it.ean, it.upc, it.gtin].filter(Boolean).map(String),
      styleCode: it.model || null,
      color: it.color,
      size: it.size,
      category: it.category,
      url: Array.isArray(it.offers) && it.offers[0] && typeof it.offers[0] === 'object' ? (it.offers[0] as { link?: unknown }).link : null,
      image: Array.isArray(it.images) ? it.images.find((x) => typeof x === 'string') : null,
      price: upcPrice(it),
      source: 'UPCitemdb',
      sourceKind: 'barcodeDatabase',
    })),
  );
}

/**
 * Free barcode lookup with no server and no key: UPCitemdb's public trial endpoint, called from the
 * phone. Only the barcode number is sent. The trial allows a limited number of lookups per day.
 */
async function directBarcodeLookup(gtin: string): Promise<ProductCandidate[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`${UPC_TRIAL}?upc=${encodeURIComponent(gtin)}`, { headers: { Accept: 'application/json' }, signal: ctrl.signal });
    if (res.status === 404) return [];
    if (res.status === 429) throw new Error('the free barcode database limit for today was reached; try again tomorrow');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseUpcItemDb(await res.json());
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('timed out');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupProduct(
  settings: { lookupEnabled: boolean; lookupUrl: string },
  query: LookupQuery,
): Promise<LookupState> {
  if (!settings.lookupEnabled) return { kind: 'off' };
  const base = normalizeBaseUrl(settings.lookupUrl);
  const q = minimalQuery(query);
  if (!base) {
    // No server of your own: barcodes still work for free, straight from the phone.
    if (!q.gtin) return { kind: 'notConfigured' };
    if (!(await isOnline())) return { kind: 'offline' };
    try {
      const candidates = await directBarcodeLookup(q.gtin);
      return { kind: 'done', result: { ...classifyAll(q, candidates), providers: { barcode: 'ok', search: 'notConfigured' } } };
    } catch (e) {
      return { kind: 'error', reason: (e as Error).message || 'unknown error' };
    }
  }
  if (!(await isOnline())) return { kind: 'offline' };
  try {
    const json = (await fetchJson(`${base}/v1/lookup`, { method: 'POST', body: JSON.stringify(q) }, 25000)) as Record<string, unknown>;
    const candidates = sanitizeCandidates(json?.candidates);
    const p = (json?.providers ?? {}) as Record<string, unknown>;
    const outcome = classifyAll(q, candidates);
    return { kind: 'done', result: { ...outcome, providers: { barcode: providerStatus(p.barcode), search: providerStatus(p.search) } } };
  } catch (e) {
    return { kind: 'error', reason: (e as Error).message || 'unknown error' };
  }
}

export async function testLookupServer(url: string): Promise<{ ok: true; barcode: ProviderStatus; search: ProviderStatus } | { ok: false; reason: string }> {
  const base = normalizeBaseUrl(url);
  if (!base) return { ok: false, reason: 'invalid URL' };
  try {
    const json = (await fetchJson(`${base}/v1/health`, { method: 'GET' }, 8000)) as Record<string, unknown>;
    const p = (json?.providers ?? {}) as Record<string, unknown>;
    return { ok: true, barcode: providerStatus(p.barcode), search: providerStatus(p.search) };
  } catch (e) {
    return { ok: false, reason: (e as Error).message || 'unknown error' };
  }
}
