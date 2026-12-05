import { addLayer, dressingSteps, canRemove, layerNeighbours, layerRank, MAX_TOPS, changesSince, fromItems, hasChanges, MAX_ACCESSORIES, takeOff, toItems, wear } from '../wear';

const base = fromItems({ top: 'shirt', bottom: 'trousers', shoes: 'loafers' });

describe('wear', () => {
  it('replaces the piece in the same slot', () => {
    const next = wear(base, 'bottom', 'chinos');
    expect(next.map((p) => p.id)).toEqual(['shirt', 'chinos', 'loafers']);
  });
  it('adds accessories together, up to the cap', () => {
    let list = wear(base, 'accessory', 'belt');
    list = wear(list, 'accessory', 'cap');
    expect(list.filter((p) => p.slot === 'accessory').map((p) => p.id)).toEqual(['belt', 'cap']);
    for (let i = 0; i < 5; i++) list = wear(list, 'accessory', `a${i}`);
    expect(list.filter((p) => p.slot === 'accessory')).toHaveLength(MAX_ACCESSORIES);
  });
  it('swaps one specific accessory', () => {
    const list = wear(wear(base, 'accessory', 'belt'), 'accessory', 'cap');
    expect(wear(list, 'accessory', 'hat', 'cap').map((p) => p.id)).toEqual(['shirt', 'trousers', 'loafers', 'belt', 'hat']);
  });
  it('a dress replaces top and bottom, and back', () => {
    const dress = wear(base, 'dress', 'dress1');
    expect(dress.map((p) => p.slot)).toEqual(['dress', 'shoes']);
    expect(wear(dress, 'top', 'tee').map((p) => p.slot)).toEqual(['top', 'shoes']);
  });
  it('only removable pieces come off', () => {
    const list = wear(base, 'accessory', 'belt');
    expect(takeOff(list, 'belt').map((p) => p.id)).toEqual(['shirt', 'trousers', 'loafers']);
    expect(takeOff(list, 'shirt')).toHaveLength(4);
    expect(canRemove({ slot: 'shoes', id: 'x' })).toBe(true);
    expect(canRemove({ slot: 'top', id: 'x' })).toBe(false);
  });
  it('round-trips extras through a saved look', () => {
    const list = fromItems({ top: 'shirt', accessory: 'belt' }, ['cap', 'belt', 'bag']);
    expect(list.map((p) => p.id)).toEqual(['shirt', 'belt', 'cap', 'bag']);
    expect(toItems(list)).toEqual({ items: { top: 'shirt', accessory: 'belt' }, extras: ['cap', 'bag'], layers: [] });
  });
});

describe('changesSince', () => {
  it('pairs replacements, additions and removals', () => {
    const now = takeOff(wear(wear(wear(base, 'bottom', 'chinos'), 'accessory', 'belt'), 'shoes', 'sneakers'), 'none');
    const c = changesSince(wear(base, 'accessory', 'cap'), now);
    expect(c.replace).toEqual([
      { slot: 'bottom', from: 'trousers', to: 'chinos' },
      { slot: 'shoes', from: 'loafers', to: 'sneakers' },
    ]);
    expect(c.add.map((p) => p.id)).toEqual(['belt']);
    expect(c.remove.map((p) => p.id)).toEqual(['cap']);
    expect(hasChanges(c)).toBe(true);
    expect(hasChanges(changesSince(base, base))).toBe(false);
  });
  it('a dress takes the place of the top', () => {
    const c = changesSince(base, wear(base, 'dress', 'd'));
    expect(c.replace).toEqual([{ slot: 'dress', from: 'shirt', to: 'd' }]);
    expect(c.remove.map((p) => p.id)).toEqual(['trousers']);
  });
});

describe('layered tops', () => {
  const sub: Record<string, string> = { shirt: 'shirt', sweater: 'sweater', polo: 'polo', tee: 'tshirt', hoodie: 'hoodie' };
  const rankOf = (id: string) => layerRank(sub[id]);
  it('puts a shirt under a sweater and a sweater over a polo', () => {
    const sweater = fromItems({ top: 'sweater', bottom: 'chinos' });
    expect(addLayer(sweater, 'shirt', rankOf).filter((p) => p.slot === 'top').map((p) => p.id)).toEqual(['shirt', 'sweater']);
    const polo = fromItems({ top: 'polo', bottom: 'chinos' });
    expect(addLayer(polo, 'sweater', rankOf).filter((p) => p.slot === 'top').map((p) => p.id)).toEqual(['polo', 'sweater']);
  });
  it('caps the layers, and a layer can be removed but not the last top', () => {
    let list = fromItems({ top: 'sweater', bottom: 'chinos' });
    list = addLayer(addLayer(list, 'shirt', rankOf), 'tee', rankOf);
    expect(list.filter((p) => p.slot === 'top').map((p) => p.id)).toEqual(['tee', 'shirt', 'sweater']);
    expect(addLayer(list, 'hoodie', rankOf)).toBe(list);
    expect(list.filter((p) => p.slot === 'top')).toHaveLength(MAX_TOPS);
    expect(layerNeighbours(list, 'shirt')).toEqual({ under: 'tee', over: 'sweater' });
    const one = takeOff(takeOff(list, 'tee'), 'shirt');
    expect(takeOff(one, 'sweater')).toEqual(one);
  });
  it('swaps one layer in place and saves layers separately', () => {
    const list = addLayer(fromItems({ top: 'sweater' }), 'shirt', rankOf);
    expect(wear(list, 'top', 'polo', 'shirt').filter((p) => p.slot === 'top').map((p) => p.id)).toEqual(['polo', 'sweater']);
    expect(toItems(list)).toEqual({ items: { top: 'shirt' }, extras: [], layers: ['sweater'] });
    expect(fromItems({ top: 'shirt' }, [], ['sweater']).map((p) => p.id)).toEqual(['shirt', 'sweater']);
    expect(changesSince(fromItems({ top: 'sweater' }), list).add).toEqual([{ slot: 'top', id: 'shirt' }]);
  });
});


describe('dressingSteps', () => {
  it('dresses innermost first, bottom before the coat, accessories last, with layer neighbours', () => {
    const list = fromItems({ outerwear: 'jacket', top: 'tee', bottom: 'trousers', shoes: 'boots', accessory: 'bag' }, ['belt'], ['shirt', 'cardigan']);
    const steps = dressingSteps(list);
    expect(steps.map((s) => s.id)).toEqual(['tee', 'shirt', 'cardigan', 'trousers', 'jacket', 'boots', 'bag', 'belt']);
    expect(steps.find((s) => s.id === 'shirt')).toMatchObject({ over: 'tee', under: 'cardigan' });
    expect(steps.find((s) => s.id === 'jacket')).toMatchObject({ over: 'cardigan', under: null });
    expect(steps.find((s) => s.id === 'tee')).toMatchObject({ over: null, under: 'shirt' });
  });
  it('handles a dress with a jacket', () => {
    const steps = dressingSteps(fromItems({ dress: 'dress', outerwear: 'blazer', shoes: 'heels' }));
    expect(steps.map((s) => s.id)).toEqual(['dress', 'blazer', 'heels']);
    expect(steps[1].over).toBe('dress');
  });
});
