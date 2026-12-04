/**
 * App Store (StoreKit 2) purchases through expo-iap: the Plus subscription and AI credit packs.
 *
 * The native StoreKit code only exists in builds made after expo-iap was added, so the library is loaded
 * lazily: on an older build (or Expo Go, or if the products aren't set up in App Store Connect yet),
 * the store reports "unavailable" and the Plans screen shows reference prices instead of crashing.
 *
 * Testing note: purchases are granted on the device. Before charging real users, verify each purchase
 * on the Sara server (App Store Server API) and keep credits there, so they can't be edited on a phone.
 */
import type * as IapModule from 'expo-iap';

import { CREDIT_PACKS, PRODUCTS, SUBSCRIPTIONS, type ProductId } from '../core/billing';
import { applyPurchase } from '../state/billing';

type Iap = typeof IapModule;
let iap: Iap | null | undefined;
let connected: Promise<boolean> | null = null;
let listening = false;

function lib(): Iap | null {
  if (iap !== undefined) return iap;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    iap = require('expo-iap') as Iap;
  } catch {
    iap = null; // this build has no StoreKit module yet
  }
  return iap;
}

async function connect(): Promise<Iap | null> {
  const m = lib();
  if (!m) return null;
  connected ??= (async () => {
    try {
      return !!(await m.initConnection());
    } catch {
      return false; // no native module in this build, or StoreKit unavailable
    }
  })();
  if (!(await connected)) {
    connected = null;
    return null;
  }
  if (!listening) {
    listening = true;
    m.purchaseUpdatedListener(async (p) => {
      const ios = p as typeof p & { expirationDateIOS?: number | null };
      applyPurchase({
        productId: p.productId,
        transactionId: p.id,
        expiresAt: ios.expirationDateIOS ? new Date(ios.expirationDateIOS).toISOString() : null,
      });
      try {
        await m.finishTransaction({ purchase: p, isConsumable: !!CREDIT_PACKS[p.productId] });
      } catch {
        /* StoreKit replays unfinished transactions on the next launch; granting is idempotent */
      }
    });
  }
  return m;
}

export interface StoreProduct {
  id: ProductId;
  price: string;
  title: string;
}

/** Localised products from the App Store, or null when the store isn't available in this build. */
export async function loadProducts(): Promise<StoreProduct[] | null> {
  const m = await connect();
  if (!m) return null;
  try {
    const subs = (await m.fetchProducts({ skus: SUBSCRIPTIONS, type: 'subs' })) ?? [];
    const packs = (await m.fetchProducts({ skus: Object.keys(CREDIT_PACKS), type: 'in-app' })) ?? [];
    const all = [...subs, ...packs] as { id: string; displayPrice: string; title: string; displayName?: string | null }[];
    const ids = Object.values(PRODUCTS) as string[];
    return all.filter((p) => ids.includes(p.id)).map((p) => ({ id: p.id as ProductId, price: p.displayPrice, title: p.displayName || p.title }));
  } catch {
    return null;
  }
}

/** Starts the App Store purchase sheet. The result arrives through the purchase listener. */
export async function buy(id: ProductId): Promise<void> {
  const m = await connect();
  if (!m) throw new Error('In-app purchases need the new app build.');
  if ((SUBSCRIPTIONS as string[]).includes(id)) await m.requestPurchase({ request: { apple: { sku: id } }, type: 'subs' });
  else await m.requestPurchase({ request: { apple: { sku: id } }, type: 'in-app' });
}

/** Restores the subscription (and any unfinished purchases) after a reinstall or on a new phone. */
export async function restore(): Promise<number> {
  const m = await connect();
  if (!m) throw new Error('In-app purchases need the new app build.');
  await m.restorePurchases();
  const list = await m.getAvailablePurchases();
  for (const p of list) {
    const ios = p as typeof p & { expirationDateIOS?: number | null };
    applyPurchase({ productId: p.productId, transactionId: p.id, expiresAt: ios.expirationDateIOS ? new Date(ios.expirationDateIOS).toISOString() : null });
  }
  return list.length;
}
