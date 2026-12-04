import { EMPTY_WALLET, FREE_TRIAL_IMAGES, PLUS_MONTHLY_IMAGES, PRODUCTS, balance, grant, spend } from '../billing';

const now = new Date('2026-12-04T10:00:00Z');

describe('AI credits', () => {
  it('testing mode: always allowed, but usage is counted', () => {
    const w = spend(EMPTY_WALLET, now, true)!;
    expect(w.usedThisMonth).toBe(1);
    expect(balance(w, now, true)).toEqual({ unlimited: true });
  });

  it('free users get a few trial images, then run out', () => {
    let w = EMPTY_WALLET;
    for (let i = 0; i < FREE_TRIAL_IMAGES; i++) w = spend(w, now, false)!;
    expect(spend(w, now, false)).toBeNull();
  });

  it('Plus gives a monthly allowance that resets each month; packs top up and are granted once', () => {
    let w = grant(EMPTY_WALLET, { productId: PRODUCTS.plusMonthly, transactionId: 't1', expiresAt: '2027-03-01T00:00:00Z' }, now);
    w = grant(w, { productId: PRODUCTS.credits20, transactionId: 't2' }, now);
    w = grant(w, { productId: PRODUCTS.credits20, transactionId: 't2' }, now); // replayed
    const b = balance(w, now, false);
    expect(b.unlimited ? 0 : b.total).toBe(PLUS_MONTHLY_IMAGES + FREE_TRIAL_IMAGES + 20);
    for (let i = 0; i < PLUS_MONTHLY_IMAGES; i++) w = spend(w, now, false)!;
    expect(w.bonusCredits).toBe(20);
    const next = balance(w, new Date('2027-01-02T10:00:00Z'), false);
    expect(next.unlimited ? 0 : next.plan).toBe(PLUS_MONTHLY_IMAGES);
  });
});
