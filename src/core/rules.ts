import type { Occasion, Season, StyleTag, WeatherBand } from './types';

/**
 * All tunable recommendation rules live here so they can be reviewed and tested in one place.
 */
export const RULES = {
  occasions: {
    everyday: { min: 1, max: 3.5, styles: ['casual', 'minimal', 'classic'] },
    work: { min: 2.5, max: 4.5, styles: ['classic', 'minimal', 'elegant'] },
    date: { min: 2.5, max: 5, styles: ['romantic', 'elegant', 'classic'] },
    formal: { min: 3.5, max: 5, styles: ['elegant', 'classic'] },
    active: { min: 1, max: 2, styles: ['sporty'] },
    lounge: { min: 1, max: 2.5, styles: ['casual', 'minimal'] },
  } satisfies Record<Occasion, { min: number; max: number; styles: StyleTag[] }>,

  /** An item more than this far outside the occasion's formality range is excluded (hard rule). */
  occasionTolerance: 1,

  weather: {
    cold: { maxItemWarmth: 5, maxLayerWarmth: 5, excludeSubcategories: ['shorts', 'sandals'], requireWarmLayer: true, targetWarmth: 12, seasons: ['winter'] },
    cool: { maxItemWarmth: 5, maxLayerWarmth: 5, excludeSubcategories: ['sandals'], requireWarmLayer: false, targetWarmth: 9, seasons: ['autumn', 'spring', 'winter'] },
    mild: { maxItemWarmth: 4, maxLayerWarmth: 4, excludeSubcategories: [], requireWarmLayer: false, targetWarmth: 7, seasons: ['spring', 'autumn', 'summer'] },
    warm: { maxItemWarmth: 3, maxLayerWarmth: 2, excludeSubcategories: [], requireWarmLayer: false, targetWarmth: 5, seasons: ['summer', 'spring'] },
    hot: { maxItemWarmth: 2, maxLayerWarmth: 1, excludeSubcategories: ['boots'], requireWarmLayer: false, targetWarmth: 3.5, seasons: ['summer'] },
  } satisfies Record<
    WeatherBand,
    {
      maxItemWarmth: number;
      maxLayerWarmth: number;
      excludeSubcategories: string[];
      requireWarmLayer: boolean;
      targetWarmth: number;
      seasons: Season[];
    }
  >,

  /** Minimum outerwear warmth that counts as a warm layer in cold weather. */
  warmLayerMinWarmth: 3,

  /** Temperature (°C) → band. Upper bounds are exclusive. */
  temperatureBands: [
    { band: 'cold', below: 8 },
    { band: 'cool', below: 16 },
    { band: 'mild', below: 23 },
    { band: 'warm', below: 28 },
    { band: 'hot', below: Infinity },
  ] as { band: WeatherBand; below: number }[],

  /** `material` only counts when both pieces' fabrics are known. */
  pairWeights: { color: 3, pattern: 2, formality: 2, style: 1, material: 2 },
  outfitWeights: { pairs: 0.6, occasion: 0.2, weather: 0.2 },

  /** Penalty per non-neutral colour beyond two in one outfit. */
  extraColorPenalty: 0.08,
  /** Penalty per patterned piece beyond one. */
  extraPatternPenalty: 0.1,
  /** Penalty per piece worn within `recentDays` (variety). */
  recentlyWornPenalty: 0.03,
  recentDays: 7,
  /** Weather-fit penalty per piece in a fabric wrong for the weather (linen in the cold, wool in the heat). */
  offSeasonFabricPenalty: 0.12,
  /** Fabric pairs scoring at or below this clash (linen with wool); each costs the outfit the penalty. */
  fabricClashAt: 0.4,
  fabricClashPenalty: 0.15,
  /** Bonus for following a proven outfit formula (see looks.ts). */
  lookBonus: 0.05,
  /** Bonus when a warm layer is included in cool weather. */
  layerBonus: 0.05,
  /** Accessories are only added when they fit at least this well. */
  accessoryMinFit: 0.7,
  /** Optional outerwear in mild weather must improve the score by at least this much. */
  optionalLayerMargin: 0.01,
  /** How many top-ranked cores get completed with shoes/layers/accessories. */
  coreBeam: 80,
};

export function bandForTemperature(celsius: number): WeatherBand {
  for (const b of RULES.temperatureBands) if (celsius < b.below) return b.band;
  return 'hot';
}
