/**
 * Local, deterministic outfit engine. No network, no paid API.
 *
 * Order of operations:
 *  1. Hard constraints (occasion formality range, weather, coverage, no heels, exclusions) filter pieces.
 *     Locked pieces / the anchor are always kept, with a warning if they break a constraint.
 *  2. Candidate "cores" are built: top+bottom pairs, or a dress (which replaces top and bottom).
 *  3. Each core is completed greedily with shoes, an optional/required layer and an optional accessory.
 *  4. Outfits are scored (colour, pattern, formality, style, occasion, weather, variety) and up to N
 *     genuinely different ones are picked.
 *  5. If nothing complete is possible, the best partial outfit is returned with what's missing.
 * Every returned item id is verified to exist in the provided closet.
 */
import { hueDistance, isNeutral } from './color';
import { matchLook } from './looks';
import { hardFabricClash, materialCompat, materialFor, materialOffSeason, materialSuitsWeather, type MaterialInfo } from './material';
import { RULES } from './rules';
import { CATEGORY_DEFAULTS, SUBCATEGORY_BY_ID } from './taxonomy';
import type {
  Garment,
  MissingPiece,
  OutfitSuggestion,
  Reason,
  Slot,
  StyleRequest,
  StyleResult,
  StyleTag,
  WarningCode,
} from './types';

export const SLOT_ORDER: Slot[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];

export interface Effective {
  g: Garment;
  formality: number;
  warmth: number;
  sleeve: Garment['sleeve'];
  length: Garment['length'];
  heel: boolean;
  styles: StyleTag[];
  patterned: boolean;
  /** Main fabric, when known (AI-read, from the tag, or typed). */
  material: MaterialInfo | null;
}

export function effective(g: Garment): Effective {
  const sub = g.subcategory ? SUBCATEGORY_BY_ID[g.subcategory] : undefined;
  const cat = g.category ? CATEGORY_DEFAULTS[g.category] : { formality: 2.5, warmth: 2 };
  const material = materialFor(g);
  const baseFormality = sub?.formality ?? cat.formality;
  return {
    g,
    formality: g.formality ?? Math.min(5, Math.max(1, baseFormality + (material?.formality ?? 0))),
    // Linen trousers are cooler than wool ones; accessories keep their type's warmth.
    warmth: Math.max(0.5, (sub?.warmth ?? cat.warmth) + (material && g.category !== 'accessory' ? material.warmth : 0)),
    sleeve: g.sleeve ?? sub?.sleeve ?? null,
    length: g.length ?? sub?.length ?? null,
    heel: sub?.heel ?? false,
    styles: g.styles.length ? g.styles : (sub?.styles ?? []),
    patterned: !!g.pattern && g.pattern !== 'solid',
    material,
  };
}

// ---------------------------------------------------------------- hard constraints

/** Returns true when the piece is allowed on its own (outfit-level coverage is checked later). */
export function passesItemConstraints(e: Effective, req: StyleRequest): boolean {
  const g = e.g;
  if (!g.category) return false;
  if (req.excludeIds?.includes(g.id)) return false;
  if (req.noHeels && g.category === 'shoes' && e.heel) return false;

  if (req.occasion && g.category !== 'accessory') {
    const o = RULES.occasions[req.occasion];
    if (e.formality < o.min - RULES.occasionTolerance || e.formality > o.max + RULES.occasionTolerance) return false;
  }

  if (req.weather) {
    const w = RULES.weather[req.weather];
    if (g.subcategory && (w.excludeSubcategories as readonly string[]).includes(g.subcategory)) return false;
    if (g.category === 'outerwear') {
      if (e.warmth > w.maxLayerWarmth) return false;
    } else if (g.category !== 'accessory' && g.category !== 'shoes') {
      if (e.warmth > w.maxItemWarmth) return false;
    }
  }

  const cov = req.coverage ?? 'any';
  if (cov !== 'any') {
    if (g.subcategory === 'shorts') return false;
    if (e.length === 'mini') return false;
    if (cov === 'most' && (g.category === 'dress' || g.subcategory === 'skirt')) {
      if (e.length !== 'midi' && e.length !== 'maxi') return false;
    }
  }
  return true;
}

