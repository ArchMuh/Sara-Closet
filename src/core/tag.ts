/**
 * Barcode (GTIN/UPC/EAN) validation and price-tag OCR parsing. Pure functions.
 */

export type ScannedSymbology = 'ean13' | 'ean8' | 'upc_a' | 'upc_e' | 'itf14' | 'code128' | 'code39' | 'qr' | string;

export function gtinCheckDigitValid(digits: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(digits)) return false;
  const body = digits.slice(0, -1);
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const d = Number(body[body.length - 1 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10 === Number(digits[digits.length - 1]);
}

/** Expands an 8-digit UPC-E code to its 12-digit UPC-A form. */
export function expandUpcE(upce: string): string | null {
  if (!/^[01]\d{7}$/.test(upce)) return null;
  const ns = upce[0];
  const d = upce.slice(1, 7);
  const check = upce[7];
  const last = d[5];
  let body: string;
  if (last <= '2') body = d[0] + d[1] + last + '0000' + d[2] + d[3] + d[4];
  else if (last === '3') body = d[0] + d[1] + d[2] + '00000' + d[3] + d[4];
  else if (last === '4') body = d[0] + d[1] + d[2] + d[3] + '00000' + d[4];
  else body = d[0] + d[1] + d[2] + d[3] + d[4] + '0000' + last;
  return ns + body + check;
}

export interface GtinInfo {
  /** Zero-padded GTIN-14, the canonical form used for comparisons. */
  gtin14: string;
  /** Form used for database lookups (UPC-A 12 or EAN-13 / EAN-8 as scanned). */
  lookupCode: string;
  /** In-store / variable-measure codes (GS1 prefixes 02, 04, 20–29; EAN-8 prefix 0/2) are not globally unique. */
  storeSpecific: boolean;
}

export type GtinResult = { ok: true; info: GtinInfo } | { ok: false; reason: 'notNumeric' | 'badLength' | 'badCheckDigit' | 'unsupportedSymbology' };

export function parseGtin(raw: string, symbology?: ScannedSymbology): GtinResult {
  if (symbology && ['code128', 'code39', 'qr', 'datamatrix', 'pdf417', 'aztec', 'codabar', 'code93'].includes(symbology)) {
    // These are usually store-internal SKUs. The user can still type it as a style code/SKU.
    return { ok: false, reason: 'unsupportedSymbology' };
  }
  let digits = raw.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digits)) return { ok: false, reason: 'notNumeric' };
  if (symbology === 'upc_e') {
    const exp = expandUpcE(digits);
    if (!exp) return { ok: false, reason: 'badLength' };
    digits = exp;
  }
  if (![8, 12, 13, 14].includes(digits.length)) return { ok: false, reason: 'badLength' };
  if (!gtinCheckDigitValid(digits)) return { ok: false, reason: 'badCheckDigit' };
  const gtin14 = digits.padStart(14, '0');
  const g13 = gtin14.slice(1);
  let storeSpecific = false;
  if (digits.length === 8) storeSpecific = digits[0] === '0' || digits[0] === '2';
  else storeSpecific = /^(02|04|2\d)/.test(g13);
  return { ok: true, info: { gtin14, lookupCode: digits, storeSpecific } };
}

/** Inditex brands (Zara, Stradivarius, Bershka, …) share one tag format; the barcode alone can't tell which. */
export const INDITEX_BRANDS = ['Zara', 'Stradivarius', 'Bershka', 'Pull&Bear', 'Massimo Dutti', 'Oysho'];
const INDITEX_SIZES: Record<string, string> = { '01': 'XS', '02': 'S', '03': 'M', '04': 'L', '05': 'XL', '06': 'XXL' };

/**
 * Inditex price tags carry a 14-digit ITF-14 code: 0 · model(4) · quality(3) · colour(3) · size(2) · check.
 * e.g. 06704441010027 → Art. 6704/441/010, size 02 (S). These are the shop's own codes, not in any public
 * product database, so the reference is used for a web search instead of a barcode lookup.
 */
export function parseInditexCode(raw: string): { reference: string; sizeCode: string; size: string | null } | null {
  const d = raw.replace(/\s/g, '');
  if (!/^0\d{13}$/.test(d) || !gtinCheckDigitValid(d)) return null;
  const sizeCode = d.slice(11, 13);
  return { reference: `${d.slice(1, 5)}/${d.slice(5, 8)}/${d.slice(8, 11)}`, sizeCode, size: INDITEX_SIZES[sizeCode] ?? null };
}

