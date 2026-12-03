import type { Category, Length, Pattern, Season, Sleeve, StyleTag } from './types';

export interface SubcategoryInfo {
  id: string;
  category: Category;
  /** Typical formality 1..5 used when the user hasn't set one. */
  formality: number;
  /** Warmth 1 (very light) .. 5 (heavy). */
  warmth: number;
  sleeve?: Sleeve;
  length?: Length;
  heel?: boolean;
  /** Seasons this piece is clearly made for. Only used for suggestions when evidence is strong. */
  seasons?: Season[];
  styles?: StyleTag[];
}

export const SUBCATEGORIES: SubcategoryInfo[] = [
  // tops
  { id: 'tshirt', category: 'top', formality: 1.5, warmth: 1, sleeve: 'short', styles: ['casual'] },
  { id: 'tank', category: 'top', formality: 1.5, warmth: 1, sleeve: 'sleeveless', styles: ['casual'] },
  { id: 'blouse', category: 'top', formality: 3.5, warmth: 2, styles: ['classic', 'romantic'] },
  { id: 'shirt', category: 'top', formality: 3.5, warmth: 2, sleeve: 'long', styles: ['classic'] },
  { id: 'sweater', category: 'top', formality: 2.5, warmth: 4, sleeve: 'long', seasons: ['autumn', 'winter'], styles: ['casual', 'classic'] },
  { id: 'hoodie', category: 'top', formality: 1, warmth: 3, sleeve: 'long', styles: ['casual', 'sporty'] },
  { id: 'polo', category: 'top', formality: 2.5, warmth: 1, sleeve: 'short', styles: ['classic', 'sporty'] },
  { id: 'sportsTop', category: 'top', formality: 1, warmth: 1, sleeve: 'sleeveless', styles: ['sporty'] },
  // bottoms
  { id: 'jeans', category: 'bottom', formality: 2, warmth: 3, length: 'maxi', styles: ['casual'] },
  { id: 'trousers', category: 'bottom', formality: 3.5, warmth: 3, length: 'maxi', styles: ['classic', 'minimal'] },
  { id: 'skirt', category: 'bottom', formality: 3, warmth: 2, styles: ['classic', 'romantic'] },
  { id: 'shorts', category: 'bottom', formality: 1.5, warmth: 1, length: 'mini', seasons: ['summer'], styles: ['casual'] },
  { id: 'leggings', category: 'bottom', formality: 1, warmth: 2, length: 'maxi', styles: ['sporty'] },
  // one-pieces
  { id: 'dress', category: 'dress', formality: 3, warmth: 2, styles: ['romantic', 'classic'] },
  { id: 'jumpsuit', category: 'dress', formality: 3, warmth: 2, length: 'maxi', styles: ['classic', 'edgy'] },
  { id: 'abaya', category: 'dress', formality: 3, warmth: 2, sleeve: 'long', length: 'maxi', styles: ['elegant', 'classic'] },
  // outerwear
  { id: 'blazer', category: 'outerwear', formality: 4, warmth: 2, sleeve: 'long', styles: ['classic'] },
  { id: 'cardigan', category: 'outerwear', formality: 2.5, warmth: 3, sleeve: 'long', styles: ['casual', 'romantic'] },
  { id: 'jacket', category: 'outerwear', formality: 2.5, warmth: 3, sleeve: 'long', styles: ['casual', 'edgy'] },
  { id: 'denimJacket', category: 'outerwear', formality: 2, warmth: 2, sleeve: 'long', styles: ['casual'] },
  { id: 'coat', category: 'outerwear', formality: 3.5, warmth: 5, sleeve: 'long', seasons: ['autumn', 'winter'], styles: ['classic'] },
  { id: 'puffer', category: 'outerwear', formality: 1.5, warmth: 5, sleeve: 'long', seasons: ['winter'], styles: ['casual', 'sporty'] },
  // shoes
  { id: 'sneakers', category: 'shoes', formality: 1.5, warmth: 2, styles: ['casual', 'sporty'] },
  { id: 'flats', category: 'shoes', formality: 3, warmth: 2, styles: ['classic', 'minimal'] },
  { id: 'loafers', category: 'shoes', formality: 3.5, warmth: 2, styles: ['classic'] },
  { id: 'heels', category: 'shoes', formality: 4.5, warmth: 1, heel: true, styles: ['elegant'] },
  { id: 'boots', category: 'shoes', formality: 3, warmth: 4, seasons: ['autumn', 'winter'], styles: ['classic', 'edgy'] },
  { id: 'sandals', category: 'shoes', formality: 2, warmth: 1, seasons: ['summer'], styles: ['casual', 'boho'] },
  // accessories
  { id: 'bag', category: 'accessory', formality: 3, warmth: 1 },
  { id: 'scarf', category: 'accessory', formality: 3, warmth: 3 },
  { id: 'belt', category: 'accessory', formality: 3, warmth: 1 },
  { id: 'jewelry', category: 'accessory', formality: 3.5, warmth: 1 },
  { id: 'hat', category: 'accessory', formality: 2, warmth: 2 },
  { id: 'sunglasses', category: 'accessory', formality: 2, warmth: 1 },
];

