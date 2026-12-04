import { canRemove, changesSince, fromItems, hasChanges, MAX_ACCESSORIES, takeOff, toItems, wear } from '../wear';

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
    expect(toItems(list)).toEqual({ items: { top: 'shirt', accessory: 'belt' }, extras: ['cap', 'bag'] });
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