/** Outfit-level coverage: bare arms are fine only with a sleeved layer on top. */
function passesOutfitCoverage(items: Effective[], req: StyleRequest): boolean {
  const cov = req.coverage ?? 'any';
  if (cov === 'any') return true;
  const layer = items.find((e) => e.g.category === 'outerwear' && e.sleeve !== 'sleeveless');
  if (layer) return true;
  for (const e of items) {
    if (e.g.category !== 'top' && e.g.category !== 'dress') continue;
    if (cov === 'more' && e.sleeve === 'sleeveless') return false;
    if (cov === 'most' && e.sleeve !== 'long') return false;
  }
  return true;
}

// ---------------------------------------------------------------- scoring

export function colorCompat(a: Garment, b: Garment): number {
  const ca = a.primaryColor;
  const cb = b.primaryColor;
  if (!ca || !cb) return 0.6;
  const na = isNeutral(ca);
  const nb = isNeutral(cb);
  if (na && nb) return 0.72;
  if (na || nb) return 0.85;
  if (ca === cb) return 0.72;
  const d = hueDistance(ca, cb) ?? 90;
  if (d <= 25) return 0.75;
  if (d <= 60) return 0.68;
  if (d >= 150) return 0.66;
  return 0.3;
}

export function patternCompat(a: Effective, b: Effective): number {
  if (a.patterned && b.patterned) {
    return a.g.pattern === 'stripes' && b.g.pattern === 'stripes' ? 0.15 : 0.25;
  }
  if (a.patterned || b.patterned) return 0.85;
  return 0.72;
}

/** Fabric pairing, or null when either fabric is unknown (then it simply doesn't count). */
export function fabricCompat(a: Effective, b: Effective): number | null {
  if (!a.material || !b.material) return null;
  const heavyLayer = [a, b].some((e) => e.g.category === 'outerwear' && e.material!.weight === 'heavy');
  return materialCompat(a.material, b.material, heavyLayer);
}

/**
 * Two pieces that are never worn together: a strictly-summer fabric with a strictly-winter one (linen with
 * fur), or a pairing stylists never make (satin with fleece). Shoes and accessories count too (fur boots
 * with a linen dress). Unknown fabrics never clash.
 */
export function hardClash(a: Effective, b: Effective): boolean {
  return a.g.id !== b.g.id && !!a.material && !!b.material && !!hardFabricClash(a.material, b.material);
}
const clashesWith = (e: Effective, items: Effective[]) => items.some((x) => hardClash(e, x));

/** The clashing pairs in a set of pieces, for warnings. */
export function fabricClashes(items: Effective[]): [Effective, Effective][] {
  const out: [Effective, Effective][] = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (hardClash(items[i], items[j])) out.push([items[i], items[j]]);
  return out;
}

export function pairScore(a: Effective, b: Effective): number {
  const w = RULES.pairWeights;
  const color = colorCompat(a.g, b.g);
  const pattern = patternCompat(a, b);
  const formality = 1 - Math.min(4, Math.abs(a.formality - b.formality)) / 4;
  const style = a.styles.some((s) => b.styles.includes(s)) ? 0.85 : 0.55;
  // Accessories and shoes are judged on colour and formality; fabric matters between clothes.
  const clothes = (e: Effective) => e.g.category !== 'accessory' && e.g.category !== 'shoes';
  const fabric = clothes(a) && clothes(b) ? fabricCompat(a, b) : null;
  const fw = fabric == null ? 0 : w.material;
  return (w.color * color + w.pattern * pattern + w.formality * formality + w.style * style + fw * (fabric ?? 0)) /
    (w.color + w.pattern + w.formality + w.style + fw);
}

interface Scored {
  score: number;
  reasons: Reason[];
}

function daysBetween(aIso: string, bIso: string): number {
  return Math.abs(new Date(aIso).getTime() - new Date(bIso).getTime()) / 86400000;
}

