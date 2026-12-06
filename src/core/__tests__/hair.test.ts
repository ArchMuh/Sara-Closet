import { hairPrompt, pickHair } from '../hair';
import { garment } from './helpers';

const closet = [
  garment({ id: 'turtle', category: 'top', subcategory: 'sweater', primaryColor: 'black', name: 'Ribbed turtleneck' }),
  garment({ id: 'strapless', category: 'dress', subcategory: 'dress', primaryColor: 'red', name: 'Strapless satin dress', material: 'satin' }),
  garment({ id: 'bow', category: 'top', subcategory: 'blouse', primaryColor: 'ivory', name: 'Pussy-bow blouse' }),
  garment({ id: 'tee', category: 'top', subcategory: 'tshirt', primaryColor: 'white', styles: ['casual'] }),
  garment({ id: 'hoodie', category: 'top', subcategory: 'hoodie', primaryColor: 'grey' }),
  garment({ id: 'jeans', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim', styles: ['casual'] }),
  garment({ id: 'trousers', category: 'bottom', subcategory: 'trousers', primaryColor: 'camel' }),
  garment({ id: 'coat', category: 'outerwear', subcategory: 'coat', primaryColor: 'camel' }),
  garment({ id: 'scarf', category: 'accessory', subcategory: 'scarf', primaryColor: 'burgundy' }),
  garment({ id: 'heels', category: 'shoes', subcategory: 'heels', primaryColor: 'black' }),
];
const auto = { mode: 'auto' as const, length: null };

describe('pickHair', () => {
  it('starts from the neckline', () => {
    expect(pickHair(closet, { top: 'turtle', bottom: 'trousers' }, { prefs: auto })).toEqual({ kind: 'hair', style: 'sleekBun', why: 'highNeck' });
    expect(pickHair(closet, { top: 'turtle', bottom: 'trousers' }, { occasion: 'formal', prefs: auto })).toMatchObject({ style: 'chignon' });
    expect(pickHair(closet, { dress: 'strapless' }, { occasion: 'date', prefs: auto })).toEqual({ kind: 'hair', style: 'softWaves', why: 'bareShoulders' });
    expect(pickHair(closet, { top: 'bow', bottom: 'trousers' }, { occasion: 'work', prefs: auto })).toEqual({ kind: 'hair', style: 'sleekPony', why: 'statementCollar' });
  });
  it('then the occasion and the weather', () => {
    expect(pickHair(closet, { top: 'tee', bottom: 'jeans' }, { occasion: 'active', prefs: auto })).toMatchObject({ style: 'highPony', why: 'occasion' });
    expect(pickHair(closet, { top: 'tee', bottom: 'trousers' }, { occasion: 'work', weather: 'hot', prefs: auto })).toMatchObject({ style: 'sleekBun' });
    expect(pickHair(closet, { top: 'tee', bottom: 'jeans' }, { weather: 'hot', prefs: auto })).toMatchObject({ why: 'heat' });
    expect(pickHair(closet, { top: 'tee', bottom: 'jeans', outerwear: 'coat', accessory: 'scarf' }, { weather: 'cold', prefs: auto })).toEqual({ kind: 'hair', style: 'softWaves', why: 'coatAndScarf' });
    expect(pickHair(closet, { top: 'hoodie', bottom: 'jeans' }, { prefs: auto })).toMatchObject({ why: 'hatOrHood' });
  });
  it('adapts to short hair', () => {
    expect(pickHair(closet, { top: 'turtle', bottom: 'trousers' }, { prefs: { mode: 'auto', length: 'short' } })).toMatchObject({ style: 'slickedBack', why: 'highNeck' });
  });
  it('suggests a hijab style and a colour from the look', () => {
    const p = pickHair(closet, { top: 'tee', bottom: 'trousers', accessory: 'scarf' }, { occasion: 'work', prefs: { mode: 'hijab', length: null } });
    expect(p).toEqual({ kind: 'hijab', style: 'neatWrap', why: 'occasion', color: 'burgundy' });
    expect(hairPrompt(p)).toBe('a neat, smooth jersey hijab wrap in burgundy');
  });
  it('is off when the user turns it off, and needs real clothes', () => {
    expect(pickHair(closet, { top: 'tee', bottom: 'jeans' }, { prefs: { mode: 'off', length: null } })).toBeNull();
    expect(pickHair(closet, { shoes: 'heels' }, { prefs: auto })).toBeNull();
    expect(hairPrompt(pickHair(closet, { dress: 'strapless' }, { occasion: 'formal', prefs: auto }))).toBe('an elegant low chignon');
  });
});
