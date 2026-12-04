import { detectedToGarment, sanitizeDetected } from '../detect';

describe('AI piece detection', () => {
  it('keeps valid pieces, maps them to the app vocabulary and drops the rest', () => {
    const items = sanitizeDetected({
      items: [
        { name: 'Wide-leg pleated trousers', category: 'bottom', subcategory: 'trousers', primaryColor: 'charcoal', pattern: 'solid', styles: ['minimal', 'nonsense'], seasons: ['autumn'], material: 'wool', details: '  high   waist,  full length ', box_2d: [275, 240, 755, 758] },
        { name: 'Ghost', category: 'top', box_2d: [0, 0, 5, 5] },
        { name: 'Bad box', category: 'top', box_2d: [1, 2] },
        { name: 'Unknown category', category: 'spaceship', box_2d: [0, 0, 500, 500] },
      ],
    });
    expect(items).toHaveLength(1);
    const [t] = items;
    expect(t.category).toBe('bottom');
    expect(t.styles).toEqual(['minimal']);
    expect(t.box.x).toBeCloseTo(0.24);
    expect(t.box.height).toBeCloseTo(0.48);
    const g = detectedToGarment(t);
    expect(g.name).toBe('Wide-leg pleated trousers');
    expect(g.subcategory).toBe('trousers');
    expect(g.material).toBe('wool');
    expect(g.shape).toBe('high waist, full length');
    expect(g.formality).toBe(4); // trousers 3.5, wool dresses up by 0.5
  });

  it('drops fabrics outside the vocabulary', () => {
    const [t] = sanitizeDetected({ items: [{ name: 'Tee', category: 'top', subcategory: 'tshirt', material: 'unobtainium', box_2d: [0, 0, 500, 500] }] });
    expect(t.material).toBeNull();
    expect(t.details).toBe('');
  });

  it('survives junk', () => {
    expect(sanitizeDetected(null)).toEqual([]);
    expect(sanitizeDetected({ items: 'x' })).toEqual([]);
  });
});