export function scoreOutfit(items: Effective[], req: StyleRequest, lockedIds: Set<string>): Scored {
  if (items.length === 0) return { score: 0, reasons: [] };
  // Pairwise compatibility (accessories count half).
  let pairSum = 0;
  let pairW = 0;
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const wt = items[i].g.category === 'accessory' || items[j].g.category === 'accessory' ? 0.5 : 1;
      pairSum += pairScore(items[i], items[j]) * wt;
      pairW += wt;
    }
  }
  const pairs = pairW ? pairSum / pairW : 0.7;

  const chromatic = new Set(items.map((e) => e.g.primaryColor).filter((c): c is string => !!c && !isNeutral(c)));
  const patterned = items.filter((e) => e.patterned);
  let penalty = Math.max(0, chromatic.size - 2) * RULES.extraColorPenalty;
  penalty += Math.max(0, patterned.length - 1) * RULES.extraPatternPenalty;

  const today = req.today ?? new Date().toISOString();
  for (const e of items) {
    if (!lockedIds.has(e.g.id) && e.g.lastWornAt && daysBetween(e.g.lastWornAt, today) < RULES.recentDays) {
      penalty += RULES.recentlyWornPenalty;
    }
  }

  // Occasion fit
  let occasion = 0.75;
  if (req.occasion) {
    const o = RULES.occasions[req.occasion];
    const relevant = items.filter((e) => e.g.category !== 'accessory');
    const fit =
      relevant.reduce((s, e) => {
        const out = e.formality < o.min ? o.min - e.formality : e.formality > o.max ? e.formality - o.max : 0;
        return s + Math.max(0, 1 - out / 1.5);
      }, 0) / Math.max(1, relevant.length);
    const styleHit = items.some((e) => e.styles.some((s) => (o.styles as string[]).includes(s)));
    occasion = Math.min(1, fit * 0.9 + (styleHit ? 0.1 : 0));
  }

  // Weather fit
  let weather = 0.75;
  let bonus = 0;
  const layer = items.find((e) => e.g.category === 'outerwear');
  if (req.weather) {
    const w = RULES.weather[req.weather];
    const clothing = items.filter((e) => ['top', 'bottom', 'dress', 'outerwear'].includes(e.g.category!));
    const warmth = clothing.reduce((s, e) => s + e.warmth, 0) + (items.some((e) => e.g.subcategory === 'scarf') ? 1 : 0);
    weather = Math.max(0, 1 - Math.abs(warmth - w.targetWarmth) / 6);
    for (const e of items) {
      if (e.g.seasons.length && !e.g.seasons.some((s) => (w.seasons as string[]).includes(s))) weather -= 0.1;
      if (e.material && ['top', 'bottom', 'dress', 'outerwear'].includes(e.g.category!) && materialOffSeason(e.material, req.weather)) weather -= RULES.offSeasonFabricPenalty;
    }
    weather = Math.max(0, weather);
    if (layer && req.weather === 'cool') bonus += RULES.layerBonus;
  }

  // Fabric clashes (linen with wool, satin with fleece…) are a real styling mistake, not a matter of taste:
  // on top of the pair score, each one costs the whole outfit.
  const clothes = items.filter((e) => ['top', 'bottom', 'dress', 'outerwear'].includes(e.g.category!));
  for (let i = 0; i < clothes.length; i++) {
    for (let j = i + 1; j < clothes.length; j++) {
      const f = fabricCompat(clothes[i], clothes[j]);
      if (f != null && f <= RULES.fabricClashAt) penalty += RULES.fabricClashPenalty;
    }
  }

  // Proven outfit formulas (Parisian stripes and jeans, off-duty leather jacket, quiet-luxury knits…).
  const look = matchLook(items.map((e) => ({ g: e.g, materialId: e.material?.id ?? null })));
  if (look) bonus += RULES.lookBonus;

  const ow = RULES.outfitWeights;
  const score = Math.max(0, pairs * ow.pairs + occasion * ow.occasion + weather * ow.weather + bonus - penalty);

  return { score: Math.round(score * 10000) / 100, reasons: explain(items, req, { occasion, weather, look: look?.id ?? null }) };
}

