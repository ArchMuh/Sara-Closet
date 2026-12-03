import type { PixelAnalysis } from './color';
import {
  GENERIC_CLOTHING_LABELS,
  LABEL_RULES,
  PATTERN_LABELS,
  SUBCATEGORY_BY_ID,
} from './taxonomy';
import type { Category, Pattern, Season, StyleTag } from './types';

export interface RawLabel {
  text: string;
  confidence: number;
}

export interface FieldSuggestion<T> {
  value: T;
  /** 0..1 */
  confidence: number;
}

export type PhotoWarning = 'tooDark' | 'tooBright' | 'blurry' | 'noGarmentFound';

export type RecognitionStatus =
  /** Recognition ran and found a clothing type with reasonable confidence. */
  | 'ok'
  /** Recognition ran but is unsure; user should confirm. */
  | 'lowConfidence'
  /** No on-device recognizer is available (e.g. Expo Go, unsupported device). Colors may still work. */
  | 'unavailable'
  /** The recognizer threw. */
  | 'failed';

export interface GarmentSuggestions {
  status: RecognitionStatus;
  category?: FieldSuggestion<Category>;
  subcategory?: FieldSuggestion<string>;
  /** Other plausible types to offer as one-tap choices. */
  alternatives: string[];
  primaryColor?: FieldSuggestion<string>;
  accentColors: FieldSuggestion<string>[];
  pattern?: FieldSuggestion<Pattern>;
  styles: FieldSuggestion<StyleTag>[];
  /** Only present when the garment type is confidently known. */
  formality?: FieldSuggestion<number>;
  seasons?: FieldSuggestion<Season[]>;
  warnings: PhotoWarning[];
  /** Raw labels, kept for transparency in the UI ("what the model saw"). */
  labels: RawLabel[];
}

/** At or above this, a suggestion is pre-selected. Below it, it is offered but not pre-selected. */
export const CONFIDENT = 0.6;
/** Below this a suggestion is not shown at all. */
export const SHOW = 0.35;

export function normalizeLabel(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[_\-/]+/g, ' ')
    .replace(/[^a-z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

function labelMatches(norm: string, needle: string): boolean {
  return norm.includes(` ${needle} `);
}

export function buildSuggestions(
  labels: RawLabel[] | null,
  pixels: PixelAnalysis | null,
  labelStatus: 'ok' | 'unavailable' | 'failed' = labels ? 'ok' : 'unavailable',
): GarmentSuggestions {
  const out: GarmentSuggestions = {
    status: labelStatus === 'ok' ? 'lowConfidence' : labelStatus,
    alternatives: [],
    accentColors: [],
    styles: [],
    warnings: [],
    labels: labels ?? [],
  };

  // ---- garment type from labels
  const subScores = new Map<string, number>();
  let clothingEvidence = 0;
  const patternScores = new Map<Pattern, number>();
  for (const l of labels ?? []) {
    const norm = normalizeLabel(l.text);
    const c = Math.max(0, Math.min(1, l.confidence));
    const rule = LABEL_RULES.find((r) => r.match.some((m) => labelMatches(norm, m)));
    if (rule) {
      const prev = subScores.get(rule.subcategory) ?? 0;
      // Corroborating labels nudge confidence up a little, never above 0.98.
      subScores.set(rule.subcategory, Math.min(0.98, Math.max(prev, c) + (prev > 0 ? 0.05 : 0)));
    }
    if (GENERIC_CLOTHING_LABELS.some((g) => labelMatches(norm, g))) clothingEvidence = Math.max(clothingEvidence, c);
    const pr = PATTERN_LABELS.find((r) => r.match.some((m) => labelMatches(norm, m)));
    if (pr) patternScores.set(pr.pattern, Math.max(patternScores.get(pr.pattern) ?? 0, c));
  }
  const ranked = [...subScores.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (ranked.length) {
    const [bestSub, bestScore] = ranked[0];
    const info = SUBCATEGORY_BY_ID[bestSub];
    // If the runner-up is close, we are less sure.
    const margin = ranked.length > 1 ? bestScore - ranked[1][1] : bestScore;
    const conf = Math.max(0, Math.min(0.98, bestScore - (margin < 0.1 ? 0.15 : 0)));
    if (conf >= SHOW) {
      out.subcategory = { value: bestSub, confidence: conf };
      // Category confidence: sum of evidence for the same category.
      const catConf = Math.min(
        0.98,
        ranked.filter(([s]) => SUBCATEGORY_BY_ID[s].category === info.category).reduce((m, [, v]) => Math.max(m, v), 0),
      );
      out.category = { value: info.category, confidence: Math.max(conf, catConf) };
    }
    out.alternatives = ranked
      .slice(out.subcategory ? 1 : 0, 4)
      .map(([s]) => s);
    if (out.subcategory && conf >= CONFIDENT) out.status = 'ok';
  }
  void clothingEvidence;

  // ---- colors & pattern from pixels
  if (pixels) {
    if (!pixels.usedAlpha && pixels.brightness < 45) out.warnings.push('tooDark');
    if (!pixels.usedAlpha && pixels.brightness > 238) out.warnings.push('tooBright');
    if (pixels.sharpness < 1.2) out.warnings.push('blurry');
    if (pixels.foregroundShare < 0.06) out.warnings.push('noGarmentFound');

    if (pixels.foregroundShare >= 0.06 && pixels.colors.length) {
      const [first, ...rest] = pixels.colors;
      if (first.share >= 0.3) {
        out.primaryColor = { value: first.id, confidence: Math.min(0.95, first.share + 0.2) };
      } else {
        out.primaryColor = { value: first.id, confidence: Math.max(SHOW, first.share + 0.1) };
      }
      out.accentColors = rest
        .filter((c) => c.share >= 0.12)
        .slice(0, 2)
        .map((c) => ({ value: c.id, confidence: Math.min(0.9, c.share + 0.25) }));

      const labelPattern = [...patternScores.entries()].sort((a, b) => b[1] - a[1])[0];
      if (labelPattern && labelPattern[1] >= SHOW) {
        out.pattern = { value: labelPattern[0], confidence: labelPattern[1] };
      } else if (first.share >= 0.72 && pixels.transitionRate < 0.1) {
        out.pattern = { value: 'solid', confidence: pixels.usedAlpha ? 0.8 : 0.7 };
      } else if (pixels.transitionRate > 0.16 && (rest[0]?.share ?? 0) >= 0.15) {
        out.pattern =
          pixels.directionality > 2.5
            ? { value: 'stripes', confidence: 0.45 }
            : { value: 'print', confidence: 0.4 };
      }
    }
  }

  // ---- style, formality, season: only derived from a known garment type
  if (out.subcategory) {
    const info = SUBCATEGORY_BY_ID[out.subcategory.value];
    const c = out.subcategory.confidence;
    out.styles = (info.styles ?? [])
      .map((s) => ({ value: s, confidence: c * 0.7 }))
      .filter((s) => s.confidence >= SHOW);
    if (c >= CONFIDENT) {
      out.formality = { value: Math.round(info.formality), confidence: c * 0.8 };
      if (info.seasons?.length) out.seasons = { value: info.seasons, confidence: c * 0.75 };
    }
  }

  return out;
}
