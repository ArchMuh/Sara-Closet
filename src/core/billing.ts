/**
 * Plans and AI credits. Pure: no storage, no store calls.
 *
 * One AI credit = one AI image (studio product shot or "see it on a model"). Finding and tagging pieces,
 * outfit suggestions, barcode lookups and on-device cut-outs are free and never use credits.
 */

/** Testing phase: everyone has unlimited AI images. Usage is still counted so costs can be watched. */
export const TESTING_UNLIMITED = true;

/** App Store Connect product IDs (create these with the same IDs before real purchases can work). */
export const PRODUCTS = {
  plusMonthly: 'sara.plus.monthly',
  plusYearly: 'sara.plus.yearly',
  credits20: 'sara.credits.20',
  credits60: 'sara.credits.60',
} as const;
export type ProductId = (typeof PRODUCTS)[keyof typeof PRODUCTS];
export const SUBSCRIPTIONS: ProductId[] = [PRODUCTS.plusMonthly, PRODUCTS.plusYearly];
export const CREDIT_PACKS: Record<string, number> = { [PRODUCTS.credits20]: 20, [PRODUCTS.credits60]: 60 };

/** Free AI images to try Sara (once), and the monthly allowance that comes with Plus. */
export const FREE_TRIAL_IMAGES = 5;
export const PLUS_MONTHLY_IMAGES = 30;

/** Rough Google cost of one AI image (gemini-3.1-flash-lite-image, 1K), for the usage display only. */
export const EST_COST_PER_IMAGE_USD = 0.035;

/** Shown when the App Store can't give real, localised prices (e.g. before products exist). */
export const FALLBACK_PRICES: Record<ProductId, string> = {
  [PRODUCTS.plusMonthly]: '$7.99',
  [PRODUCTS.plusYearly]: '$49.99',
  [PRODUCTS.credits20]: '$2.99',
  [PRODUCTS.credits60]: '$6.99',
};

export interface Wallet {
  /** Plus subscription end (ISO), from the store; null = no subscription. */
  plusUntil: string | null;
  plusProduct: string | null;
  /** Calendar month the counters below belong to, e.g. "2026-12". */
  month: string;
  /** AI images used this month (all plans; drives the usage display and the Plus allowance). */
  usedThisMonth: number;
  /** Free trial images used, ever. */
  trialUsed: number;
  /** Bought credits left (never expire). */
  bonusCredits: number;
  lifetimeUsed: number;
  /** Store transaction IDs already granted, so a replayed purchase can't be counted twice. */
  granted: string[];
}

export const EMPTY_WALLET: Wallet = { plusUntil: null, plusProduct: null, month: '', usedThisMonth: 0, trialUsed: 0, bonusCredits: 0, lifetimeUsed: 0, granted: [] };

export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** Starts a fresh month's counter when the month changed. */
export function rollover(w: Wallet, now: Date): Wallet {
  const m = monthKey(now);
  return w.month === m ? w : { ...w, month: m, usedThisMonth: 0 };
}

export function hasPlus(w: Wallet, now: Date): boolean {
  return !!w.plusUntil && new Date(w.plusUntil).getTime() > now.getTime();
}

export type Balance = { unlimited: true } | { unlimited: false; plan: number; trial: number; bonus: number; total: number };

export function balance(w0: Wallet, now: Date, unlimited = TESTING_UNLIMITED): Balance {
  if (unlimited) return { unlimited: true };
  const w = rollover(w0, now);
  const plan = hasPlus(w, now) ? Math.max(0, PLUS_MONTHLY_IMAGES - w.usedThisMonth) : 0;
  const trial = Math.max(0, FREE_TRIAL_IMAGES - w.trialUsed);
  const bonus = Math.max(0, w.bonusCredits);
  return { unlimited: false, plan, trial, bonus, total: plan + trial + bonus };
}

/** Uses one AI image: the Plus allowance first, then the free trial, then bought credits. Null = none left. */
export function spend(w0: Wallet, now: Date, unlimited = TESTING_UNLIMITED): Wallet | null {
  const w = rollover(w0, now);
  const counted = { ...w, usedThisMonth: w.usedThisMonth + 1, lifetimeUsed: w.lifetimeUsed + 1 };
  if (unlimited) return counted;
  const b = balance(w, now, false);
  if (b.unlimited) return counted;
  if (b.plan > 0) return counted;
  if (b.trial > 0) return { ...counted, trialUsed: w.trialUsed + 1 };
  if (b.bonus > 0) return { ...counted, bonusCredits: w.bonusCredits - 1 };
  return null;
}

/** Applies a store purchase once per transaction. Subscriptions set the end date; packs add credits. */
export function grant(w: Wallet, p: { productId: string; transactionId: string; expiresAt?: string | null }, now: Date): Wallet {
  if (!p.transactionId || w.granted.includes(p.transactionId)) return w;
  const granted = [...w.granted, p.transactionId].slice(-200);
  if (CREDIT_PACKS[p.productId]) return { ...w, bonusCredits: w.bonusCredits + CREDIT_PACKS[p.productId], granted };
  if ((SUBSCRIPTIONS as string[]).includes(p.productId)) {
    const fallbackDays = p.productId === PRODUCTS.plusYearly ? 366 : 31;
    const until = p.expiresAt ?? new Date(now.getTime() + fallbackDays * 86400000).toISOString();
    const keep = w.plusUntil && new Date(w.plusUntil) > new Date(until) ? w.plusUntil : until;
    return { ...w, plusUntil: keep, plusProduct: p.productId, granted };
  }
  return w;
}
