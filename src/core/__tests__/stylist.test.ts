import { generateOutfits } from '../engine';
import { applyRerank } from '../rerank';
import { buildStylistRequest, describeForStylist, parseStylistResponse, STYLIST_MAX } from '../stylist';
import { garment } from './helpers';

const closet = [
  garment({ id: 'shirt', category: 'top', subcategory: 'shirt', primaryColor: 'lightBlue', pattern: 'stripes', material: 'cotton', name: 'Striped button-down shirt' }),
  garment({ id: 'tee', category: 'top', subcategory: 'tshirt', primaryColor: 'white' }),
  garment({ id: 'jeans', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim', material: 'denim' }),
  garment({ id: 'trousers', category: 'bottom', subcategory: 'trousers', primaryColor: 'charcoal', material: 'wool', shape: 'high waist, pleated, wide leg' }),
  garment({ id: 'loafers', category: 'shoes', subcategory: 'loafers', primaryColor: 'black' }),
];
const today = '2026-11-10T00:00:00.000Z';

describe('AI stylist mapping', () => {
  it('describes pieces as plain tags', () => {
    expect(describeForStylist('top', closet[0])).toBe('top: Striped button-down shirt — light blue, cotton, stripes');
    expect(describeForStylist('bottom', closet[3])).toBe('bottom: trousers — charcoal, wool, high waist, pleated, wide leg');
  });

  it('sends short ids and tags only, never closet ids', () => {
    const { outfits } = generateOutfits(closet, { maxOutfits: 10, today });
    const { payload, keyById } = buildStylistRequest(outfits, closet, { occasion: 'work' }, 'en');
    expect(payload.outfits.length).toBe(outfits.length);
    expect(payload.outfits.length).toBeLessThanOrEqual(STYLIST_MAX);
    expect(payload.occasion).toBe('work');
    expect(Object.keys(keyById)[0]).toBe('o1');
    expect(JSON.stringify(payload)).not.toMatch(/"(shirt|tee|jeans|trousers|loafers)"/);
  });

  it('accepts only ids it sent, once each, and reorders the engine looks', () => {
    const { outfits } = generateOutfits(closet, { maxOutfits: 10, today });
    const { keyById } = buildStylistRequest(outfits, closet, {}, 'en');
    const last = `o${outfits.length}`;
    const rr = parseStylistResponse({ ranking: [{ id: last, note: '  Great   balance. ' }, { id: 'o99', note: 'invented' }, { id: last, note: 'dup' }, { id: 'o1' }, 'junk'] }, keyById);
    expect(rr.order).toEqual([keyById[last], keyById.o1]);
    expect(rr.explanations).toEqual({ [keyById[last]]: 'Great balance.' });
    const ordered = applyRerank(outfits, rr, new Set(closet.map((g) => g.id)));
    expect(ordered[0].key).toBe(keyById[last]);
    expect(ordered[0].modelExplanation).toBe('Great balance.');
    expect(ordered).toHaveLength(outfits.length);
  });

  it('survives junk', () => {
    expect(parseStylistResponse(null, {})).toEqual({ order: [], explanations: {}, rejected: [], hair: {} });
  });
});
