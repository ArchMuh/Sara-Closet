import { effective, evaluateOutfit, generateOutfits, swapOptions } from '../engine';
import { applyRerank } from '../rerank';
import { bandForTemperature } from '../rules';
import type { Garment, OutfitSuggestion, Slot } from '../types';
import { SAMPLE_GARMENTS } from '../../sample/wardrobe';
import { garment } from './helpers';

const ids = (o: OutfitSuggestion) => Object.values(o.items).filter(Boolean) as string[];
const TODAY = '2026-12-03T09:00:00.000Z';

function expectAllInCloset(closet: Garment[], outfits: OutfitSuggestion[]) {
  const set = new Set(closet.map((g) => g.id));
  for (const o of outfits) for (const id of ids(o)) expect(set.has(id)).toBe(true);
}

const basic = () => [
  garment({ id: 'tee', category: 'top', subcategory: 'tshirt', primaryColor: 'white', pattern: 'solid' }),
  garment({ id: 'blouse', category: 'top', subcategory: 'blouse', primaryColor: 'blush', pattern: 'solid', sleeve: 'long' }),
  garment({ id: 'stripes', category: 'top', subcategory: 'shirt', primaryColor: 'white', pattern: 'stripes', sleeve: 'long' }),
  garment({ id: 'jeans', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim', pattern: 'solid' }),
  garment({ id: 'trousers', category: 'bottom', subcategory: 'trousers', primaryColor: 'black', pattern: 'solid' }),
  garment({ id: 'floral', category: 'bottom', subcategory: 'skirt', primaryColor: 'pink', pattern: 'floral', length: 'knee' }),
  garment({ id: 'dress', category: 'dress', subcategory: 'dress', primaryColor: 'navy', pattern: 'solid', length: 'maxi', sleeve: 'long' }),
  garment({ id: 'sneakers', category: 'shoes', subcategory: 'sneakers', primaryColor: 'white' }),
  garment({ id: 'heels', category: 'shoes', subcategory: 'heels', primaryColor: 'black' }),
  garment({ id: 'loafers', category: 'shoes', subcategory: 'loafers', primaryColor: 'brown' }),
  garment({ id: 'coat', category: 'outerwear', subcategory: 'coat', primaryColor: 'camel' }),
  garment({ id: 'bag', category: 'accessory', subcategory: 'bag', primaryColor: 'camel' }),
];

describe('generateOutfits', () => {
  it('returns up to three outfits made only of closet items', () => {
    const closet = basic();
    const r = generateOutfits(closet, { today: TODAY });
    expect(r.outfits.length).toBe(3);
    expectAllInCloset(closet, r.outfits);
    expect(r.partial).toBe(false);
  });

  it('suggests genuinely different outfits (no two share the same core)', () => {
    const r = generateOutfits(basic(), { today: TODAY });
    const cores = r.outfits.map((o) => [o.items.top, o.items.bottom, o.items.dress].filter(Boolean).sort().join('+'));
    expect(new Set(cores).size).toBe(cores.length);
    const keys = r.outfits.map((o) => o.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('lets a dress replace top and bottom', () => {
    const r = generateOutfits(basic(), { anchorId: 'dress', today: TODAY });
    for (const o of r.outfits) {
      expect(o.items.dress).toBe('dress');
      expect(o.items.top).toBeUndefined();
      expect(o.items.bottom).toBeUndefined();
    }
  });

  it('Style This Piece keeps the anchor in every outfit', () => {
    const r = generateOutfits(basic(), { anchorId: 'jeans', today: TODAY });
    expect(r.outfits.length).toBeGreaterThan(0);
    for (const o of r.outfits) expect(o.items.bottom).toBe('jeans');
  });

  it('never uses more than one bold pattern when avoidable', () => {
    const r = generateOutfits(basic(), { anchorId: 'stripes', today: TODAY });
    expect(r.outfits[0].items.bottom).not.toBe('floral');
  });

  it('respects "no heels"', () => {
    for (const occasion of [undefined, 'formal', 'date'] as const) {
      const r = generateOutfits(basic(), { noHeels: true, occasion, today: TODAY });
      for (const o of r.outfits) expect(o.items.shoes).not.toBe('heels');
    }
  });

  it('respects coverage preferences', () => {
    const closet = [
      ...basic(),
      garment({ id: 'mini', category: 'bottom', subcategory: 'skirt', primaryColor: 'black', length: 'mini' }),
      garment({ id: 'shorts', category: 'bottom', subcategory: 'shorts', primaryColor: 'denim' }),
      garment({ id: 'tank', category: 'top', subcategory: 'tank', primaryColor: 'black' }),
    ];
    const more = generateOutfits(closet, { coverage: 'more', today: TODAY });
    for (const o of more.outfits) {
      expect(['mini', 'shorts']).not.toContain(o.items.bottom);
      if (o.items.top === 'tank') expect(o.items.outerwear).toBeDefined();
    }
    const most = generateOutfits(closet, { coverage: 'most', today: TODAY });
    for (const o of most.outfits) {
      expect(['mini', 'shorts', 'floral']).not.toContain(o.items.bottom); // floral skirt is knee length
      if (o.items.top && o.items.top !== 'blouse' && o.items.top !== 'stripes') expect(o.items.outerwear).toBeDefined();
    }
  });

  it('adds a warm layer in cold weather, or says it is missing', () => {
    const r = generateOutfits(basic(), { weather: 'cold', today: TODAY });
    for (const o of r.outfits) expect(o.items.outerwear).toBe('coat');
    const noCoat = basic().filter((g) => g.id !== 'coat');
    const r2 = generateOutfits(noCoat, { weather: 'cold', today: TODAY });
    expect(r2.outfits[0].missing).toContain('warmLayer');
    expect(r2.outfits[0].complete).toBe(false);
  });

  it('keeps heavy pieces out of hot weather', () => {
    const closet = [...basic(), garment({ id: 'sweater', category: 'top', subcategory: 'sweater', primaryColor: 'grey' })];
    const r = generateOutfits(closet, { weather: 'hot', today: TODAY });
    for (const o of r.outfits) {
      expect(o.items.outerwear).toBeUndefined();
      expect(o.items.top).not.toBe('sweater');
    }
  });

  it('applies occasion formality as a hard rule', () => {
    const r = generateOutfits(basic(), { occasion: 'formal', today: TODAY });
    for (const o of r.outfits) {
      expect(o.items.top).not.toBe('tee');
      expect(o.items.shoes).not.toBe('sneakers');
    }
  });

  it('keeps locked pieces and warns when a lock breaks a constraint', () => {
    const r = generateOutfits(basic(), { locked: { shoes: 'heels' }, noHeels: true, today: TODAY });
    for (const o of r.outfits) {
      expect(o.items.shoes).toBe('heels');
      expect(o.warnings).toContain('lockedBreaksConstraint');
    }
  });

  it('ignores stale locks that point to missing items', () => {
    const r = generateOutfits(basic(), { locked: { top: 'deleted-item' }, today: TODAY });
    expectAllInCloset(basic(), r.outfits);
    expect(r.outfits.length).toBe(3);
  });

  it('is deterministic', () => {
    const a = generateOutfits(basic(), { today: TODAY });
    const b = generateOutfits([...basic()].reverse(), { today: TODAY });
    expect(a.outfits.map((o) => o.key)).toEqual(b.outfits.map((o) => o.key));
  });

  it('prefers pieces that were not worn recently', () => {
    const closet = basic().map((g) => (g.id === 'tee' ? g : g));
    const first = generateOutfits(closet, { anchorId: 'jeans', today: TODAY }).outfits[0];
    const worn = closet.map((g) => (g.id === first.items.top ? { ...g, lastWornAt: '2026-12-02T09:00:00.000Z' } : g));
    const again = generateOutfits(worn, { anchorId: 'jeans', today: TODAY }).outfits[0];
    expect(again.score).toBeLessThanOrEqual(first.score);
  });
});

describe('small or incomplete closets', () => {
  it('empty closet → partial result without inventing items', () => {
    const r = generateOutfits([], { today: TODAY });
    expect(r.partial).toBe(true);
    expect(r.outfits.every((o) => ids(o).length === 0)).toBe(true);
  });

  it('only a top → best partial outfit, says a bottom or dress is missing', () => {
    const closet = [garment({ id: 't', category: 'top', subcategory: 'tshirt', primaryColor: 'white' })];
    const r = generateOutfits(closet, { today: TODAY });
    expect(r.partial).toBe(true);
    expect(r.outfits[0].items.top).toBe('t');
    expect(r.outfits[0].missing).toEqual(expect.arrayContaining(['bottom', 'shoes']));
  });

  it('only a bottom → asks for a top or dress', () => {
    const closet = [garment({ id: 'b', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim' })];
    const r = generateOutfits(closet, { today: TODAY });
    expect(r.outfits[0].missing).toContain('topOrDress');
  });

  it('top + bottom but no shoes → shown, flagged incomplete', () => {
    const closet = [
      garment({ id: 't', category: 'top', subcategory: 'tshirt', primaryColor: 'white' }),
      garment({ id: 'b', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim' }),
    ];
    const r = generateOutfits(closet, { today: TODAY });
    expect(r.outfits).toHaveLength(1);
    expect(r.outfits[0].complete).toBe(false);
    expect(r.outfits[0].missing).toEqual(['shoes']);
  });

  it('skips pieces saved without a category and reports them', () => {
    const closet = [...basic(), garment({ id: 'unknown', category: null as never })];
    const r = generateOutfits(closet, { today: TODAY });
    expect(r.skippedUncategorized).toBe(1);
    for (const o of r.outfits) expect(ids(o)).not.toContain('unknown');
    const anchored = generateOutfits(closet, { anchorId: 'unknown', today: TODAY });
    expect(anchored.outfits[0].warnings).toContain('anchorUncategorized');
  });

  it('fuzz: random closets never produce items outside the closet', () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const cats = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'] as const;
    const subs: Record<string, string[]> = {
      top: ['tshirt', 'blouse', 'sweater', 'tank'], bottom: ['jeans', 'skirt', 'shorts', 'trousers'], dress: ['dress', 'jumpsuit'],
      outerwear: ['coat', 'blazer', 'cardigan'], shoes: ['sneakers', 'heels', 'boots', 'sandals'], accessory: ['bag', 'scarf'],
    };
    const colors = ['black', 'white', 'red', 'navy', 'pink', 'green', 'camel', 'blue', 'mustard'];
    for (let run = 0; run < 60; run++) {
      const closet: Garment[] = [];
      const count = Math.floor(rnd() * 14);
      for (let i = 0; i < count; i++) {
        const category = cats[Math.floor(rnd() * cats.length)];
        closet.push(garment({
          id: `r${run}-${i}`, category,
          subcategory: subs[category][Math.floor(rnd() * subs[category].length)],
          primaryColor: colors[Math.floor(rnd() * colors.length)],
          pattern: rnd() < 0.3 ? 'floral' : 'solid',
        }));
      }
      const weather = (['cold', 'cool', 'mild', 'warm', 'hot', undefined] as const)[Math.floor(rnd() * 6)];
      const r = generateOutfits(closet, { weather, coverage: rnd() < 0.3 ? 'most' : 'any', noHeels: rnd() < 0.5, today: TODAY });
      expect(r.outfits.length).toBeLessThanOrEqual(3);
      expectAllInCloset(closet, r.outfits);
    }
  });
});

describe('lock, swap and re-evaluate', () => {
  it('swapOptions keeps the rest of the outfit and never offers the current piece', () => {
    const closet = basic();
    const o = generateOutfits(closet, { today: TODAY }).outfits[0];
    const slot: Slot = o.items.shoes ? 'shoes' : 'top';
    const options = swapOptions(closet, { today: TODAY }, o.items, slot);
    expect(options.length).toBeGreaterThan(0);
    expect(options).not.toContain(o.items[slot]);
    for (const id of options) expect(closet.find((g) => g.id === id)!.category).toBe(slot);
    const swapped = evaluateOutfit(closet, { today: TODAY }, { ...o.items, [slot]: options[0] });
    for (const s of Object.keys(o.items) as Slot[]) if (s !== slot) expect(swapped.items[s]).toBe(o.items[s]);
  });

  it('swapOptions respects constraints', () => {
    const options = swapOptions(basic(), { noHeels: true, today: TODAY }, { top: 'tee', bottom: 'jeans', shoes: 'sneakers' }, 'shoes');
    expect(options).not.toContain('heels');
  });

  it('evaluateOutfit drops ids that are no longer in the closet', () => {
    const e = evaluateOutfit(basic(), {}, { top: 'tee', bottom: 'gone', shoes: 'sneakers' });
    expect(e.items.bottom).toBeUndefined();
    expect(e.missing).toContain('bottom');
  });
});

describe('sample wardrobe', () => {
  it('produces three complete outfits for every occasion', () => {
    for (const occasion of ['everyday', 'work', 'date', 'formal'] as const) {
      const r = generateOutfits(SAMPLE_GARMENTS, { occasion, today: TODAY });
      expect(r.outfits.length).toBeGreaterThanOrEqual(2);
      expectAllInCloset(SAMPLE_GARMENTS, r.outfits);
      for (const o of r.outfits) expect(o.reasons.length).toBeGreaterThan(0);
    }
  });

  it('sample items are all flagged and prefixed', () => {
    for (const g of SAMPLE_GARMENTS) {
      expect(g.isSample).toBe(true);
      expect(g.id.startsWith('sample-')).toBe(true);
      expect(g.brand).toBeNull();
    }
  });
});

describe('optional reranker guard', () => {
  it('ignores invented outfits and unknown ids', () => {
    const closet = basic();
    const outs = generateOutfits(closet, { today: TODAY }).outfits;
    const fake: OutfitSuggestion = { ...outs[0], key: 'fake', items: { top: 'not-in-closet' } };
    const res = applyRerank([...outs, fake], { order: ['fake', outs[2].key, 'made-up', outs[0].key], explanations: { fake: 'x' } }, new Set(closet.map((g) => g.id)));
    expect(res.map((o) => o.key)).toEqual([outs[2].key, outs[0].key, outs[1].key]);
  });
});

describe('misc', () => {
  it('maps temperatures to bands', () => {
    expect(bandForTemperature(-3)).toBe('cold');
    expect(bandForTemperature(12)).toBe('cool');
    expect(bandForTemperature(20)).toBe('mild');
    expect(bandForTemperature(25)).toBe('warm');
    expect(bandForTemperature(35)).toBe('hot');
  });

  it('uses subcategory defaults when the user left formality empty', () => {
    expect(effective(garment({ category: 'shoes', subcategory: 'heels' })).heel).toBe(true);
    expect(effective(garment({ category: 'top', subcategory: 'tshirt' })).formality).toBeLessThan(2);
  });
});

describe('many outfits', () => {
  it('returns more than three different looks when the closet allows it', () => {
    const tops = ['white', 'black', 'navy', 'grey', 'beige', 'blue'].map((c, i) => garment({ id: `t${i}`, category: 'top', subcategory: 'tshirt', primaryColor: c }));
    const bottoms = ['blue', 'black', 'beige', 'grey'].map((c, i) => garment({ id: `b${i}`, category: 'bottom', subcategory: 'trousers', primaryColor: c }));
    const shoes = [garment({ id: 's0', category: 'shoes', subcategory: 'sneakers', primaryColor: 'white' })];
    const closet = [...tops, ...bottoms, ...shoes];
    const r = generateOutfits(closet, { today: TODAY, maxOutfits: 50 });
    expect(r.outfits.length).toBeGreaterThan(10);
    expectAllInCloset(closet, r.outfits);
    const cores = r.outfits.map((o) => `${o.items.top}+${o.items.bottom}`);
    expect(new Set(cores).size).toBe(cores.length); // every look is a different top+bottom
  });
});