function explain(items: Effective[], req: StyleRequest, fits: { occasion: number; weather: number; look: string | null }): Reason[] {
  const reasons: Reason[] = [];
  if (fits.look) reasons.push({ code: 'lookFormula', params: { look: fits.look }, weight: 0.9 });
  const by = (slot: Slot) => items.find((e) => e.g.category === slot)?.g;
  const dress = by('dress');
  const top = by('top');
  const bottom = by('bottom');
  const layer = by('outerwear');

  const core = dress ? [dress, layer ?? by('shoes')].filter(Boolean) as Garment[] : ([top, bottom].filter(Boolean) as Garment[]);
  if (dress) reasons.push({ code: 'dressLed', params: { item: dress.id }, weight: 0.5 });

  if (core.length >= 2 && core[0].primaryColor && core[1].primaryColor) {
    const [a, b] = core;
    const na = isNeutral(a.primaryColor);
    const nb = isNeutral(b.primaryColor);
    if (na && nb) {
      reasons.push({ code: 'allNeutral', params: { a: a.id, b: b.id }, weight: 0.6 });
    } else if (na !== nb) {
      const neutral = na ? a : b;
      const accent = na ? b : a;
      reasons.push({ code: 'neutralBase', params: { neutral: neutral.id, accent: accent.id }, weight: 0.9 });
    } else {
      const d = hueDistance(a.primaryColor!, b.primaryColor!) ?? 90;
      if (a.primaryColor === b.primaryColor || d <= 25) reasons.push({ code: 'tonal', params: { color: a.primaryColor! }, weight: 0.8 });
      else if (d >= 150) reasons.push({ code: 'complementary', params: { a: a.id, b: b.id }, weight: 0.8 });
      else if (d <= 60) reasons.push({ code: 'analogous', params: { a: a.id, b: b.id }, weight: 0.7 });
    }
  }
  const patterned = items.filter((e) => e.patterned);
  if (patterned.length === 1) reasons.push({ code: 'singlePattern', params: { item: patterned[0].g.id }, weight: 0.75 });
  if (layer && (req.weather === 'cool' || req.weather === 'cold')) {
    reasons.push({ code: 'layered', params: { item: layer.id, weather: req.weather }, weight: 0.85 });
  } else if (req.weather && fits.weather >= 0.8) {
    reasons.push({ code: 'weatherFit', params: { weather: req.weather }, weight: 0.55 });
  }
  // Fabric: a deliberate texture pairing, or fabrics chosen for the weather.
  const clothes = items.filter((e) => e.material && ['top', 'bottom', 'dress', 'outerwear'].includes(e.g.category!));
  let bestPair: { a: Effective; b: Effective; v: number } | null = null;
  for (let i = 0; i < clothes.length; i++) {
    for (let j = i + 1; j < clothes.length; j++) {
      const v = fabricCompat(clothes[i], clothes[j]) ?? 0;
      if (v >= 0.84 && (!bestPair || v > bestPair.v)) bestPair = { a: clothes[i], b: clothes[j], v };
    }
  }
  if (bestPair) reasons.push({ code: 'fabricPair', params: { a: bestPair.a.g.id, b: bestPair.b.g.id, fa: bestPair.a.material!.id, fb: bestPair.b.material!.id }, weight: 0.82 });
  if (req.weather) {
    const suited = clothes.find((e) => materialSuitsWeather(e.material!, req.weather!));
    if (suited) reasons.push({ code: 'fabricWeather', params: { item: suited.g.id, fabric: suited.material!.id, weather: req.weather }, weight: 0.78 });
  }
  if (req.occasion && fits.occasion >= 0.85) reasons.push({ code: 'occasionFit', params: { occasion: req.occasion }, weight: 0.7 });
  if (!reasons.length && items.length >= 2) {
    const shared = items[0].styles.find((s) => items.slice(1).every((e) => e.styles.includes(s)));
    if (shared) reasons.push({ code: 'styleMatch', params: { style: shared }, weight: 0.4 });
  }
  return reasons.sort((a, b) => b.weight - a.weight);
}

// ---------------------------------------------------------------- generation

function outfitKey(items: Partial<Record<Slot, string>>): string {
  return Object.values(items).filter(Boolean).sort().join('+');
}

function toItems(list: Effective[]): Partial<Record<Slot, string>> {
  const out: Partial<Record<Slot, string>> = {};
  for (const e of list) out[e.g.category!] = e.g.id;
  return out;
}

