import { formatAmount, parsePrice, UNWORN_DAYS, wardrobeInsights } from '../insights';
import { garment } from './helpers';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86400000).toISOString();

describe('parsePrice', () => {
  it.each([
    ['199.00 AED', 199, 'AED'],
    ['$49.99', 49.99, 'USD'],
    ['EGP 1,250', 1250, 'EGP'],
    ['1.299,00 €', 1299, 'EUR'],
    ['12,50 €', 12.5, 'EUR'],
    ['£1,299.50', 1299.5, 'GBP'],
    ['350', 350, ''],
  ])('%s', (text, amount, currency) => {
    expect(parsePrice(text)).toEqual({ amount, currency });
  });
  it('rejects nothing or zero', () => {
    expect(parsePrice(null)).toBeNull();
    expect(parsePrice('free')).toBeNull();
    expect(parsePrice('0 AED')).toBeNull();
  });
});

describe('wardrobeInsights', () => {
  const closet = () => [
    garment({ id: 'tee', category: 'top', subcategory: 'tshirt', primaryColor: 'white', price: '50 AED', timesWorn: 25, lastWornAt: daysAgo(2), createdAt: daysAgo(400) }),
    garment({ id: 'tee2', category: 'top', subcategory: 'tshirt', primaryColor: 'white', price: '60 AED', timesWorn: 1, lastWornAt: daysAgo(200), createdAt: daysAgo(300) }),
    garment({ id: 'coat', category: 'outerwear', subcategory: 'coat', primaryColor: 'camel', price: '900 AED', timesWorn: 3, lastWornAt: daysAgo(30), createdAt: daysAgo(300) }),
    garment({ id: 'jeans', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim', price: '$80', timesWorn: 10, lastWornAt: daysAgo(5), createdAt: daysAgo(300) }),
    garment({ id: 'sneakers', category: 'shoes', subcategory: 'sneakers', primaryColor: 'white', timesWorn: 0, lastWornAt: null, createdAt: daysAgo(10) }),
    garment({ id: 'neon', category: 'top', subcategory: 'blouse', primaryColor: 'red', pattern: 'animal', timesWorn: 0, lastWornAt: null, createdAt: daysAgo(150) }),
  ];

  it('works out cost per wear in the main currency, best value first', () => {
    const r = wardrobeInsights(closet(), NOW);
    expect(r.currency).toBe('AED');
    expect(r.priced).toBe(4);
    expect(r.totalValue).toBe(1010);
    expect(r.costPerWear.map((x) => x.id)).toEqual(['tee', 'tee2', 'coat']);
    expect(r.costPerWear[0].perWear).toBe(2);
  });

  it('lists pieces not worn for 90 days, oldest first; new pieces are not counted', () => {
    const r = wardrobeInsights(closet(), NOW);
    expect(r.unworn.map((u) => u.id)).toEqual(['tee2', 'neon']);
    expect(r.unworn.every((u) => u.days >= UNWORN_DAYS)).toBe(true);
  });

  it('suggests passing on an unworn near-copy of a piece that is worn', () => {
    const r = wardrobeInsights(closet(), NOW);
    expect(r.declutter).toContainEqual({ id: 'tee2', reason: 'duplicate', otherId: 'tee' });
  });

  it('counts colours and categories', () => {
    const r = wardrobeInsights(closet(), NOW);
    expect(r.colors[0]).toEqual({ key: 'white', count: 3, share: 0.5 });
    expect(r.categories.find((c) => c.key === 'top')?.count).toBe(3);
  });

  it('handles an empty closet', () => {
    const r = wardrobeInsights([], NOW);
    expect(r).toMatchObject({ total: 0, priced: 0, currency: '', totalValue: 0, costPerWear: [], unworn: [], declutter: [] });
  });
});

describe('formatAmount', () => {
  it('rounds big amounts and keeps cents on small ones', () => {
    expect(formatAmount(1299.5)).toBe('1,300');
    expect(formatAmount(2.456)).toBe('2.46');
  });
});
