/**
 * "Should I buy this?": what a piece the user is looking at in a shop would add to their closet. Pure.
 *
 * It answers three things from the closet alone (nothing is sent anywhere):
 *  - how many outfits the piece makes with what the user already owns,
 *  - how many of their pieces it goes with,
 *  - which pieces they already own that are nearly the same.
 */
import { colorDistance } from './color';
import { generateOutfits, MAX_OUTFITS } from './engine';
import { materialOf } from './material';
import type { Garment, OutfitSuggestion } from './types';

export interface NearDuplicate {
  id: string;
  /** 0..1, 1 = the same piece again. */
  similarity: number;
}

export type Verdict = 'strong' | 'good' | 'duplicate' | 'few' | 'needsType';

export interface Consideration {
  verdict: Verdict;
  /**
   * Genuinely different complete outfits it makes with the closet: each has a different top + bottom
   * or dress (so for a new top this is about how many bottoms it suits). Capped at MAX_OUTFITS.
   */
  outfitCount: number;
  /** The best few, to show. */
  topOutfits: OutfitSuggestion[];
  /** Closet pieces that appear with it in at least one outfit. */
  pairsWith: string[];
  nearDuplicates: NearDuplicate[];
}

/** Thresholds, kept together so they are easy to tune. */
export const CONSIDER = {
  strongOutfits: 5,
  fewOutfits: 2,
  /** Similarity at which an owned piece is listed as "you already have". */
  showDuplicate: 0.7,
  /** Similarity at which the verdict becomes "you already have this". */
  duplicate: 0.85,
};

/**
 * How alike two pieces are, from their tags: same type matters most, then colour, then pattern and
 * fabric. Pieces of different categories are never alike.
 */
export function similarity(a: Garment, b: Garment): number {
  if (!a.category || a.category !== b.category) return 0;
  let s = 0.35; // same category
  if (a.subcategory && b.subcategory) s += a.subcategory === b.subcategory ? 0.25 : 0;
  else s += 0.1; // unknown type: could be the same
  const d = colorDistance(a.primaryColor, b.primaryColor);
  if (d == null) s += 0.1;
  else if (d < 1) s += 0.25;
  else if (d < 18) s += 0.17;
  else if (d < 30) s += 0.06;
  const pa = a.pattern ?? 'solid';
  const pb = b.pattern ?? 'solid';
  s += pa === pb ? 0.1 : -0.1;
  const fa = materialOf(a.material)?.id;
  const fb = materialOf(b.material)?.id;
  if (fa && fb) s += fa === fb ? 0.05 : -0.05;
  return Math.max(0, Math.min(1, s));
}

export function considerPiece(closet: Garment[], candidate: Garment): Consideration {
  const others = closet.filter((g) => g.id !== candidate.id);
  const nearDuplicates = others
    .map((g) => ({ id: g.id, similarity: similarity(candidate, g) }))
    .filter((d) => d.similarity >= CONSIDER.showDuplicate)
    .sort((x, y) => y.similarity - x.similarity)
    .slice(0, 4);

  if (!candidate.category) {
    return { verdict: 'needsType', outfitCount: 0, topOutfits: [], pairsWith: [], nearDuplicates };
  }

  const result = generateOutfits([...others, candidate], { anchorId: candidate.id, maxOutfits: MAX_OUTFITS });
  const complete = result.outfits.filter((o) => o.complete && Object.values(o.items).includes(candidate.id));
  const pairs = new Set<string>();
  for (const o of complete) for (const id of Object.values(o.items)) if (id && id !== candidate.id) pairs.add(id);

  const outfitCount = complete.length;
  const dup = nearDuplicates[0]?.similarity ?? 0;
  const verdict: Verdict =
    dup >= CONSIDER.duplicate ? 'duplicate' : outfitCount >= CONSIDER.strongOutfits ? 'strong' : outfitCount < CONSIDER.fewOutfits ? 'few' : 'good';
  return { verdict, outfitCount, topOutfits: complete.slice(0, 3), pairsWith: [...pairs], nearDuplicates };
}