interface Ctx {
  req: StyleRequest;
  byId: Map<string, Effective>;
  pools: Record<Slot, Effective[]>;
  locked: Partial<Record<Slot, Effective>>;
  lockedIds: Set<string>;
  warnings: WarningCode[];
}

function buildContext(closet: Garment[], req: StyleRequest): Ctx | { error: WarningCode } {
  const byId = new Map<string, Effective>();
  for (const g of closet) byId.set(g.id, effective(g));
  const warnings: WarningCode[] = [];
  const lockedReq: Partial<Record<Slot, string>> = { ...(req.locked ?? {}) };

  if (req.anchorId) {
    const a = byId.get(req.anchorId);
    if (!a) warnings.push('anchorMissing');
    else if (!a.g.category) return { error: 'anchorUncategorized' };
    else lockedReq[a.g.category] = a.g.id;
  }

  const locked: Partial<Record<Slot, Effective>> = {};
  for (const [slot, id] of Object.entries(lockedReq) as [Slot, string][]) {
    const e = id ? byId.get(id) : undefined;
    if (!e || e.g.category !== slot) continue; // ignore stale/invalid locks
    locked[slot] = e;
    if (!passesItemConstraints(e, { ...req, excludeIds: [] })) warnings.push('lockedBreaksConstraint');
  }
  // A locked dress and a locked top/bottom cannot coexist: the dress wins only if nothing else is locked.
  if (locked.dress && (locked.top || locked.bottom)) delete locked.dress;

  const pools = { top: [], bottom: [], dress: [], outerwear: [], shoes: [], accessory: [] } as Record<Slot, Effective[]>;
  for (const e of byId.values()) {
    if (!e.g.category) continue;
    if (passesItemConstraints(e, req)) pools[e.g.category].push(e);
  }
  for (const slot of Object.keys(pools) as Slot[]) {
    pools[slot].sort((a, b) => a.g.id.localeCompare(b.g.id));
  }
  const lockedIds = new Set(Object.values(locked).map((e) => e!.g.id));
  return { req, byId, pools, locked, lockedIds, warnings: [...new Set(warnings)] };
}

interface Candidate {
  items: Effective[];
  score: number;
  reasons: Reason[];
  missing: MissingPiece[];
}

function evaluate(ctx: Ctx, items: Effective[]): Scored {
  return scoreOutfit(items, ctx.req, ctx.lockedIds);
}

function complete(ctx: Ctx, core: Effective[], coreMissing: MissingPiece[]): Candidate | null {
  const { req, pools, locked } = ctx;
  let items = [...core];
  const missing = [...coreMissing];

  // Shoes
  if (locked.shoes) items.push(locked.shoes);
  else {
    let best: { e: Effective; s: number } | null = null;
    for (const e of pools.shoes) {
      if (clashesWith(e, items)) continue;
      const s = evaluate(ctx, [...items, e]).score;
      if (!best || s > best.s) best = { e, s };
    }
    if (best) items.push(best.e);
    else missing.push('shoes');
  }

  // Layer
  const needsWarm = req.weather ? RULES.weather[req.weather].requireWarmLayer : false;
  if (locked.outerwear) items.push(locked.outerwear);
  else {
    const allowLayer = !req.weather || !['warm', 'hot'].includes(req.weather);
    if (allowLayer) {
      const base = evaluate(ctx, items).score;
      let best: { e: Effective; s: number } | null = null;
      for (const e of pools.outerwear) {
        if (needsWarm && e.warmth < RULES.warmLayerMinWarmth) continue;
        if (clashesWith(e, items)) continue;
        const s = evaluate(ctx, [...items, e]).score;
        if (!best || s > best.s) best = { e, s };
      }
      if (best && (needsWarm || best.s > base + RULES.optionalLayerMargin * 100)) items.push(best.e);
      else if (needsWarm && !best) missing.push('warmLayer');
    }
  }

  // Coverage might be satisfied only with a layer; if still failing, try adding any sleeved layer.
  if (!passesOutfitCoverage(items, req)) {
    const fix = pools.outerwear.find((e) => e.sleeve !== 'sleeveless' && !items.includes(e) && !clashesWith(e, items));
    if (!items.some((e) => e.g.category === 'outerwear') && fix) items.push(fix);
    if (!passesOutfitCoverage(items, req)) return null;
  }

  // Accessory (optional)
  if (locked.accessory) items.push(locked.accessory);
  else if (pools.accessory.length && items.length) {
    let best: { e: Effective; fit: number } | null = null;
    for (const e of pools.accessory) {
      if (clashesWith(e, items)) continue;
      const fit = items.reduce((s, x) => s + pairScore(e, x), 0) / items.length;
      if (!best || fit > best.fit) best = { e, fit };
    }
    if (best && best.fit >= RULES.accessoryMinFit) items.push(best.e);
  }

  items = SLOT_ORDER.flatMap((slot) => items.filter((e) => e.g.category === slot));
  const scored = evaluate(ctx, items);
  return { items, score: scored.score, reasons: scored.reasons, missing };
}

