/**
 * AI stylist pass: the engine's best outfits, described as text tags only (no photos, no ids from the
 * closet), are sent to the Sara server, where a language model re-ranks them with fashion knowledge and
 * writes a short note for each. Pure: builds the request and validates the untrusted response.
 */
import { MATERIAL_BY_ID, materialFor } from './material';
import type { RerankResponse } from './rerank';
import type { Garment, OutfitSuggestion, Slot, StyleRequest } from './types';

/** How many of the engine's top outfits the stylist sees (keeps the request small and cheap). */
export const STYLIST_MAX = 20;

const SLOTS: Slot[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];
const words = (id: string | null | undefined) => (id ?? '').replace(/([A-Z])/g, ' $1').toLowerCase().trim();

/** One piece as plain English tags, e.g. `top: Striped button-down shirt — light blue, cotton, stripes`. */
export function describeForStylist(slot: Slot, g: Garment): string {
  const type = words(g.subcategory) || words(g.category) || 'item';
  const name = g.name?.trim() ? g.name.trim().slice(0, 50) : type;
  // The fabric as recorded, else as read from the name or type (so the stylist can check fabric pairings).
  const fabric = MATERIAL_BY_ID[g.material ?? ''] ? g.material : g.material?.trim() ? g.material.trim().slice(0, 25) : materialFor(g)?.id;
  const tags = [
    words(g.primaryColor),
    ...g.accentColors.slice(0, 2).map(words),
    fabric,
    g.pattern && g.pattern !== 'solid' ? g.pattern : '',
    g.sleeve ? `${g.sleeve} sleeve` : '',
    g.length ? `${g.length} length` : '',
    g.shape?.trim().slice(0, 60),
  ].filter(Boolean);
  return `${slot}: ${name}${name.toLowerCase().includes(type) ? '' : ` (${type})`}${tags.length ? ` — ${tags.join(', ')}` : ''}`;
}

export interface StylistPayload {
  outfits: { id: string; pieces: string[] }[];
  occasion: string | null;
  weather: string | null;
  lang: 'en' | 'ar';
}

/** The request body plus the map from the short ids sent ("o1"…) back to the engine's outfit keys. */
export function buildStylistRequest(
  looks: OutfitSuggestion[],
  closet: Garment[],
  req: StyleRequest,
  lang: 'en' | 'ar',
): { payload: StylistPayload; keyById: Record<string, string> } {
  const byId = new Map(closet.map((g) => [g.id, g]));
  const keyById: Record<string, string> = {};
  const outfits: StylistPayload['outfits'] = [];
  for (const look of looks.filter((l) => l.key).slice(0, STYLIST_MAX)) {
    const pieces = SLOTS.flatMap((slot) => {
      const g = look.items[slot] ? byId.get(look.items[slot]!) : undefined;
      return g ? [describeForStylist(slot, g)] : [];
    });
    if (!pieces.length) continue;
    const id = `o${outfits.length + 1}`;
    keyById[id] = look.key;
    outfits.push({ id, pieces });
  }
  return { payload: { outfits, occasion: req.occasion ?? null, weather: req.weather ?? null, lang }, keyById };
}

/** Validates the server's untrusted answer into a rerank: unknown ids and duplicates are dropped. */
export function parseStylistResponse(raw: unknown, keyById: Record<string, string>): RerankResponse {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { ranking?: unknown }).ranking) ? (raw as { ranking: unknown[] }).ranking : [];
  const order: string[] = [];
  const explanations: Record<string, string> = {};
  const rejected: string[] = [];
  const hairs: Record<string, string> = {};
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const { id, note, clash, hair } = r as { id?: unknown; note?: unknown; clash?: unknown; hair?: unknown };
    const key = typeof id === 'string' ? keyById[id] : undefined;
    if (!key || order.includes(key)) continue;
    order.push(key);
    if (typeof note === 'string' && note.trim()) explanations[key] = note.replace(/\s+/g, ' ').trim().slice(0, 200);
    if (clash === true) rejected.push(key);
    if (typeof hair === 'string' && hair.trim()) hairs[key] = hair.replace(/\s+/g, ' ').trim().slice(0, 80);
  }
  return { order, explanations, rejected, hair: hairs };
}
