import { effective, generateOutfits, pairScore } from '../engine';
import { materialCompat, materialOf, MATERIAL_BY_ID as M } from '../material';
import { matchLook } from '../looks';
import { garment } from './helpers';

describe('materialOf', () => {
  it('reads ids, words and other languages', () => {
    expect(materialOf('linen')?.id).toBe('linen');
    expect(materialOf('Washed Linen')?.id).toBe('linen');
    expect(materialOf('100% COTTON')?.id).toBe('cotton');
    expect(materialOf('soie')?.id).toBe('silk');
    expect(materialOf('حرير طبيعي')?.id).toBe('silk');
    expect(materialOf('blue jeans')?.id).toBe('denim');
    expect(materialOf('')).toBeNull();
    expect(materialOf('mystery blend')).toBeNull();
  });

  it('picks the largest share in a composition', () => {
    expect(materialOf('30% silk 70% cotton')?.id).toBe('cotton');
    expect(materialOf('55% linen, 45% cotton')?.id).toBe('linen');
    expect(materialOf('cotton 45%, linen 55%')?.id).toBe('linen');
  });

  it('does not match fabric words inside other words', () => {
    expect(materialOf('linen')?.id).toBe('linen'); // not French "lin"
    expect(materialOf('discord')).toBeNull();
  });
});

describe('materialCompat', () => {
  it('rewards classic pairings and texture contrast', () => {
    expect(materialCompat(M.silk, M.denim)).toBeGreaterThan(0.85);
    expect(materialCompat(M.cashmere, M.leather)).toBeGreaterThan(0.85);
    expect(materialCompat(M.cotton, M.linen)).toBeGreaterThan(0.85);
  });
  it('penalises season and register clashes and double rugged fabrics', () => {
    expect(materialCompat(M.linen, M.tweed)).toBeLessThan(0.5);
    expect(materialCompat(M.satin, M.fleece)).toBeLessThan(0.5);
    expect(materialCompat(M.denim, M.denim)).toBeLessThan(0.5);
    expect(materialCompat(M.leather, M.leather)).toBeLessThan(0.5);
  });
  it('allows a heavy layer over a light piece', () => {
    expect(materialCompat(M.silk, M.wool, true)).toBeGreaterThanOrEqual(0.7);
    expect(materialCompat(M.cotton, M.wool, true)).toBeGreaterThanOrEqual(0.7);
  });
  it('never pairs linen with wool, not even as a coat', () => {
    expect(materialCompat(M.linen, M.wool)).toBeLessThanOrEqual(0.4);
    expect(materialCompat(M.linen, M.wool, true)).toBeLessThanOrEqual(0.4);
  });
});

