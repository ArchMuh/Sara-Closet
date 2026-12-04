/** Mapping of the Sara server's AI piece detection (untrusted JSON) onto the app's own tags. Pure. */
import { MATERIAL_BY_ID, MATERIAL_IDS } from './material';
import { COLOR_BY_ID, PATTERNS, SEASONS, STYLES, SUBCATEGORIES, SUBCATEGORY_BY_ID } from './taxonomy';
import { CATEGORIES, type Category, type Garment, type Pattern, type Season, type StyleTag } from './types';

/** One piece the AI found in a photo, already mapped to the app's own tags. Box is fractional (0..1). */
export interface DetectedItem {
  name: string;
  category: Category;
  subcategory: string | null;
  primaryColor: string | null;
  accentColors: string[];
  pattern: Pattern | null;
  styles: StyleTag[];
  seasons: Season[];
  /** Main fabric id (see material.ts), when the AI could tell. */
  material: string | null;
  /** Shape notes the studio shot must keep, e.g. "longer at the back, curved hem". */
  details: string;
  box: { x: number; y: number; width: number; height: number };
}

export const DETECT_VOCAB = {
  subcategories: SUBCATEGORIES.map((s) => s.id),
  colors: Object.keys(COLOR_BY_ID),
  patterns: PATTERNS,
  styles: STYLES,
  seasons: SEASONS,
  materials: MATERIAL_IDS,
};

/** Validates the server's untrusted JSON into detected items; anything off-vocabulary is dropped. */
export function sanitizeDetected(raw: unknown): DetectedItem[] {
  const items = raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items) ? (raw as { items: Record<string, unknown>[] }).items : [];
  const out: DetectedItem[] = [];
  for (const it of items.slice(0, 8)) {
    if (!it || typeof it !== 'object') continue;
    const b = Array.isArray(it.box_2d) ? (it.box_2d as unknown[]).map(Number) : [];
    if (b.length !== 4 || b.some((n) => !Number.isFinite(n))) continue;
    const [y0, x0, y1, x1] = b.map((n) => Math.min(1000, Math.max(0, n)) / 1000);
    if (x1 - x0 < 0.02 || y1 - y0 < 0.02) continue;
    const sub = typeof it.subcategory === 'string' && SUBCATEGORY_BY_ID[it.subcategory] ? it.subcategory : null;
    const category = sub ? SUBCATEGORY_BY_ID[sub].category : CATEGORIES.includes(it.category as Category) ? (it.category as Category) : null;
    if (!category) continue;
    const color = (v: unknown) => (typeof v === 'string' && COLOR_BY_ID[v] ? v : null);
    const list = <T extends string>(v: unknown, allowed: readonly T[], max: number) =>
      (Array.isArray(v) ? v : []).filter((x): x is T => allowed.includes(x as T)).filter((x, i, a) => a.indexOf(x) === i).slice(0, max);
    const primary = color(it.primaryColor);
    out.push({
      name: typeof it.name === 'string' && it.name.trim() ? it.name.trim().slice(0, 60) : '',
      category,
      subcategory: sub,
      primaryColor: primary,
      accentColors: list(it.accentColors, DETECT_VOCAB.colors, 2).filter((c) => c !== primary),
      pattern: PATTERNS.includes(it.pattern as Pattern) ? (it.pattern as Pattern) : null,
      styles: list(it.styles, STYLES, 3),
      seasons: list(it.seasons, SEASONS, 4),
      material: typeof it.material === 'string' && MATERIAL_BY_ID[it.material] ? it.material : null,
      details: typeof it.details === 'string' ? it.details.replace(/\s+/g, ' ').trim().slice(0, 160) : '',
      box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
    });
  }
  return out;
}

/** The garment fields an AI detection fills (only what it knows). */
export function detectedToGarment(d: DetectedItem): Partial<Garment> {
  const info = d.subcategory ? SUBCATEGORY_BY_ID[d.subcategory] : undefined;
  return {
    name: d.name || null,
    category: d.category,
    subcategory: d.subcategory,
    primaryColor: d.primaryColor,
    accentColors: d.accentColors,
    pattern: d.pattern,
    styles: d.styles.length ? d.styles : (info?.styles ?? []),
    seasons: d.seasons,
    material: d.material,
    shape: d.details || null,
    ...(info
      ? {
          formality: Math.min(5, Math.max(1, info.formality + (d.material ? MATERIAL_BY_ID[d.material].formality : 0))),
          sleeve: info.sleeve ?? null,
          length: info.length ?? null,
        }
      : {}),
  };
}
