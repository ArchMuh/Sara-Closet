/**
 * Reads a shop's own product page (the link in a tag's QR code) into a ProductCandidate. Pure.
 *
 * Uses the page's structured data the way search engines do: schema.org Product JSON-LD first, then
 * Open Graph / product meta tags. Only shop domains listed here are read. The owner accepted the risk
 * of reading Zara/Inditex pages (2026-12-06): one page, from the phone, only when the user scans it.
 */
import type { ProductCandidate } from './match';

/** Brand websites a tag QR may point to (and the brand name to show). */
const SHOP_SITES: Record<string, string> = {
  'zara.com': 'Zara',
  'stradivarius.com': 'Stradivarius',
  'bershka.com': 'Bershka',
  'pullandbear.com': 'Pull&Bear',
  'massimodutti.com': 'Massimo Dutti',
  'oysho.com': 'Oysho',
  'lefties.com': 'Lefties',
  'zarahome.com': 'Zara Home',
};

function siteOf(host: string): string | null {
  const h = host.toLowerCase().replace(/^www\./, '');
  return Object.keys(SHOP_SITES).find((s) => h === s || h.endsWith(`.${s}`)) ?? null;
}

/** The https link in a scanned QR code when it is on a known shop site, else null. */
export function shopLink(text: string | null | undefined): { url: string; brand: string; site: string } | null {
  if (!text) return null;
  let raw = text.trim();
  if (/^(www\.)?[a-z0-9-]+\.[a-z]{2,}\//i.test(raw)) raw = `https://${raw}`;
  let u: URL;
  try {
    u = new URL(raw.replace(/^http:\/\//i, 'https://'));
  } catch {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  const site = siteOf(u.hostname);
  return site ? { url: u.toString(), brand: SHOP_SITES[site], site } : null;
}

/** True when a link (e.g. the final page after redirects) is still on a known shop site. */
export function isShopUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !!siteOf(u.hostname);
  } catch {
    return false;
  }
}

/** Inditex product links end in "-p07844577.html": that is article 7844/577 (model/quality, any colour). */
export function referenceFromUrl(url: string): string | null {
  const m = url.match(/-p0?(\d{4})(\d{3})\.html/i);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** "7844/577/681" and "7844/577" share model/quality 7844/577. */
export function sameModel(a: string | null | undefined, b: string | null | undefined): boolean {
  const d = (s: string) => s.replace(/\D/g, '').slice(0, 7);
  return !!a && !!b && d(a).length === 7 && d(a) === d(b);
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#x27': "'" };
function decode(s: string): string {
  return s
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (all, e: string) => {
      const k = e.toLowerCase();
      if (ENTITIES[k]) return ENTITIES[k];
      if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16));
      if (k.startsWith('#')) return String.fromCodePoint(parseInt(k.slice(1), 10));
      return all;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? decode(v) : typeof v === 'number' ? String(v) : null);
const typeIs = (o: Obj, t: string) => (Array.isArray(o['@type']) ? (o['@type'] as unknown[]).includes(t) : o['@type'] === t);

/** Every JSON-LD object in the page, flattening arrays, @graph and ProductGroup variants. */
function jsonLd(html: string): Obj[] {
  const out: Obj[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!isObj(v)) return;
    out.push(v);
    if (Array.isArray(v['@graph'])) walk(v['@graph']);
    if (Array.isArray(v.hasVariant)) walk(v.hasVariant);
  };
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      walk(JSON.parse(m[1].trim()));
    } catch {
      /* skip broken blocks */
    }
  }
  return out;
}

