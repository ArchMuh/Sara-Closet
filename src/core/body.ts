/**
 * The user's own measurements, used to give the try-on model or avatar their real proportions. Pure.
 * Stored on the phone only; sent as a short text line with a try-on request, never on their own.
 * Everything is stored in centimetres / kilograms; the screen converts for inch / pound users.
 */

export type Build = 'slim' | 'average' | 'athletic' | 'curvy' | 'broad' | 'plus';
export const BUILDS: Build[] = ['slim', 'average', 'athletic', 'curvy', 'broad', 'plus'];

export interface BodyProfile {
  heightCm: number | null;
  weightKg: number | null;
  chestCm: number | null;
  waistCm: number | null;
  hipsCm: number | null;
  shoulderCm: number | null;
  inseamCm: number | null;
  build: Build | null;
  /** Show the screen in inches / pounds. */
  imperial: boolean;
  /** Use these measurements for the "Woman"/"Man" model too, not only "On me". */
  useForModel: boolean;
}

export type MeasureKey = 'heightCm' | 'weightKg' | 'chestCm' | 'waistCm' | 'hipsCm' | 'shoulderCm' | 'inseamCm';
export const MEASURES: MeasureKey[] = ['heightCm', 'weightKg', 'chestCm', 'waistCm', 'hipsCm', 'shoulderCm', 'inseamCm'];

export const EMPTY_BODY: BodyProfile = {
  heightCm: null,
  weightKg: null,
  chestCm: null,
  waistCm: null,
  hipsCm: null,
  shoulderCm: null,
  inseamCm: null,
  build: null,
  imperial: false,
  useForModel: true,
};

/** Plausible adult ranges (metric). Values outside are rejected as typos. */
export const RANGES: Record<MeasureKey, [number, number]> = {
  heightCm: [120, 230],
  weightKg: [30, 250],
  chestCm: [60, 180],
  waistCm: [45, 180],
  hipsCm: [60, 190],
  shoulderCm: [30, 65],
  inseamCm: [55, 105],
};

const CM_PER_IN = 2.54;
const KG_PER_LB = 0.45359237;

/** The unit a field is shown in. */
export function unitOf(key: MeasureKey, imperial: boolean): 'cm' | 'in' | 'kg' | 'lb' {
  if (key === 'weightKg') return imperial ? 'lb' : 'kg';
  return imperial ? 'in' : 'cm';
}

/** Stored metric value → the number shown on screen (rounded sensibly). */
export function toDisplay(key: MeasureKey, metric: number | null, imperial: boolean): string {
  if (metric == null) return '';
  if (!imperial) return String(Math.round(metric));
  const v = key === 'weightKg' ? metric / KG_PER_LB : metric / CM_PER_IN;
  return String(Math.round(v * (key === 'weightKg' ? 1 : 2)) / (key === 'weightKg' ? 1 : 2));
}

/**
 * Typed text → stored metric value. Returns undefined for a typo (outside the plausible range), null for
 * an empty field. Accepts "5'10" / 5 ft 10 for height in imperial mode, and a comma decimal.
 */
export function parseMeasure(key: MeasureKey, text: string, imperial: boolean): number | null | undefined {
  const s = text.trim().replace(',', '.');
  if (!s) return null;
  let v: number;
  const feet = /^(\d)\s*(?:'|ft|feet)\s*(\d{1,2}(?:\.\d)?)?\s*(?:"|in)?$/i.exec(s);
  if (key === 'heightCm' && feet) v = (Number(feet[1]) * 12 + Number(feet[2] ?? 0)) * CM_PER_IN;
  else {
    v = Number(s);
    if (!Number.isFinite(v)) return undefined;
    if (imperial) v = key === 'weightKg' ? v * KG_PER_LB : v * CM_PER_IN;
  }
  const [lo, hi] = RANGES[key];
  if (v < lo || v > hi) return undefined;
  return Math.round(v * 10) / 10;
}

export function hasBody(b: BodyProfile | null | undefined): b is BodyProfile {
  return !!b && (MEASURES.some((k) => b[k] != null) || !!b.build);
}

/** Simple proportion words from the numbers, so the image model doesn't have to do arithmetic. */
function proportions(b: BodyProfile): string[] {
  const out: string[] = [];
  if (b.heightCm && b.weightKg) {
    const bmi = b.weightKg / (b.heightCm / 100) ** 2;
    out.push(bmi < 18.5 ? 'a slim, light frame' : bmi < 25 ? 'a medium frame' : bmi < 30 ? 'a solid, fuller frame' : 'a large, heavy frame');
  }
  if (b.waistCm && b.hipsCm) {
    const r = b.waistCm / b.hipsCm;
    out.push(r < 0.75 ? 'a clearly defined waist with fuller hips' : r > 0.95 ? 'a straight waist, little difference between waist and hips' : 'a moderately defined waist');
  }
  if (b.chestCm && b.waistCm && b.waistCm >= b.chestCm) out.push('the belly/waist as wide as or wider than the chest');
  if (b.inseamCm && b.heightCm) {
    const r = b.inseamCm / b.heightCm;
    if (r >= 0.48) out.push('long legs for their height');
    else if (r <= 0.43) out.push('shorter legs and a longer torso');
  }
  return out;
}

/**
 * The line the AI gets, e.g. "178 cm tall, 84 kg, chest 104 cm, waist 92 cm, hips 102 cm, inseam 81 cm;
 * athletic build; a solid, fuller frame". Empty when nothing is set.
 */
export function describeBody(b: BodyProfile | null | undefined): string {
  if (!hasBody(b)) return '';
  const parts: string[] = [];
  if (b.heightCm) parts.push(`${Math.round(b.heightCm)} cm tall`);
  if (b.weightKg) parts.push(`${Math.round(b.weightKg)} kg`);
  if (b.chestCm) parts.push(`chest ${Math.round(b.chestCm)} cm`);
  if (b.waistCm) parts.push(`waist ${Math.round(b.waistCm)} cm`);
  if (b.hipsCm) parts.push(`hips ${Math.round(b.hipsCm)} cm`);
  if (b.shoulderCm) parts.push(`shoulders ${Math.round(b.shoulderCm)} cm across`);
  if (b.inseamCm) parts.push(`inseam ${Math.round(b.inseamCm)} cm`);
  const extra = [b.build ? `${b.build} build` : '', ...proportions(b)].filter(Boolean);
  return [parts.join(', '), extra.join('; ')].filter(Boolean).join('; ');
}

/** Short summary for the screen, e.g. "178 cm · 84 kg · +3", in the unit the user chose. */
export function bodyShort(b: BodyProfile): string {
  const bits: string[] = [];
  if (b.heightCm) bits.push(b.imperial ? `${Math.floor(b.heightCm / CM_PER_IN / 12)}'${Math.round((b.heightCm / CM_PER_IN) % 12)}` : `${Math.round(b.heightCm)} cm`);
  if (b.weightKg) bits.push(b.imperial ? `${Math.round(b.weightKg / KG_PER_LB)} lb` : `${Math.round(b.weightKg)} kg`);
  const n = MEASURES.filter((k) => k !== 'heightCm' && k !== 'weightKg' && b[k] != null).length;
  if (n) bits.push(`+${n}`);
  return bits.join(' · ');
}
