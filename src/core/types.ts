/**
 * Core domain types for Sara Closet.
 * Everything in src/core is pure TypeScript (no React Native imports) so it can be
 * unit-tested with Jest and reused by an optional backend.
 */

export type Category = 'top' | 'bottom' | 'dress' | 'outerwear' | 'shoes' | 'accessory';
export const CATEGORIES: Category[] = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'];

/** Outfit slots map 1:1 to categories. A dress fills the top+bottom role. */
export type Slot = Category;

export type Pattern =
  | 'solid'
  | 'stripes'
  | 'checks'
  | 'floral'
  | 'dots'
  | 'animal'
  | 'graphic'
  | 'print';

export type StyleTag =
  | 'casual'
  | 'classic'
  | 'minimal'
  | 'romantic'
  | 'sporty'
  | 'edgy'
  | 'boho'
  | 'elegant';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Sleeve = 'sleeveless' | 'short' | 'long';
export type Length = 'mini' | 'knee' | 'midi' | 'maxi';

export type Occasion = 'everyday' | 'work' | 'date' | 'formal' | 'active' | 'lounge';
export type WeatherBand = 'cold' | 'cool' | 'mild' | 'warm' | 'hot';
export type CoverageLevel = 'any' | 'more' | 'most';

/** Where a garment photo lives. Sample items use bundled assets; real items use app storage. */
export type PhotoRef =
  | { kind: 'file'; /** path relative to the app's document directory */ path: string }
  | { kind: 'asset'; key: string };

export interface Garment {
  id: string;
  isSample: boolean;
  /** null = saved without a category yet ("needs details"); excluded from outfits until set. */
  category: Category | null;
  subcategory: string | null;
  primaryColor: string | null; // color id from taxonomy
  accentColors: string[];
  pattern: Pattern | null;
  styles: StyleTag[];
  /** 1 (very casual) .. 5 (formal). null = unknown; engine falls back to subcategory default. */
  formality: number | null;
  seasons: Season[];
  sleeve: Sleeve | null;
  length: Length | null;
  /** Only ever filled by the user or by an explicitly imported product lookup. Never inferred from a photo. */
  brand: string | null;
  size: string | null;
  material: string | null;
  productCode: string | null;
  productUrl: string | null;
  lookupSource: string | null;
  notes: string | null;
  photo: PhotoRef;
  /** Untouched original photo (orientation-normalised copy) so the crop can be redone. */
  originalPhoto: PhotoRef | null;
  /** Background-removed full image (before crop), if the user chose it. */
  cutoutPhoto: PhotoRef | null;
  /** Normalised crop rect (0..1) applied to originalPhoto/cutoutPhoto to make `photo`. */
  crop: CropRect | null;
  backgroundRemoved: boolean;
  /** Short shop-style name, e.g. "Pleated wool trousers" (from AI tagging or a product lookup). */
  name?: string | null;
  /** Price as shown on the tag or product page, e.g. "199.00 AED". */
  price?: string | null;
  /** Cut and shape notes from AI tagging ("longer curved back hem"); keeps studio shots faithful. */
  shape?: string | null;
  /** AI studio product shot (opt-in; made by the user's Sara server with Google Gemini). */
  aiPhoto?: PhotoRef | null;
  /** True when `photo` was made from aiPhoto. */
  aiStudio?: boolean;
  timesWorn: number;
  lastWornAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StyleRequest {
  /** "Style This Piece": the anchor garment is always included. */
  anchorId?: string;
  /** Pieces the user locked, keyed by slot. */
  locked?: Partial<Record<Slot, string>>;
  occasion?: Occasion;
  weather?: WeatherBand;
  coverage?: CoverageLevel;
  noHeels?: boolean;
  excludeIds?: string[];
  maxOutfits?: number;
  /** ISO date used for "recently worn" variety scoring. Defaults to now. */
  today?: string;
}

export type ReasonCode =
  | 'neutralBase'
  | 'tonal'
  | 'complementary'
  | 'analogous'
  | 'allNeutral'
  | 'singlePattern'
  | 'layered'
  | 'occasionFit'
  | 'weatherFit'
  | 'styleMatch'
  | 'dressLed'
  | 'fabricPair'
  | 'fabricWeather'
  | 'lookFormula';

export interface Reason {
  code: ReasonCode;
  params: Record<string, string>;
  weight: number;
}

export interface OutfitSuggestion {
  /** Stable key: sorted item ids joined. */
  key: string;
  items: Partial<Record<Slot, string>>;
  score: number;
  complete: boolean;
  /** Human-readable missing pieces, e.g. ['bottom', 'shoes'] (slot names or 'warmLayer'). */
  missing: MissingPiece[];
  reasons: Reason[];
  /** Notes such as "a locked piece doesn't match your coverage preference". */
  warnings: WarningCode[];
}

export type MissingPiece = 'topOrDress' | 'bottom' | 'shoes' | 'warmLayer';
export type WarningCode = 'lockedBreaksConstraint' | 'anchorUncategorized' | 'anchorMissing' | 'fabricClash';

export interface StyleResult {
  outfits: OutfitSuggestion[];
  /** Set when not a single complete outfit could be made. */
  partial: boolean;
  /** Items that had no category and therefore could not be used. */
  skippedUncategorized: number;
}
