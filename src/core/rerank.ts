/**
 * Hook for an OPTIONAL model that reranks or explains outfits. None ships by default; the local engine
 * is the source of truth. Whatever a model returns is treated as untrusted: it may only reorder outfits
 * the engine already produced, and every item id must exist in the user's closet.
 */
import { validateAgainstCloset } from './engine';
import type { OutfitSuggestion } from './types';

export interface RerankResponse {
  /** Keys of engine outfits in the model's preferred order. */
  order: string[];
  /** Optional short explanations keyed by outfit key. */
  explanations?: Record<string, string>;
}

export interface OutfitReranker {
  id: string;
  rerank(outfits: OutfitSuggestion[]): Promise<RerankResponse>;
}

export interface RerankedOutfit extends OutfitSuggestion {
  modelExplanation?: string;
}

export function applyRerank(
  outfits: OutfitSuggestion[],
  response: RerankResponse,
  closetIds: Set<string>,
): RerankedOutfit[] {
  const valid = validateAgainstCloset(outfits, closetIds);
  const byKey = new Map(valid.map((o) => [o.key, o]));
  const seen = new Set<string>();
  const ordered: RerankedOutfit[] = [];
  for (const key of response.order) {
    const o = byKey.get(key);
    if (!o || seen.has(key)) continue; // unknown or invented outfit → ignored
    seen.add(key);
    const text = response.explanations?.[key];
    ordered.push({ ...o, modelExplanation: typeof text === 'string' ? text.slice(0, 200) : undefined });
  }
  for (const o of valid) if (!seen.has(o.key)) ordered.push(o);
  return ordered;
}