describe('outfit engine with fabrics', () => {
  it('unknown fabrics leave scores unchanged', () => {
    const a = effective(garment({ category: 'top', subcategory: 'shirt', primaryColor: 'white' }));
    const b = effective(garment({ category: 'bottom', subcategory: 'trousers', primaryColor: 'navy' }));
    const a2 = effective(garment({ category: 'top', subcategory: 'shirt', primaryColor: 'white', material: 'linen' }));
    expect(pairScore(a, b)).toBeCloseTo(pairScore(a2, b));
  });

  it('fabric adjusts warmth and formality', () => {
    const wool = effective(garment({ category: 'bottom', subcategory: 'trousers', material: 'wool' }));
    const linen = effective(garment({ category: 'bottom', subcategory: 'trousers', material: 'linen' }));
    expect(linen.warmth).toBeLessThan(wool.warmth);
    const silk = effective(garment({ category: 'top', subcategory: 'blouse', material: 'silk' }));
    const jersey = effective(garment({ category: 'top', subcategory: 'blouse', material: 'jersey' }));
    expect(silk.formality).toBeGreaterThan(jersey.formality);
    // A formality the user set wins.
    expect(effective(garment({ category: 'top', subcategory: 'blouse', material: 'silk', formality: 2 })).formality).toBe(2);
  });

  it('prefers linen over tweed with a linen shirt, all else equal', () => {
    const shirt = garment({ id: 'shirt', category: 'top', subcategory: 'shirt', primaryColor: 'white', material: 'linen' });
    const linenT = garment({ id: 'linenT', category: 'bottom', subcategory: 'trousers', primaryColor: 'beige', material: 'linen' });
    const tweedT = garment({ id: 'tweedT', category: 'bottom', subcategory: 'trousers', primaryColor: 'beige', material: 'tweed' });
    const shoes = garment({ id: 'shoes', category: 'shoes', subcategory: 'loafers', primaryColor: 'brown' });
    const r = generateOutfits([shirt, linenT, tweedT, shoes], { maxOutfits: 2, today: '2026-11-10T00:00:00.000Z' });
    expect(r.outfits[0].items.bottom).toBe('linenT');
  });

  it('prefers breathable fabrics in hot weather and explains it', () => {
    const tee = garment({ id: 'tee', category: 'top', subcategory: 'tshirt', primaryColor: 'white', material: 'cotton' });
    const linenS = garment({ id: 'linenS', category: 'bottom', subcategory: 'skirt', primaryColor: 'beige', material: 'linen' });
    const velvetS = garment({ id: 'velvetS', category: 'bottom', subcategory: 'skirt', primaryColor: 'beige', material: 'velvet' });
    const sandals = garment({ id: 'sandals', category: 'shoes', subcategory: 'sandals', primaryColor: 'brown' });
    const r = generateOutfits([tee, linenS, velvetS, sandals], { weather: 'hot', maxOutfits: 2, today: '2026-11-10T00:00:00.000Z' });
    expect(r.outfits[0].items.bottom).toBe('linenS');
    expect(r.outfits[0].reasons.some((x) => x.code === 'fabricWeather' || x.code === 'fabricPair')).toBe(true);
  });

  it('explains a classic fabric pairing', () => {
    const blouse = garment({ id: 'blouse', category: 'top', subcategory: 'blouse', primaryColor: 'cream', material: 'silk' });
    const jeans = garment({ id: 'jeans', category: 'bottom', subcategory: 'jeans', primaryColor: 'blue', material: 'denim' });
    const flats = garment({ id: 'flats', category: 'shoes', subcategory: 'flats', primaryColor: 'black' });
    const r = generateOutfits([blouse, jeans, flats], { today: '2026-11-10T00:00:00.000Z' });
    expect(r.outfits[0].reasons.find((x) => x.code === 'fabricPair')?.params).toMatchObject({ fa: expect.any(String), fb: expect.any(String) });
  });
});

describe('fabric clashes and look formulas', () => {
  const today = '2026-11-10T00:00:00.000Z';
  it('drops linen + wool when anything else works', () => {
    const shirt = garment({ id: 'shirt', category: 'top', subcategory: 'shirt', primaryColor: 'white', material: 'linen' });
    const woolT = garment({ id: 'woolT', category: 'bottom', subcategory: 'trousers', primaryColor: 'navy', material: 'wool' });
    const cottonT = garment({ id: 'cottonT', category: 'bottom', subcategory: 'trousers', primaryColor: 'grey', material: 'cotton' });
    const shoes = garment({ id: 'shoes', category: 'shoes', subcategory: 'loafers', primaryColor: 'brown' });
    const r = generateOutfits([shirt, woolT, cottonT, shoes], { maxOutfits: 2, today });
    expect(r.outfits[0].items.bottom).toBe('cottonT');
    const clash = r.outfits.find((o) => o.items.bottom === 'woolT');
    if (clash) expect(clash.score).toBeLessThan(r.outfits[0].score - 10);
  });
  it('recognises a proven formula and explains it', () => {
    const tee = garment({ id: 'tee', category: 'top', subcategory: 'tshirt', primaryColor: 'white' });
    const jeans = garment({ id: 'jeans', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim', material: 'denim' });
    const jacket = garment({ id: 'jacket', category: 'outerwear', subcategory: 'jacket', primaryColor: 'black', material: 'leather' });
    const sneakers = garment({ id: 'sn', category: 'shoes', subcategory: 'sneakers', primaryColor: 'white' });
    expect(matchLook([tee, jeans, jacket, sneakers].map((g) => ({ g, materialId: g.material })))?.id).toBe('offDuty');
    const r = generateOutfits([tee, jeans, jacket, sneakers], { weather: 'cool', today });
    expect(r.outfits[0].reasons[0]).toMatchObject({ code: 'lookFormula', params: { look: 'offDuty' } });
  });
});