function meta(html: string, key: string): string | null {
  const k = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const a = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']`, 'i'));
  const b = a ? null : html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`, 'i'));
  return str((a ?? b)?.[1]);
}

function firstImage(v: unknown): string | null {
  if (Array.isArray(v)) {
    for (const x of v) {
      const i = firstImage(x);
      if (i) return i;
    }
    return null;
  }
  if (isObj(v)) return firstImage(v.url ?? v.contentUrl);
  const s = str(v);
  if (!s) return null;
  const u = s.startsWith('//') ? `https:${s}` : s.replace(/^http:\/\//i, 'https://');
  return /^https:\/\/\S+$/i.test(u) ? u : null;
}

function priceOf(offers: unknown): string | null {
  const list = Array.isArray(offers) ? offers : [offers];
  for (const o of list) {
    if (!isObj(o)) continue;
    const p = str(o.price) ?? str(o.lowPrice);
    if (p && Number(p) > 0) return [Number(p).toFixed(2), str(o.priceCurrency)].filter(Boolean).join(' ');
  }
  return null;
}

/** "Composition: 100% cotton" / "OUTER SHELL 98% cotton…" — the main fabric, when the text names one. */
function materialFrom(text: string | null): string | null {
  if (!text) return null;
  const m = text.match(/(\d{1,3}\s?%\s?[a-zA-Z][a-zA-Z ]{2,30}?)(?=[,.;]|\s\d|$)/);
  return m ? m[1].replace(/\s+/g, ' ').trim() : null;
}

/**
 * The product on the page, or null when the page has no product data (e.g. a bot check or a
 * page that builds itself in the browser).
 */
export function parseProductPage(html: string, url: string, brandHint?: string | null): ProductCandidate | null {
  const site = (() => {
    try {
      return siteOf(new URL(url).hostname);
    } catch {
      return null;
    }
  })();
  const product = jsonLd(html).find((o) => typeIs(o, 'Product') || typeIs(o, 'ProductGroup'));
  const brandOf = (v: unknown) => (isObj(v) ? str(v.name) : str(v));
  const title = (product && str(product.name)) ?? meta(html, 'og:title') ?? meta(html, 'twitter:title');
  const image = (product && firstImage(product.image)) ?? firstImage(meta(html, 'og:image'));
  if (!title || (!image && !product)) return null;
  const description = (product && str(product.description)) ?? meta(html, 'og:description') ?? meta(html, 'description');
  const price =
    (product && priceOf(product.offers)) ??
    (() => {
      const amount = meta(html, 'product:price:amount') ?? meta(html, 'og:price:amount');
      return amount ? [amount, meta(html, 'product:price:currency') ?? meta(html, 'og:price:currency')].filter(Boolean).join(' ') : null;
    })();
  const pageRef = referenceFromUrl(url);
  const rawBrand = (product && brandOf(product.brand)) ?? (site ? SHOP_SITES[site] : null) ?? brandHint ?? null;
  return {
    title: title.replace(/\s*[|–-]\s*(ZARA|Zara|Stradivarius|Bershka|Pull&Bear|Massimo Dutti|Oysho)\b.*$/, '').slice(0, 300),
    // "ZARA" → "Zara": the shop's own spelling for a known site.
    brand: site && rawBrand && rawBrand.toLowerCase() === SHOP_SITES[site].toLowerCase() ? SHOP_SITES[site] : rawBrand,
    gtins: [],
    styleCode: pageRef,
    color: (product && str(product.color)) ?? null,
    size: null,
    material: (product && str(product.material)) ?? materialFrom(description),
    category: (product && str(product.category)) ?? null,
    url,
    image,
    price,
    source: site ?? 'Shop page',
    sourceKind: 'retailerFeed',
  };
}

/**
 * What the product link alone says, for when the page itself can't be read (e.g. the shop's bot check):
 * Inditex links are "…/stand-up-collar-bomber-jacket-p07843577.html", so the name and article number.
 */
export function productFromUrl(url: string, brandHint?: string | null): ProductCandidate | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const site = siteOf(u.hostname);
  const m = u.pathname.match(/\/([a-z0-9-]+)-p0?\d{7}\.html$/i);
  if (!site || !m) return null;
  const words = decodeURIComponent(m[1]).replace(/-+/g, ' ').trim();
  if (!words) return null;
  return {
    title: words.charAt(0).toUpperCase() + words.slice(1).toLowerCase(),
    brand: SHOP_SITES[site] ?? brandHint ?? null,
    gtins: [],
    styleCode: referenceFromUrl(url),
    color: null,
    size: null,
    material: null,
    category: null,
    url: `${u.origin}${u.pathname}`,
    image: null,
    price: null,
    source: site,
    sourceKind: 'retailerFeed',
  };
}

/** What the in-app browser reads off a loaded shop page (see ui/shopPageReader). */
export interface BrowserPageData {
  url: string;
  /** The page's JSON-LD blocks and meta tags, as a small HTML string. */
  html: string;
  /** The page heading (product name on most shops). */
  h1: string | null;
  /** Large https images on the page, biggest first. */
  images: string[];
  /** Text of the first price element, e.g. "349.00 AED". */
  price: string | null;
}

const PRICE_TEXT = /\d[\d.,\s]*\d\s?(?:AED|DHS|DH|SAR|EGP|KWD|QAR|BHD|OMR|USD|EUR|GBP|€|\$|£)|(?:AED|DHS|SAR|EGP|USD|EUR|GBP|€|\$|£)\s?\d[\d.,]*/i;

/**
 * The product from a page the in-app browser loaded: structured data first, else the visible heading,
 * main photo and price. Null when the browser never got past the shop's check.
 */
export function productFromBrowser(d: BrowserPageData, brandHint?: string | null): ProductCandidate | null {
  if (!isShopUrl(d.url)) return null;
  const images = (Array.isArray(d.images) ? d.images : []).filter((u) => typeof u === 'string' && /^https:\/\/\S+$/i.test(u));
  const price = typeof d.price === 'string' ? (d.price.match(PRICE_TEXT)?.[0]?.replace(/\s+/g, ' ').trim() ?? null) : null;
  const fromData = parseProductPage(typeof d.html === 'string' ? d.html : '', d.url, brandHint);
  const fromLink = productFromUrl(d.url, brandHint);
  const h1 = typeof d.h1 === 'string' && d.h1.trim() ? decode(d.h1).slice(0, 200) : null;
  const base = fromData ?? (fromLink && (h1 || images.length) ? { ...fromLink, title: h1 ?? fromLink.title } : null);
  if (!base) return null;
  const clean = (() => {
    try {
      const u = new URL(d.url);
      return `${u.origin}${u.pathname}`;
    } catch {
      return base.url;
    }
  })();
  return { ...base, url: clean, image: base.image ?? images[0] ?? null, price: base.price ?? price };
}