export function sameGtin(a: string, b: string): boolean {
  const pa = parseGtin(a);
  const pb = parseGtin(b);
  return pa.ok && pb.ok && pa.info.gtin14 === pb.info.gtin14;
}

// ------------------------------------------------------------------ OCR tag parsing

export interface ParsedTag {
  barcode: string | null;
  styleCode: string | null;
  size: string | null;
  color: string | null;
  /** Printed brand guess (e.g. a prominent all-caps word). Always shown for confirmation, never auto-trusted. */
  brandGuess: string | null;
  price: string | null;
}

const COLOR_WORDS = [
  'black', 'white', 'ivory', 'cream', 'beige', 'camel', 'tan', 'brown', 'grey', 'gray', 'charcoal', 'navy', 'blue',
  'light blue', 'denim', 'indigo', 'teal', 'green', 'olive', 'khaki', 'sage', 'yellow', 'mustard', 'orange', 'rust',
  'red', 'burgundy', 'wine', 'pink', 'blush', 'rose', 'purple', 'lilac', 'lavender', 'gold', 'silver', 'multi', 'ecru',
];
/** The brand's own website, for searching its catalogue by article reference. */
const BRAND_DOMAINS: Record<string, string> = {
  zara: 'zara.com', stradivarius: 'stradivarius.com', bershka: 'bershka.com', 'pull&bear': 'pullandbear.com',
  pullandbear: 'pullandbear.com', 'massimo dutti': 'massimodutti.com', oysho: 'oysho.com', lefties: 'lefties.com',
  'h&m': 'hm.com', mango: 'mango.com', uniqlo: 'uniqlo.com', cos: 'cos.com',
};
export function brandDomain(brand: string | null | undefined): string | null {
  return brand ? (BRAND_DOMAINS[brand.trim().toLowerCase()] ?? null) : null;
}

/**
 * A web search for a piece on its brand's own site (opened in the user's browser). Inditex sites list the
 * article as "6704/441/010"; model/quality finds every colour, so it is searched without the colour.
 */
export function brandSearchQuery(brand: string, reference: string, barcode = ''): string {
  const domain = brandDomain(brand);
  const ref = reference.trim();
  const short = /^\d{4}\/\d{3}\/\d{3}$/.test(ref) ? ref.slice(0, 8) : ref;
  if (domain && short) return `site:${domain} "${short}"`;
  return [brand, ref || barcode].map((x) => x.trim()).filter(Boolean).join(' ');
}

const BRAND_SITES: Record<string, string> = {
  zara: 'Zara', stradivarius: 'Stradivarius', bershka: 'Bershka', pullandbear: 'Pull&Bear', massimodutti: 'Massimo Dutti',
  oysho: 'Oysho', hm: 'H&M', mango: 'Mango', uniqlo: 'Uniqlo', cosstores: 'COS', cos: 'COS', lefties: 'Lefties',
};
const STOP_WORDS = new Set([
  'SIZE', 'COLOR', 'COLOUR', 'STYLE', 'PRICE', 'SKU', 'ART', 'REF', 'MADE', 'IN', 'CHINA', 'TURKEY', 'BANGLADESH',
  'INDIA', 'VIETNAM', 'EGYPT', 'COTTON', 'POLYESTER', 'VISCOSE', 'WOOL', 'RRP', 'SALE', 'NEW', 'EUR', 'USD', 'GBP',
  'AED', 'SAR', 'EGP', 'UK', 'US', 'EU', 'FR', 'IT', 'MEX', 'CN', 'SIZES', 'WOMEN', 'MEN', 'KIDS', 'MODEL', 'ITEM',
]);

