/**
 * Classifies product-lookup candidates as Exact Match / Possible Match / Not Found.
 *
 * "Exact" requires a reliable identifier match from a reliable source AND no conflicting variant details:
 *  - barcode database / retailer feed listing the same GTIN, or
 *  - authorised retailer feed with the same brand AND the same style code/SKU.
 * Web search results are never "exact". A similar-looking product is never "exact".
 */
import { sameGtin } from './tag';

export type SourceKind = 'barcodeDatabase' | 'retailerFeed' | 'webSearch';
export type MatchLevel = 'exact' | 'possible' | 'notFound';

export interface LookupQuery {
  gtin?: string | null;
  brand?: string | null;
  styleCode?: string | null;
  color?: string | null;
  size?: string | null;
}

export interface ProductCandidate {
  title: string;
  brand?: string | null;
  gtins?: string[];
  styleCode?: string | null;
  color?: string | null;
  size?: string | null;
  material?: string | null;
  category?: string | null;
  url?: string | null;
  /** Product photo from the source (https), when it has one. */
  image?: string | null;
  /** Price as the source lists it, e.g. "29.99 USD". */
  price?: string | null;
  /** Human-readable provider name, e.g. "UPCitemdb". */
  source: string;
  sourceKind: SourceKind;
}

export interface ClassifiedCandidate {
  candidate: ProductCandidate;
  level: MatchLevel;
  matchedOn: ('gtin' | 'styleCode' | 'brand')[];
  conflicts: ('color' | 'size' | 'brand')[];
}

const norm = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const normWords = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const COLOR_SYNONYMS: Record<string, string> = {
  gray: 'grey', charcoal: 'grey', cream: 'ivory', ecru: 'ivory', offwhite: 'ivory', tan: 'camel', wine: 'burgundy',
  indigo: 'navy', khaki: 'olive', lilac: 'lavender', rose: 'pink',
};

function colorsConflict(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const ca = normWords(a);
  const cb = normWords(b);
  if (!ca || !cb) return false;
  if (ca.includes(cb) || cb.includes(ca)) return false;
  const canon = (s: string) => s.split(' ').map((w) => COLOR_SYNONYMS[w] ?? w);
  const wa = canon(ca);
  const wb = canon(cb);
  return !wa.some((w) => wb.includes(w));
}

function sizesConflict(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const sa = norm(a).replace(/^(eu|uk|us|fr|it)/, '');
  const sb = norm(b).replace(/^(eu|uk|us|fr|it)/, '');
  if (!sa || !sb) return false;
  return sa !== sb;
}

function brandsMatch(a?: string | null, b?: string | null): boolean | null {
  if (!a || !b) return null;
  const na = norm(a);
  const nb = norm(b);
  return na === nb || na.includes(nb) || nb.includes(na);
}

export function classifyCandidate(q: LookupQuery, c: ProductCandidate): ClassifiedCandidate {
  const matchedOn: ClassifiedCandidate['matchedOn'] = [];
  const conflicts: ClassifiedCandidate['conflicts'] = [];

  const gtinHit = !!q.gtin && (c.gtins ?? []).some((g) => sameGtin(g, q.gtin!));
  if (gtinHit) matchedOn.push('gtin');

  const qCode = norm(q.styleCode);
  const codeExact = !!qCode && qCode.length >= 4 && norm(c.styleCode) === qCode;
  const codeMentioned = !!qCode && qCode.length >= 4 && (codeExact || norm(c.title).includes(qCode) || norm(c.url).includes(qCode));
  if (codeExact || codeMentioned) matchedOn.push('styleCode');

  const brand = brandsMatch(q.brand, c.brand);
  if (brand === true) matchedOn.push('brand');
  if (brand === false) conflicts.push('brand');
  if (colorsConflict(q.color, c.color)) conflicts.push('color');
  if (sizesConflict(q.size, c.size)) conflicts.push('size');

  let level: MatchLevel = 'notFound';
  const reliableSource = c.sourceKind !== 'webSearch';
  if (gtinHit) {
    level = reliableSource && conflicts.length === 0 ? 'exact' : 'possible';
  } else if (codeExact && brand === true && c.sourceKind === 'retailerFeed') {
    level = conflicts.length === 0 ? 'exact' : 'possible';
  } else if (codeMentioned && brand !== false) {
    level = 'possible';
  } else if (brand === true && codeMentioned) {
    level = 'possible';
  }
  return { candidate: c, level, matchedOn, conflicts };
}

export interface LookupOutcome {
  level: MatchLevel;
  results: ClassifiedCandidate[];
}

/** Classifies all candidates, drops irrelevant ones, best first. */
export function classifyAll(q: LookupQuery, candidates: ProductCandidate[]): LookupOutcome {
  const rank: Record<MatchLevel, number> = { exact: 0, possible: 1, notFound: 2 };
  const results = candidates
    .map((c) => classifyCandidate(q, c))
    .filter((r) => r.level !== 'notFound')
    .sort((a, b) => rank[a.level] - rank[b.level] || a.conflicts.length - b.conflicts.length);
  // More than one distinct "exact" product for the same identifier is itself ambiguous.
  const exacts = results.filter((r) => r.level === 'exact');
  if (exacts.length > 1) {
    const titles = new Set(exacts.map((r) => normWords(r.candidate.title)));
    if (titles.size > 1) for (const r of exacts) r.level = 'possible';
  }
  return { level: results[0]?.level ?? 'notFound', results };
}
