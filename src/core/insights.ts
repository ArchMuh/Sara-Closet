/**
 * Wardrobe insights: cost per wear, pieces not worn lately, colour and category mix, and a short
 * declutter list. Pure; computed on the phone from the closet's own records.
 */
import { CONSIDER, considerPiece, similarity } from './consider';
import type { Category, Garment } from './types';

export interface Money {
  amount: number;
  /** "AED", "USD", "€"… as written; '' when none. */
  currency: string;
}

const SYMBOLS: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR' };

/**
 * Reads a price as typed or as a shop shows it: "199.00 AED", "$49.99", "EGP 1,250", "1.299,00 €".
 * Returns null when there is no positive number.
 */
export function parsePrice(text: string | null | undefined): Money | null {
  if (!text) return null;
  const m = text.match(/\d[\d.,\s]*/);
  if (!m) return null;
  let num = m[0].replace(/\s+/g, '');
  const lastDot = num.lastIndexOf('.');
  const lastComma = num.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    // Both used: whichever comes last is the decimal mark.
    num = lastComma > lastDot ? num.replace(/\./g, '').replace(',', '.') : num.replace(/,/g, '');
  } else if (lastComma >= 0) {
    // "12,50" is a decimal; "1,250" is thousands.
    num = /,\d{1,2}$/.test(num) && num.split(',').length === 2 ? num.replace(',', '.') : num.replace(/,/g, '');
  } else if ((num.match(/\./g) ?? []).length > 1) {
    num = num.replace(/\./g, ''); // "1.299.000"
  }
  num = num.replace(/[.,]$/, '');
  const amount = parseFloat(num);
  if (!isFinite(amount) || amount <= 0) return null;
  const rest = text.replace(m[0], ' ');
  const code = rest.match(/\b[A-Za-z]{3}\b/)?.[0]?.toUpperCase();
  const sym = Object.keys(SYMBOLS).find((s) => rest.includes(s));
  return { amount, currency: code ?? (sym ? SYMBOLS[sym] : '') };
}

export interface CostPerWear {
  id: string;
  price: Money;
  wears: number;
  /** Price divided by wears (a never-worn piece counts as one wear, so its cost per wear is its price). */
  perWear: number;
}

export interface Share {
  key: string;
  count: number;
  /** 0..1 of the pieces counted. */
  share: number;
}

export interface Insights {
  total: number;
  /** Pieces with a price that could be read. */
  priced: number;
  /** Most common currency among priced pieces, and the closet's value in it. */
  currency: string;
  totalValue: number;
  /** Best value first (lowest cost per wear), in the main currency. */
  costPerWear: CostPerWear[];
  /** Not worn for `unwornDays` (or never, and added that long ago), oldest first. */
  unworn: { id: string; days: number }[];
  colors: Share[];
  categories: Share[];
  /** Suggested to pass on: long unworn and either nearly a copy of another piece or hard to style. */
  declutter: { id: string; reason: 'duplicate' | 'hardToStyle'; otherId?: string }[];
}

export const UNWORN_DAYS = 90;
const DAY = 24 * 60 * 60 * 1000;
const MAX_STYLE_CHECKS = 15;

function shares(keys: string[]): Share[] {
  const counts = new Map<string, number>();
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count, share: count / keys.length }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

export function wardrobeInsights(closet: Garment[], now: Date = new Date()): Insights {
  const priced = closet.map((g) => ({ g, price: parsePrice(g.price) })).filter((x): x is { g: Garment; price: Money } => !!x.price);
  const byCur = shares(priced.map((x) => x.price.currency));
  const currency = byCur[0]?.key ?? '';
  const inCur = priced.filter((x) => x.price.currency === currency);
  const costPerWear = inCur
    .map(({ g, price }) => ({ id: g.id, price, wears: g.timesWorn, perWear: price.amount / Math.max(1, g.timesWorn) }))
    .sort((a, b) => a.perWear - b.perWear || a.id.localeCompare(b.id));

  const unworn = closet
    .map((g) => ({ id: g.id, days: Math.floor((now.getTime() - new Date(g.lastWornAt ?? g.createdAt).getTime()) / DAY) }))
    .filter((x) => x.days >= UNWORN_DAYS)
    .sort((a, b) => b.days - a.days || a.id.localeCompare(b.id));

  const categorized = closet.filter((g) => g.category);
  const declutter: Insights['declutter'] = [];
  const unwornIds = new Set(unworn.map((u) => u.id));
  let styled = 0;
  for (const u of unworn) {
    const g = closet.find((x) => x.id === u.id)!;
    if (!g.category) continue;
    // A worn-more near twin makes this one redundant.
    const twin = categorized
      .filter((o) => o.id !== g.id && !unwornIds.has(o.id))
      .map((o) => ({ o, s: similarity(g, o) }))
      .filter((x) => x.s >= CONSIDER.duplicate)
      .sort((a, b) => b.s - a.s)[0];
    if (twin) {
      declutter.push({ id: g.id, reason: 'duplicate', otherId: twin.o.id });
      continue;
    }
    // Styling check runs the outfit engine, so only for the longest-unworn pieces (keeps big closets fast).
    if (++styled <= MAX_STYLE_CHECKS && considerPiece(closet, g).outfitCount < CONSIDER.fewOutfits) declutter.push({ id: g.id, reason: 'hardToStyle' });
  }

  return {
    total: closet.length,
    priced: priced.length,
    currency,
    totalValue: inCur.reduce((n, x) => n + x.price.amount, 0),
    costPerWear,
    unworn,
    colors: shares(closet.map((g) => g.primaryColor ?? 'unknown')),
    categories: shares(categorized.map((g) => g.category as Category)),
    declutter,
  };
}

/** "199", "49.99", "1,250": a short display amount. */
export function formatAmount(n: number): string {
  const rounded = n >= 100 ? Math.round(n) : Math.round(n * 100) / 100;
  return rounded.toLocaleString('en-US', { maximumFractionDigits: n >= 100 ? 0 : 2 });
}