export const SUBCATEGORY_BY_ID: Record<string, SubcategoryInfo> = Object.fromEntries(
  SUBCATEGORIES.map((s) => [s.id, s]),
);

export function subcategoriesFor(category: Category): SubcategoryInfo[] {
  return SUBCATEGORIES.filter((s) => s.category === category);
}

export const CATEGORY_DEFAULTS: Record<Category, { formality: number; warmth: number }> = {
  top: { formality: 2.5, warmth: 2 },
  bottom: { formality: 2.5, warmth: 3 },
  dress: { formality: 3, warmth: 2 },
  outerwear: { formality: 3, warmth: 3 },
  shoes: { formality: 2.5, warmth: 2 },
  accessory: { formality: 3, warmth: 1 },
};

export interface NamedColor {
  id: string;
  hex: string;
  neutral: boolean;
  /** Hue in degrees for chromatic colors; null for neutrals. */
  hue: number | null;
}

/** Named palette used for suggestions, filters and harmony rules. */
export const COLORS: NamedColor[] = [
  { id: 'black', hex: '#1C1C1C', neutral: true, hue: null },
  { id: 'charcoal', hex: '#3F4144', neutral: true, hue: null },
  { id: 'grey', hex: '#8E8E8E', neutral: true, hue: null },
  { id: 'white', hex: '#F7F7F5', neutral: true, hue: null },
  { id: 'ivory', hex: '#EFE6D2', neutral: true, hue: null },
  { id: 'beige', hex: '#D8C3A5', neutral: true, hue: null },
  { id: 'camel', hex: '#B5885A', neutral: true, hue: null },
  { id: 'brown', hex: '#6B4A2F', neutral: true, hue: null },
  { id: 'navy', hex: '#1F2A44', neutral: true, hue: null },
  { id: 'denim', hex: '#4A6A8C', neutral: true, hue: null },
  { id: 'olive', hex: '#6B6B3A', neutral: true, hue: null },
  { id: 'red', hex: '#B3262E', neutral: false, hue: 356 },
  { id: 'burgundy', hex: '#6D1F2E', neutral: false, hue: 345 },
  { id: 'pink', hex: '#E58FA8', neutral: false, hue: 340 },
  { id: 'blush', hex: '#E8C4C0', neutral: false, hue: 8 },
  { id: 'rust', hex: '#A4492A', neutral: false, hue: 16 },
  { id: 'orange', hex: '#E07B2E', neutral: false, hue: 26 },
  { id: 'mustard', hex: '#C99A2E', neutral: false, hue: 42 },
  { id: 'yellow', hex: '#EBD24B', neutral: false, hue: 52 },
  { id: 'green', hex: '#3F8F55', neutral: false, hue: 137 },
  { id: 'sage', hex: '#A3B49A', neutral: false, hue: 100 },
  { id: 'teal', hex: '#2C7C7C', neutral: false, hue: 180 },
  { id: 'lightBlue', hex: '#A9C7E3', neutral: false, hue: 208 },
  { id: 'blue', hex: '#2F5FB3', neutral: false, hue: 220 },
  { id: 'purple', hex: '#6A3F8F', neutral: false, hue: 275 },
  { id: 'lavender', hex: '#C3B1DB', neutral: false, hue: 265 },
  { id: 'gold', hex: '#C9A54A', neutral: true, hue: null },
  { id: 'silver', hex: '#BFC3C7', neutral: true, hue: null },
];

export const COLOR_BY_ID: Record<string, NamedColor> = Object.fromEntries(COLORS.map((c) => [c.id, c]));

export const PATTERNS: Pattern[] = ['solid', 'stripes', 'checks', 'floral', 'dots', 'animal', 'graphic', 'print'];
export const STYLES: StyleTag[] = ['casual', 'classic', 'minimal', 'romantic', 'sporty', 'edgy', 'boho', 'elegant'];
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];

