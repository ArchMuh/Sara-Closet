import { CONSIDER, considerPiece, similarity } from '../consider';
import { colorDistance } from '../color';
import { garment } from './helpers';

const closet = () => [
  garment({ id: 'tee', category: 'top', subcategory: 'tshirt', primaryColor: 'white', pattern: 'solid' }),
  garment({ id: 'blouse', category: 'top', subcategory: 'blouse', primaryColor: 'blush', pattern: 'solid', sleeve: 'long' }),
  garment({ id: 'stripes', category: 'top', subcategory: 'shirt', primaryColor: 'white', pattern: 'stripes', sleeve: 'long' }),
  garment({ id: 'jeans', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim', pattern: 'solid' }),
  garment({ id: 'trousers', category: 'bottom', subcategory: 'trousers', primaryColor: 'black', pattern: 'solid' }),
  garment({ id: 'sneakers', category: 'shoes', subcategory: 'sneakers', primaryColor: 'white' }),
  garment({ id: 'heels', category: 'shoes', subcategory: 'heels', primaryColor: 'black' }),
  garment({ id: 'loafers', category: 'shoes', subcategory: 'loafers', primaryColor: 'brown' }),
  garment({ id: 'coat', category: 'outerwear', subcategory: 'coat', primaryColor: 'camel' }),
];

describe('colorDistance', () => {
  it('is zero for the same colour, small for close ones, null for unknown', () => {
    expect(colorDistance('navy', 'navy')).toBe(0);
    expect(colorDistance('black', 'white')!).toBeGreaterThan(80);
    expect(colorDistance('navy', null)).toBeNull();
  });
});

describe('similarity', () => {
  it('scores the same type and colour as nearly identical', () => {
    const a = garment({ category: 'top', subcategory: 'tshirt', primaryColor: 'white', pattern: 'solid' });
    const b = garment({ category: 'top', subcategory: 'tshirt', primaryColor: 'white', pattern: 'solid' });
    expect(similarity(a, b)).toBeGreaterThanOrEqual(CONSIDER.duplicate);
  });
  it('never matches across categories', () => {
    const a = garment({ category: 'top', primaryColor: 'white' });
    const b = garment({ category: 'shoes', primaryColor: 'white' });
    expect(similarity(a, b)).toBe(0);
  });
  it('keeps a different colour or pattern below the duplicate line', () => {
    const tee = garment({ category: 'top', subcategory: 'tshirt', primaryColor: 'white', pattern: 'solid' });
    expect(similarity(tee, garment({ category: 'top', subcategory: 'tshirt', primaryColor: 'red', pattern: 'solid' }))).toBeLessThan(CONSIDER.duplicate);
    expect(similarity(tee, garment({ category: 'top', subcategory: 'tshirt', primaryColor: 'white', pattern: 'stripes' }))).toBeLessThan(CONSIDER.duplicate);
  });
});

describe('considerPiece', () => {
  it('counts outfits the new piece makes, all using it and only closet pieces', () => {
    const c = closet();
    const skirt = garment({ id: 'new', category: 'bottom', subcategory: 'skirt', primaryColor: 'beige', pattern: 'solid', length: 'midi' });
    const r = considerPiece(c, skirt);
    expect(r.outfitCount).toBeGreaterThan(0);
    const ids = new Set([...c.map((g) => g.id), 'new']);
    for (const o of r.topOutfits) {
      expect(Object.values(o.items)).toContain('new');
      for (const id of Object.values(o.items)) expect(ids.has(id!)).toBe(true);
    }
    expect(r.pairsWith.length).toBeGreaterThan(0);
    expect(r.pairsWith).not.toContain('new');
    expect(r.topOutfits.length).toBeLessThanOrEqual(3);
  });

  it('flags a piece the user already owns', () => {
    const again = garment({ id: 'new', category: 'top', subcategory: 'tshirt', primaryColor: 'white', pattern: 'solid' });
    const r = considerPiece(closet(), again);
    expect(r.verdict).toBe('duplicate');
    expect(r.nearDuplicates[0].id).toBe('tee');
  });

  it('says "few" when nothing in the closet completes it', () => {
    const shoesOnly = [garment({ id: 'sneakers', category: 'shoes', subcategory: 'sneakers', primaryColor: 'white' })];
    const r = considerPiece(shoesOnly, garment({ id: 'new', category: 'top', subcategory: 'shirt', primaryColor: 'navy' }));
    expect(r.outfitCount).toBe(0);
    expect(r.verdict).toBe('few');
  });

  it('asks for a type when the piece has none', () => {
    const r = considerPiece(closet(), garment({ id: 'new', category: null }));
    expect(r.verdict).toBe('needsType');
    expect(r.outfitCount).toBe(0);
  });
});
