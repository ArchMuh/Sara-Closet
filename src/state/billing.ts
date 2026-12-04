/**
 * The user's AI credits and plan on this device. One AI image = one credit (see core/billing).
 * During testing (TESTING_UNLIMITED) nothing is ever blocked, but every AI image is still counted.
 */
import { useSyncExternalStore } from 'react';

import { EMPTY_WALLET, balance, grant, rollover, spend, type Wallet } from '../core/billing';
import { saveSetting } from '../services/db';

let wallet: Wallet = EMPTY_WALLET;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function persist(w: Wallet) {
  wallet = w;
  emit();
  saveSetting('wallet', w).catch(() => undefined);
}

export function initWallet(w: Wallet | null | undefined) {
  wallet = rollover({ ...EMPTY_WALLET, ...(w ?? {}) }, new Date());
  emit();
}

export async function keepWalletAfterWipe() {
  await saveSetting('wallet', wallet).catch(() => undefined);
}

export function getWallet(): Wallet {
  return wallet;
}

export function useWallet(): Wallet {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => wallet,
  );
}

/** True when one more AI image may be made. */
export function canMakeAiImage(): boolean {
  const b = balance(wallet, new Date());
  return b.unlimited || b.total > 0;
}

/** Records one AI image after it was made successfully (failed attempts are never charged). */
export function chargeAiImage() {
  const next = spend(wallet, new Date());
  if (next) persist(next);
}

/** Applies a verified store purchase (idempotent per transaction). */
export function applyPurchase(p: { productId: string; transactionId: string; expiresAt?: string | null }) {
  const next = grant(wallet, p, new Date());
  if (next !== wallet) persist(next);
}
