/**
 * Which weather and which occasions a finished look suits. Pure.
 *
 * Uses the same hard rules as outfit generation (each piece must be allowed for the weather or occasion,
 * a warm layer in the cold), plus a warmth check so a light summer look is not called fine for the cold.
 */
import { effective, passesItemConstraints, SLOT_ORDER } from './engine';
import { RULES } from './rules';
import type { Garment, Occasion, Slot, WeatherBand } from './types';

export const WEATHER_BANDS: WeatherBand[] = ['cold', 'cool', 'mild', 'warm', 'hot'];
export const OCCASION_LIST: Occasion[] = ['everyday', 'work', 'date', 'formal', 'active', 'lounge'];

export interface LookFit {
  weather: WeatherBand[];
  occasions: Occasion[];
}

/** Total warmth a look gives (clothes only; accessories and shoes count a little). */
function warmthOf(items: ReturnType<typeof effective>[]): number {
  return items.reduce((n, e) => n + (e.g.category === 'accessory' ? 0 : e.g.category === 'shoes' ? e.warmth * 0.5 : e.warmth), 0);
}

export function lookFit(closet: Garment[], items: Partial<Record<Slot, string>>, extraIds: string[] = []): LookFit {
  const byId = new Map(closet.map((g) => [g.id, g]));
  const ids = [...SLOT_ORDER.map((s) => items[s]), ...extraIds].filter((id): id is string => !!id && byId.has(id));
  const list = [...new Set(ids)].map((id) => effective(byId.get(id)!));
  if (!list.some((e) => e.g.category === 'top' || e.g.category === 'dress' || e.g.category === 'bottom')) return { weather: [], occasions: [] };
  const warmth = warmthOf(list);

  const weather = WEATHER_BANDS.filter((band) => {
    const w = RULES.weather[band];
    if (!list.every((e) => passesItemConstraints(e, { weather: band }))) return false;
    if (w.requireWarmLayer && !list.some((e) => e.g.category === 'outerwear' && e.warmth >= RULES.warmLayerMinWarmth)) return false;
    // Cold and cool days need enough layers overall; hot days must not be over-dressed.
    if ((band === 'cold' || band === 'cool') && warmth < w.targetWarmth - 3) return false;
    if (band === 'hot' && warmth > w.targetWarmth + 3) return false;
    return true;
  });
  // Stricter than generation's filter (which allows a margin): the look as a whole must sit in the
  // occasion's formality range, and no piece may stray more than half a step outside it.
  const clothes = list.filter((e) => e.g.category !== 'accessory');
  const avg = clothes.reduce((n, e) => n + e.formality, 0) / clothes.length;
  const occasions = OCCASION_LIST.filter((o) => {
    const r = RULES.occasions[o];
    return avg >= r.min && avg <= r.max && clothes.every((e) => e.formality >= r.min - 0.5 && e.formality <= r.max + 0.5);
  });
  return { weather, occasions };
}