function buildCores(ctx: Ctx): { cores: Effective[][]; missing: MissingPiece[]; complete: boolean } {
  const { pools, locked } = ctx;
  const tops = locked.top ? [locked.top] : pools.top;
  const bottoms = locked.bottom ? [locked.bottom] : pools.bottom;
  const dresses = locked.dress ? [locked.dress] : pools.dress;
  const separatesAllowed = !locked.dress;
  const dressAllowed = !locked.top && !locked.bottom;

  const cores: Effective[][] = [];
  // Linen trousers never meet a fur top, unless the user locked both.
  if (separatesAllowed) for (const t of tops) for (const b of bottoms) if (!hardClash(t, b) || (ctx.lockedIds.has(t.g.id) && ctx.lockedIds.has(b.g.id))) cores.push([t, b]);
  if (dressAllowed) for (const d of dresses) cores.push([d]);
  if (cores.length) return { cores, missing: [], complete: true };

  // Partial: no complete top+bottom or dress available.
  if (separatesAllowed && tops.length) return { cores: tops.map((t) => [t]), missing: ['bottom'], complete: false };
  if (separatesAllowed && bottoms.length) return { cores: bottoms.map((b) => [b]), missing: ['topOrDress'], complete: false };
  return { cores: [[]], missing: ['topOrDress'], complete: false };
}

function differs(a: Candidate, b: Candidate, lockedIds: Set<string>, min: number): boolean {
  const free = (c: Candidate) => new Set(c.items.filter((e) => !lockedIds.has(e.g.id)).map((e) => e.g.id));
  const fa = free(a);
  const fb = free(b);
  let diff = 0;
  for (const id of fa) if (!fb.has(id)) diff++;
  // Same core (top+bottom or dress) is never "genuinely different".
  const core = (c: Candidate) =>
    c.items.filter((e) => ['top', 'bottom', 'dress'].includes(e.g.category!)).map((e) => e.g.id).sort().join('+');
  if (core(a) === core(b) && fa.size + fb.size > 0 && !(lockedIds.size && core(a).split('+').every((id) => lockedIds.has(id)))) {
    return false;
  }
  return diff >= Math.min(min, Math.max(1, fa.size));
}

/** Most outfits one request can return; each one has a different top+bottom or dress. */
export const MAX_OUTFITS = 50;

export function generateOutfits(closet: Garment[], req: StyleRequest = {}): StyleResult {
  const max = Math.max(1, Math.min(MAX_OUTFITS, req.maxOutfits ?? 3));
  const skippedUncategorized = closet.filter((g) => !g.category).length;
  const ctx = buildContext(closet, req);
  if ('error' in ctx) {
    return {
      outfits: [{ key: '', items: {}, score: 0, complete: false, missing: [], reasons: [], warnings: [ctx.error] }],
      partial: true,
      skippedUncategorized,
    };
  }

  const { cores, missing: coreMissing, complete: coresComplete } = buildCores(ctx);
  // Rank cores by their own score first, then complete only the most promising ones.
  const rankedCores = cores
    .map((c) => ({ c, s: c.length ? evaluate(ctx, c).score : 0, k: c.map((e) => e.g.id).join('+') }))
    .sort((a, b) => b.s - a.s || a.k.localeCompare(b.k))
    .slice(0, RULES.coreBeam);

  const candidates: Candidate[] = [];
  for (const { c } of rankedCores) {
    const cand = complete(ctx, c, coreMissing);
    if (cand && cand.items.length) candidates.push(cand);
  }
  candidates.sort((a, b) => b.score - a.score || outfitKey(toItems(a.items)).localeCompare(outfitKey(toItems(b.items))));

  const chosen: Candidate[] = [];
  for (const minDiff of [2, 1]) {
    for (const cand of candidates) {
      if (chosen.length >= max) break;
      if (chosen.includes(cand)) continue;
      if (chosen.every((c) => differs(cand, c, ctx.lockedIds, minDiff))) chosen.push(cand);
    }
  }

  const closetIds = new Set(closet.map((g) => g.id));
  const outfits: OutfitSuggestion[] = chosen.map((c) => {
    const items = toItems(c.items);
    return {
      key: outfitKey(items),
      items,
      score: c.score,
      complete: coresComplete && c.missing.length === 0,
      missing: c.missing,
      reasons: c.reasons,
      warnings: ctx.warnings,
    };
  });
  const verified = validateAgainstCloset(outfits, closetIds);
  return {
    outfits: verified,
    partial: !verified.some((o) => o.complete),
    skippedUncategorized,
  };
}

