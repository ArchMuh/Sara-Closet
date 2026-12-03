/**
 * The SAMPLE wardrobe. Never written to the user's database and never mixed into "My closet".
 * Ids are prefixed with "sample-" and every item has isSample: true.
 */
import type { Category, Garment, Length, Pattern, Season, Sleeve, StyleTag } from '../core/types';

interface Def {
  key: string;
  category: Category;
  subcategory: string;
  primaryColor: string;
  accentColors?: string[];
  pattern: Pattern;
  styles: StyleTag[];
  formality?: number;
  seasons?: Season[];
  sleeve?: Sleeve;
  length?: Length;
}

const DEFS: Def[] = [
  { key: 'white-tee', category: 'top', subcategory: 'tshirt', primaryColor: 'white', pattern: 'solid', styles: ['casual', 'minimal'] },
  { key: 'blush-blouse', category: 'top', subcategory: 'blouse', primaryColor: 'blush', pattern: 'solid', styles: ['romantic', 'classic'], formality: 4, sleeve: 'long' },
  { key: 'striped-shirt', category: 'top', subcategory: 'shirt', primaryColor: 'white', accentColors: ['navy'], pattern: 'stripes', styles: ['classic'], sleeve: 'long' },
  { key: 'camel-sweater', category: 'top', subcategory: 'sweater', primaryColor: 'camel', pattern: 'solid', styles: ['classic', 'casual'], seasons: ['autumn', 'winter'] },
  { key: 'sage-tank', category: 'top', subcategory: 'tank', primaryColor: 'sage', pattern: 'solid', styles: ['casual', 'minimal'], seasons: ['summer'] },
  { key: 'jeans', category: 'bottom', subcategory: 'jeans', primaryColor: 'denim', pattern: 'solid', styles: ['casual'] },
  { key: 'black-trousers', category: 'bottom', subcategory: 'trousers', primaryColor: 'black', pattern: 'solid', styles: ['classic', 'minimal'], formality: 4 },
  { key: 'beige-skirt', category: 'bottom', subcategory: 'skirt', primaryColor: 'beige', pattern: 'solid', styles: ['romantic', 'classic'], length: 'midi' },
  { key: 'floral-dress', category: 'dress', subcategory: 'dress', primaryColor: 'pink', accentColors: ['ivory'], pattern: 'floral', styles: ['romantic', 'boho'], sleeve: 'short', length: 'knee', seasons: ['spring', 'summer'] },
  { key: 'navy-maxi-dress', category: 'dress', subcategory: 'dress', primaryColor: 'navy', pattern: 'solid', styles: ['elegant', 'classic'], formality: 4, sleeve: 'long', length: 'maxi' },
  { key: 'charcoal-blazer', category: 'outerwear', subcategory: 'blazer', primaryColor: 'charcoal', pattern: 'solid', styles: ['classic', 'minimal'] },
  { key: 'trench-coat', category: 'outerwear', subcategory: 'coat', primaryColor: 'beige', pattern: 'solid', styles: ['classic'], seasons: ['autumn', 'winter', 'spring'] },
  { key: 'grey-cardigan', category: 'outerwear', subcategory: 'cardigan', primaryColor: 'grey', pattern: 'solid', styles: ['casual', 'romantic'] },
  { key: 'white-sneakers', category: 'shoes', subcategory: 'sneakers', primaryColor: 'white', pattern: 'solid', styles: ['casual', 'minimal'] },
  { key: 'brown-loafers', category: 'shoes', subcategory: 'loafers', primaryColor: 'brown', pattern: 'solid', styles: ['classic'] },
  { key: 'black-heels', category: 'shoes', subcategory: 'heels', primaryColor: 'black', pattern: 'solid', styles: ['elegant'] },
  { key: 'black-boots', category: 'shoes', subcategory: 'boots', primaryColor: 'black', pattern: 'solid', styles: ['classic', 'edgy'] },
  { key: 'camel-tote', category: 'accessory', subcategory: 'bag', primaryColor: 'camel', pattern: 'solid', styles: ['classic', 'minimal'] },
  { key: 'burgundy-scarf', category: 'accessory', subcategory: 'scarf', primaryColor: 'burgundy', accentColors: ['gold'], pattern: 'stripes', styles: ['classic'], seasons: ['autumn', 'winter'] },
];

const EPOCH = '2026-01-01T00:00:00.000Z';

export const SAMPLE_GARMENTS: Garment[] = DEFS.map((d) => ({
  id: `sample-${d.key}`,
  isSample: true,
  category: d.category,
  subcategory: d.subcategory,
  primaryColor: d.primaryColor,
  accentColors: d.accentColors ?? [],
  pattern: d.pattern,
  styles: d.styles,
  formality: d.formality ?? null,
  seasons: d.seasons ?? [],
  sleeve: d.sleeve ?? null,
  length: d.length ?? null,
  brand: null,
  size: null,
  material: null,
  productCode: null,
  productUrl: null,
  lookupSource: null,
  notes: null,
  photo: { kind: 'asset', key: d.key },
  originalPhoto: null,
  cutoutPhoto: null,
  crop: null,
  backgroundRemoved: true,
  timesWorn: 0,
  lastWornAt: null,
  createdAt: EPOCH,
  updatedAt: EPOCH,
}));

export const isSampleId = (id: string) => id.startsWith('sample-');