export function parseTagText(text: string): ParsedTag {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const upper = lines.map((l) => l.toUpperCase());
  const joined = upper.join('\n');

  // Barcode digits printed under the bars (with optional spaces).
  let barcode: string | null = null;
  const digitRuns = joined.match(/\d[\d ]{6,18}\d/g) ?? [];
  for (const run of digitRuns) {
    const d = run.replace(/ /g, '');
    if ([8, 12, 13].includes(d.length) && gtinCheckDigitValid(d)) {
      barcode = d;
      break;
    }
  }

  // Style / article / SKU code after a keyword.
  let styleCode: string | null = null;
  const kw = joined.match(/\b(?:STYLE|STYLE\s*NO\.?|ART(?:ICLE)?\.?\s*(?:NO\.?)?|SKU|REF\.?|MODEL|ITEM)\s*[:#.]?\s*([A-Z0-9][A-Z0-9\-\/.]{3,20})/);
  if (kw) styleCode = kw[1].replace(/[.\/]$/, '');
  if (!styleCode) {
    // Fallback: a token mixing letters and digits that isn't a size, price or barcode.
    for (const line of upper) {
      for (const tok of line.split(/\s+/)) {
        const t = tok.replace(/[,;:]$/, '');
        if (t.length >= 5 && t.length <= 20 && /[A-Z]/.test(t) && /\d/.test(t) && /^[A-Z0-9\-\/.]+$/.test(t) && !/^(\d+)?X{0,3}[SL]$/.test(t)) {
          styleCode = t;
          break;
        }
      }
      if (styleCode) break;
    }
  }

  // Size
  let size: string | null = null;
  const sizeKw = joined.match(/\b(?:SIZE|SZ|TAILLE|TALLA)\s*[:.]?\s*((?:EU|UK|US|FR|IT)?\s*(?:XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL|\d{1,2}(?:[.,]5)?|W\d{2}\s*L\d{2}))\b/);
  if (sizeKw) size = sizeKw[1].replace(/\s+/g, ' ').trim();
  if (!size) {
    const letter = joined.match(/(?:^|\s)(XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)(?:\s|$|\/)/m);
    if (letter) size = letter[1];
  }
  if (!size) {
    const region = joined.match(/\b(EU|UK|US|FR|IT)\s?(\d{1,2}(?:[.,]5)?)\b/);
    if (region) size = `${region[1]} ${region[2]}`;
  }

  // Color
  let color: string | null = null;
  const colorKw = joined.match(/\b(?:COLOU?R|CLR|COL\.?)\s*[:.]?\s*([A-Z][A-Z \-\/]{2,24})/);
  if (colorKw) color = colorKw[1].split(/\n/)[0].trim().toLowerCase();
  if (!color) {
    const lower = text.toLowerCase();
    const hit = [...COLOR_WORDS].sort((a, b) => b.length - a.length).find((c) => new RegExp(`\\b${c}\\b`).test(lower));
    if (hit) color = hit;
  }

  // Price (shown only, never imported)
  const CUR = '(?:[$€£]|USD|EUR|GBP|AED|DHS?|SAR|SR|EGP|LE|QAR|KWD|BHD|OMR)';
  // Currency words must stand alone (so the "LE" in "TAILLE" isn't read as Egyptian pounds).
  const before = joined.match(new RegExp(`(?:^|[^A-Z])(${CUR} ?\\d{1,6}(?:[.,]\\d{2})?)`));
  const after = joined.match(new RegExp(`(\\d{1,6}(?:[.,]\\d{2})? ?${CUR})(?![A-Z])`));
  const price = (before ?? after)?.[1].trim() ?? null;

  // Brand guess: a known brand's website printed on the tag (e.g. www.stradivarius.com), else the first
  // mostly-alphabetic line of 2–24 chars that isn't a keyword.
  let brandGuess: string | null = null;
  const site = text.toLowerCase().match(/(?:www\.)?(zara|stradivarius|bershka|pullandbear|massimodutti|oysho|hm|mango|uniqlo|cosstores|cos|lefties)\.com/);
  if (site) brandGuess = BRAND_SITES[site[1]] ?? null;
  for (const line of brandGuess ? [] : upper) {
    const clean = line.replace(/[^A-Z&' \-]/g, '').trim();
    if (clean.length < 2 || clean.length > 24) continue;
    if (clean.length < line.replace(/\s/g, '').length * 0.8) continue;
    const words = clean.split(/\s+/);
    if (words.some((w) => STOP_WORDS.has(w))) continue;
    if (COLOR_WORDS.includes(clean.toLowerCase())) continue;
    if (/^(XXXS|XXS|XS|S|M|L|XL|XXL|XXXL)$/.test(clean)) continue;
    brandGuess = clean;
    break;
  }

  return { barcode, styleCode, size, color, brandGuess, price };
}
