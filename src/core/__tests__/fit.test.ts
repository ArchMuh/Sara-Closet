import { lookFit } from '../fit';
import { garment } from './helpers';

const closet = [
  garment({ id: 'tee', category: 'top', subcategory: 'tshirt', primaryColor: 'white' }),
  garment({ id: 'sweater', category: 'top', subcategory: 'sweater', primaryColor: 'camel' }),
  garment({ id: 'shorts', category: 'bottom', subcategory: 'shorts', primaryColor: 'beige' }),
  garment({ id: 'jeans', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim' }),
  garment({ id: 'trousers', category: 'bottom', subcategory: 'trousers', primaryColor: 'black' }),
  garment({ id: 'shirt', category: 'top', subcategory: 'shirt', primaryColor: 'white' }),
  garment({ id: 'sandals', category: 'shoes', subcategory: 'sandals', primaryColor: 'brown' }),
  garment({ id: 'boots', category: 'shoes', subcategory: 'boots', primaryColor: 'black' }),
  garment({ id: 'loafers', category: 'shoes', subcategory: 'loafers', primaryColor: 'brown' }),
  garment({ id: 'coat', category: 'outerwear', subcategory: 'coat', primaryColor: 'camel' }),
];

describe('lookFit', () => {
  it('calls a tee, shorts and sandals a warm-weather look, never cold', () => {
    const f = lookFit(closet, { top: 'tee', bottom: 'shorts', shoes: 'sandals' });
    expect(f.weather).toEqual(expect.arrayContaining(['warm', 'hot']));
    expect(f.weather).not.toContain('cold');
    expect(f.weather).not.toContain('cool');
  });

  it('calls a coat, sweater, jeans and boots a cold-weather look, never hot', () => {
    const f = lookFit(closet, { outerwear: 'coat', top: 'sweater', bottom: 'jeans', shoes: 'boots' });
    expect(f.weather).toContain('cold');
    expect(f.weather).not.toContain('hot');
    expect(f.weather).not.toContain('warm');
  });

  it('does not call a look fine for the cold without a warm layer', () => {
    expect(lookFit(closet, { top: 'sweater', bottom: 'jeans', shoes: 'boots' }).weather).not.toContain('cold');
  });

  it('lists occasions by formality', () => {
    const smart = lookFit(closet, { top: 'shirt', bottom: 'trousers', shoes: 'loafers' });
    expect(smart.occasions).toContain('work');
    expect(smart.occasions).not.toContain('active');
    const casual = lookFit(closet, { top: 'tee', bottom: 'shorts', shoes: 'sandals' });
    expect(casual.occasions).toContain('everyday');
    expect(casual.occasions).not.toContain('formal');
  });

  it('returns nothing for a look without clothes', () => {
    expect(lookFit(closet, { shoes: 'boots' })).toEqual({ weather: [], occasions: [] });
  });
});