/**
 * Maps on-device classifier labels (Apple Vision identifiers and ML Kit base-model labels,
 * normalised to lowercase words) to garment types. Order matters: more specific first.
 * A label only ever suggests a *type*; it never implies brand, size or material.
 */
export const LABEL_RULES: { match: string[]; subcategory: string }[] = [
  { match: ['jeans', 'denim pants'], subcategory: 'jeans' },
  { match: ['denim jacket', 'jean jacket'], subcategory: 'denimJacket' },
  { match: ['t shirt', 'tshirt', 'tee shirt', 'jersey'], subcategory: 'tshirt' },
  { match: ['tank top', 'camisole', 'vest top', 'undershirt'], subcategory: 'tank' },
  { match: ['blouse'], subcategory: 'blouse' },
  { match: ['polo'], subcategory: 'polo' },
  { match: ['dress shirt', 'shirt', 'button down'], subcategory: 'shirt' },
  { match: ['sweater', 'jumper', 'pullover', 'knitwear', 'cardigan sweater', 'sweatshirt', 'woolen', 'wool'], subcategory: 'sweater' },
  { match: ['hoodie', 'hooded'], subcategory: 'hoodie' },
  { match: ['cardigan'], subcategory: 'cardigan' },
  { match: ['blazer', 'suit'], subcategory: 'blazer' },
  { match: ['puffer', 'down jacket', 'parka'], subcategory: 'puffer' },
  { match: ['trench', 'overcoat', 'coat', 'fur'], subcategory: 'coat' },
  { match: ['jacket', 'windbreaker', 'bomber', 'leather jacket'], subcategory: 'jacket' },
  { match: ['abaya', 'kaftan', 'robe'], subcategory: 'abaya' },
  { match: ['jumpsuit', 'romper', 'overalls'], subcategory: 'jumpsuit' },
  { match: ['dress', 'gown', 'sundress'], subcategory: 'dress' },
  { match: ['skirt', 'miniskirt'], subcategory: 'skirt' },
  { match: ['shorts'], subcategory: 'shorts' },
  { match: ['leggings', 'tights', 'yoga pants'], subcategory: 'leggings' },
  { match: ['trousers', 'pants', 'slacks', 'chinos'], subcategory: 'trousers' },
  { match: ['sneaker', 'sneakers', 'running shoe', 'trainers', 'athletic shoe'], subcategory: 'sneakers' },
  { match: ['high heels', 'high heel', 'heels', 'pump', 'stiletto'], subcategory: 'heels' },
  { match: ['boot', 'boots'], subcategory: 'boots' },
  { match: ['sandal', 'sandals', 'flip flop', 'slipper'], subcategory: 'sandals' },
  { match: ['loafer', 'loafers', 'moccasin', 'oxford'], subcategory: 'loafers' },
  { match: ['ballet flat', 'flats'], subcategory: 'flats' },
  { match: ['shoe', 'shoes', 'footwear'], subcategory: 'sneakers' },
  { match: ['handbag', 'purse', 'bag', 'tote', 'backpack', 'clutch', 'wallet'], subcategory: 'bag' },
  { match: ['scarf', 'shawl', 'hijab', 'stole'], subcategory: 'scarf' },
  { match: ['belt'], subcategory: 'belt' },
  { match: ['necklace', 'bracelet', 'earring', 'earrings', 'jewelry', 'jewellery', 'ring', 'watch'], subcategory: 'jewelry' },
  { match: ['hat', 'cap', 'beanie', 'fedora'], subcategory: 'hat' },
  { match: ['sunglasses', 'eyewear', 'goggles'], subcategory: 'sunglasses' },
];

/** Labels that confirm "this is clothing" but say nothing about type. */
export const GENERIC_CLOTHING_LABELS = ['clothing', 'apparel', 'garment', 'textile', 'fabric', 'outerwear', 'fashion', 'sleeve', 'collar', 'pocket', 'denim'];

/** Labels that hint at a pattern (some classifiers expose these). */
export const PATTERN_LABELS: { match: string[]; pattern: Pattern }[] = [
  { match: ['plaid', 'tartan', 'checkered', 'gingham'], pattern: 'checks' },
  { match: ['stripe', 'striped', 'stripes'], pattern: 'stripes' },
  { match: ['floral', 'flower'], pattern: 'floral' },
  { match: ['polka dot', 'polka dots', 'dots'], pattern: 'dots' },
  { match: ['leopard', 'zebra', 'animal print', 'snakeskin'], pattern: 'animal' },
];
