import { effective, evaluateOutfit, generateOutfits, hardClash, swapOptions } from '../engine';
import { hardFabricClash, materialFor, materialOf, MATERIAL_BY_ID as M } from '../material';
import { applyRerank } from '../rerank';
import { parseStylistResponse } from '../stylist';
import { garment } from './helpers';

describe('fabric knowledge', () => {
  it('knows fur, shearling, down and the other new fabrics', () => {
    expect(materialOf('Faux fur')?.id).toBe('fur');
    expect(materialOf('فرو')?.id).toBe('fur');
    expect(materialOf('100% polyester faux shearling')?.id).toBe('shearling');
    expect(materialOf('crochet')?.id).toBe('crochet');
    expect(materialOf('straw')?.id).toBe('raffia');
  });
  it('reads the fabric from the name or type when the material is empty', () => {
    expect(materialFor({ name: 'Cropped faux fur jacket' })?.id).toBe('fur');
    expect(materialFor({ name: 'Linen-blend trousers' })?.id).toBe('linen');
    expect(materialFor({ subcategory: 'puffer' })?.id).toBe('down');
    expect(materialFor({ subcategory: 'jeans' })?.id).toBe('denim');
    expect(materialFor({ material: 'cotton', name: 'Fur-look tee' })?.id).toBe('cotton'); // the material field wins
  });
  it('does not misread everyday words', () => {
    expect(materialFor({ name: 'Striped button-down shirt' })).toBeNull();
    expect(materialFor({ name: 'Padded-shoulder blazer' })).toBeNull();
    expect(materialFor({ name: 'Cable-knit sweater' })?.id).toBe('knit');
  });
});

describe('hard fabric clashes', () => {
  it('never pairs a summer-only fabric with a winter-only one', () => {
    expect(hardFabricClash(M.linen, M.fur)).toBe('season');
    expect(hardFabricClash(M.crochet, M.shearling)).toBe('season');
    expect(hardFabricClash(M.raffia, M.tweed)).toBe('season');
    expect(hardFabricClash(M.linen, M.corduroy)).toBe('season');
    expect(hardFabricClash(M.satin, M.fleece)).toBe('register');
    expect(hardFabricClash(M.fur, M.down)).toBe('register');
  });
  it('allows the classic mixes', () => {
    expect(hardFabricClash(M.fur, M.denim)).toBeNull();
    expect(hardFabricClash(M.fur, M.silk)).toBeNull();
    expect(hardFabricClash(M.linen, M.cotton)).toBeNull();
    expect(hardFabricClash(M.silk, M.wool)).toBeNull();
  });

  const closet = [
    garment({ id: 'linenTop', category: 'top', subcategory: 'shirt', primaryColor: 'white', material: 'linen' }),
    garment({ id: 'linenPants', category: 'bottom', subcategory: 'trousers', primaryColor: 'beige', material: 'linen' }),
    garment({ id: 'jeans', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim' }),
    garment({ id: 'furTop', category: 'top', subcategory: 'sweater', primaryColor: 'ivory', name: 'Faux fur knit top' }),
    garment({ id: 'furCoat', category: 'outerwear', subcategory: 'coat', primaryColor: 'camel', name: 'Faux fur coat' }),
    garment({ id: 'woolCoat', category: 'outerwear', subcategory: 'coat', primaryColor: 'navy', material: 'wool' }),
    garment({ id: 'furBoots', category: 'shoes', subcategory: 'boots', primaryColor: 'brown', name: 'Shearling boots' }),
    garment({ id: 'loafers', category: 'shoes', subcategory: 'loafers', primaryColor: 'black', material: 'leather' }),
    garment({ id: 'straw', category: 'accessory', subcategory: 'bag', primaryColor: 'beige', name: 'Straw tote' }),
  ];
  const byId = new Map(closet.map((g) => [g.id, effective(g)]));
  const wearsBoth = (items: Record<string, string | undefined>, a: string, b: string) => Object.values(items).includes(a) && Object.values(items).includes(b);

  it('the engine never puts linen with fur, in any weather or occasion', () => {
    for (const weather of [undefined, 'cold', 'cool', 'mild'] as const) {
      const r = generateOutfits(closet, { maxOutfits: 50, weather });
      for (const o of r.outfits) {
        const pieces = Object.values(o.items).map((id) => byId.get(id!)!);
        for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) expect(hardClash(pieces[i], pieces[j])).toBe(false);
        expect(wearsBoth(o.items, 'linenPants', 'furCoat')).toBe(false);
        expect(wearsBoth(o.items, 'linenTop', 'furBoots')).toBe(false);
      }
    }
  });

  it('even when the linen piece is the anchor', () => {
    const r = generateOutfits(closet, { maxOutfits: 50, anchorId: 'linenPants', weather: 'cool' });
    for (const o of r.outfits) {
      expect(o.items.top).not.toBe('furTop');
      expect(o.items.outerwear).not.toBe('furCoat');
      expect(o.items.shoes).not.toBe('furBoots');
    }
  });

  it('swap never offers a clashing piece, and a hand-made clash gets a warning', () => {
    expect(swapOptions(closet, {}, { top: 'linenTop', bottom: 'jeans', shoes: 'loafers' }, 'outerwear')).not.toContain('furCoat');
    expect(evaluateOutfit(closet, {}, { top: 'linenTop', bottom: 'jeans', outerwear: 'furCoat' }).warnings).toContain('fabricClash');
    expect(evaluateOutfit(closet, {}, { top: 'furTop', bottom: 'jeans', shoes: 'loafers' }).warnings).toEqual([]);
  });
});

describe('AI stylist veto and hair', () => {
  it('reads clash and hair, and hides vetoed looks while others remain', () => {
    const r = parseStylistResponse(
      { ranking: [{ id: 'o1', note: 'Great', clash: false, hair: 'sleek low bun' }, { id: 'o2', note: 'Linen with fur', clash: true, hair: 'waves' }] },
      { o1: 'k1', o2: 'k2' },
    );
    expect(r.rejected).toEqual(['k2']);
    expect(r.hair).toEqual({ k1: 'sleek low bun', k2: 'waves' });
    const looks = ['k1', 'k2'].map((key) => ({ key, items: {}, score: 1, complete: true, missing: [], reasons: [], warnings: [] }));
    const out = applyRerank(looks, r, new Set());
    expect(out.map((o) => o.key)).toEqual(['k1']);
    expect(out[0].modelHair).toBe('sleek low bun');
    // If the model vetoes everything, nothing is hidden.
    expect(applyRerank(looks, { ...r, rejected: ['k1', 'k2'] }, new Set())).toHaveLength(2);
  });
});