/** Re-scores an arbitrary set of items (after a swap, or for a saved look). */
export function evaluateOutfit(
  closet: Garment[],
  req: StyleRequest,
  items: Partial<Record<Slot, string>>,
): OutfitSuggestion {
  const byId = new Map(closet.map((g) => [g.id, g]));
  const list = SLOT_ORDER.map((s) => items[s]).filter((id): id is string => !!id && byId.has(id)).map((id) => effective(byId.get(id)!));
  const lockedIds = new Set(Object.values(req.locked ?? {}).filter(Boolean) as string[]);
  const scored = scoreOutfit(list, req, lockedIds);
  const has = (s: Slot) => list.some((e) => e.g.category === s);
  const missing: MissingPiece[] = [];
  if (!has('dress') && !has('top')) missing.push('topOrDress');
  if (!has('dress') && !has('bottom') && has('top')) missing.push('bottom');
  if (!has('shoes')) missing.push('shoes');
  if (req.weather && RULES.weather[req.weather].requireWarmLayer) {
    if (!list.some((e) => e.g.category === 'outerwear' && e.warmth >= RULES.warmLayerMinWarmth)) missing.push('warmLayer');
  }
  const clean = toItems(list);
  return {
    key: outfitKey(clean),
    items: clean,
    score: scored.score,
    complete: missing.length === 0,
    missing,
    reasons: scored.reasons,
    warnings: fabricClashes(list).length ? ['fabricClash'] : [],
  };
}

/**
 * Alternatives for one slot, keeping every other piece fixed. Ranked best-first.
 * Used by "Swap" so the rest of the outfit is never rebuilt.
 */
export function swapOptions(
  closet: Garment[],
  req: StyleRequest,
  items: Partial<Record<Slot, string>>,
  slot: Slot,
): string[] {
  const byId = new Map(closet.map((g) => [g.id, effective(g)]));
  const others = SLOT_ORDER.filter((s) => s !== slot)
    .map((s) => items[s])
    .filter((id): id is string => !!id && byId.has(id))
    .map((id) => byId.get(id)!);
  const lockedIds = new Set(Object.values(req.locked ?? {}).filter(Boolean) as string[]);
  const current = items[slot];
  const options: { id: string; s: number }[] = [];
  for (const e of byId.values()) {
    if (e.g.category !== slot || e.g.id === current) continue;
    if (!passesItemConstraints(e, req)) continue;
    if (clashesWith(e, others)) continue;
    const all = [...others, e];
    if (!passesOutfitCoverage(all, req)) continue;
    options.push({ id: e.g.id, s: scoreOutfit(all, req, lockedIds).score });
  }
  return options.sort((a, b) => b.s - a.s || a.id.localeCompare(b.id)).map((o) => o.id);
}

/** Drops any outfit that references an id not in the closet. Also used to vet optional AI reranking. */
export function validateAgainstCloset<T extends { items: Partial<Record<Slot, string>> }>(
  outfits: T[],
  closetIds: Set<string>,
): T[] {
  return outfits.filter((o) => Object.values(o.items).every((id) => !id || closetIds.has(id)));
}
