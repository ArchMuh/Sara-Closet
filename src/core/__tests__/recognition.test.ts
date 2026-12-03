import { analyzePixels, nearestNamedColor, type PixelImage } from '../color';
import { buildSuggestions, CONFIDENT } from '../suggestions';

function image(w: number, h: number, px: (x: number, y: number) => [number, number, number, number]): PixelImage {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = px(x, y);
      data.set([r, g, b, a], (y * w + x) * 4);
    }
  return { width: w, height: h, data };
}
const inShape = (x: number, y: number) => x > 14 && x < 50 && y > 10 && y < 58;

describe('color naming', () => {
  it('maps RGB to the nearest named colour', () => {
    expect(nearestNamedColor([20, 20, 22]).id).toBe('black');
    expect(nearestNamedColor([180, 30, 40]).id).toBe('red');
    expect(nearestNamedColor([30, 42, 70]).id).toBe('navy');
    expect(nearestNamedColor([75, 105, 140]).id).toBe('denim');
  });
});

describe('analyzePixels + buildSuggestions', () => {
  it('solid red garment on a light background → red, solid', () => {
    const img = image(64, 64, (x, y) => (inShape(x, y) ? [178, 38, 46, 255] : [245, 243, 238, 255]));
    const s = buildSuggestions([], analyzePixels(img));
    expect(s.primaryColor?.value).toBe('red');
    expect(s.primaryColor!.confidence).toBeGreaterThanOrEqual(CONFIDENT);
    expect(s.pattern?.value).toBe('solid');
    expect(s.warnings).toEqual([]);
  });

  it('background-removed cutout uses only opaque pixels', () => {
    const img = image(64, 64, (x, y) => (inShape(x, y) ? [31, 42, 68, 255] : [0, 255, 0, 0]));
    const a = analyzePixels(img);
    expect(a.usedAlpha).toBe(true);
    expect(a.colors[0].id).toBe('navy');
  });

  it('horizontal stripes → stripes (low confidence) with an accent colour', () => {
    const img = image(64, 64, (x, y) =>
      inShape(x, y) ? (Math.floor(y / 3) % 2 ? [31, 42, 68, 255] : [247, 247, 245, 255]) : [200, 170, 120, 255],
    );
    const s = buildSuggestions([], analyzePixels(img));
    expect(s.pattern?.value).toBe('stripes');
    expect(s.pattern!.confidence).toBeLessThan(CONFIDENT);
    expect(s.accentColors.length).toBeGreaterThan(0);
  });

  it('a dark, featureless photo produces warnings instead of confident guesses', () => {
    const img = image(64, 64, () => [12, 12, 14, 255]);
    const s = buildSuggestions(null, analyzePixels(img), 'unavailable');
    expect(s.warnings).toEqual(expect.arrayContaining(['tooDark', 'blurry', 'noGarmentFound']));
    expect(s.primaryColor).toBeUndefined();
    expect(s.status).toBe('unavailable');
  });
});

describe('labels → garment type', () => {
  it('confident "Jeans" label → bottom / jeans, with formality but never brand/size/material', () => {
    const s = buildSuggestions([{ text: 'Jeans', confidence: 0.91 }, { text: 'Denim', confidence: 0.88 }], null);
    expect(s.status).toBe('ok');
    expect(s.category?.value).toBe('bottom');
    expect(s.subcategory?.value).toBe('jeans');
    expect(s.formality).toBeDefined();
    const keys = Object.keys(s);
    for (const forbidden of ['brand', 'size', 'material', 'productCode']) expect(keys).not.toContain(forbidden);
  });

  it('Apple-style identifiers are normalised', () => {
    const s = buildSuggestions([{ text: 'high_heels', confidence: 0.8 }], null);
    expect(s.subcategory?.value).toBe('heels');
    expect(s.category?.value).toBe('shoes');
  });

  it('low-confidence label → shown as unsure; no formality/season guessed', () => {
    const s = buildSuggestions([{ text: 'Sweater', confidence: 0.45 }], null);
    expect(s.status).toBe('lowConfidence');
    expect(s.subcategory?.value).toBe('sweater');
    expect(s.formality).toBeUndefined();
    expect(s.seasons).toBeUndefined();
  });

  it('close runner-up lowers confidence and is offered as an alternative', () => {
    const s = buildSuggestions([{ text: 'Dress', confidence: 0.7 }, { text: 'Skirt', confidence: 0.66 }], null);
    expect(s.subcategory!.confidence).toBeLessThan(0.7);
    expect(s.alternatives).toContain('skirt');
  });

  it('only generic labels → no type suggested (user picks)', () => {
    const s = buildSuggestions([{ text: 'Clothing', confidence: 0.95 }, { text: 'Sleeve', confidence: 0.9 }], null);
    expect(s.category).toBeUndefined();
    expect(s.status).toBe('lowConfidence');
  });

  it('season only when the type clearly implies it', () => {
    expect(buildSuggestions([{ text: 'Coat', confidence: 0.9 }], null).seasons?.value).toContain('winter');
    expect(buildSuggestions([{ text: 'T-shirt', confidence: 0.9 }], null).seasons).toBeUndefined();
  });

  it('recognizer failure still yields colours from pixels', () => {
    const img = image(64, 64, (x, y) => (inShape(x, y) ? [63, 143, 85, 255] : [250, 250, 250, 255]));
    const s = buildSuggestions(null, analyzePixels(img), 'failed');
    expect(s.status).toBe('failed');
    expect(s.primaryColor?.value).toBe('green');
    expect(s.category).toBeUndefined();
  });
});
