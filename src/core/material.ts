/**
 * Fabrics: what the AI (or a care label) says a piece is made of, and how that changes styling.
 * Pure, so the outfit engine and its tests can use it. `Garment.material` stays free text (a tag can say
 * "55% linen 45% cotton"); `materialOf` reads the main fabric out of it.
 */

/** Feel of the surface: pairing different ones (smooth silk with chunky knit) adds interest. */
export type Texture = 'crisp' | 'smooth' | 'sheen' | 'soft' | 'textured' | 'rugged' | 'sheer' | 'technical';

export interface MaterialInfo {
  id: string;
  /** Added to the piece type's warmth (linen trousers are cooler than wool ones). */
  warmth: number;
  /** Added to the type's formality when the user hasn't set one (a silk shirt dresses up). */
  formality: number;
  texture: Texture;
  /** 'light' fabrics are for heat, 'heavy' ones for cold; 'any' works all year. */
  weight: 'light' | 'mid' | 'heavy';
  /** Dressy fabrics clash with very casual ones (sequins with fleece). */
  register: 'luxe' | 'everyday' | 'casual';
  /** Words that identify it in free text (English and Arabic). */
  words: string[];
  /**
   * Strictly one season: 'summer' fabrics (linen, crochet, raffia) and 'winter' ones (fur, shearling, down)
   * are never worn together, whatever the layering.
   */
  season?: 'summer' | 'winter';
}

export const MATERIALS: MaterialInfo[] = [
  { id: 'linen', warmth: -1, formality: 0, texture: 'crisp', weight: 'light', register: 'everyday', words: ['linen', 'lin', 'kattan', 'كتان'], season: 'summer' },
  { id: 'cotton', warmth: 0, formality: 0, texture: 'crisp', weight: 'mid', register: 'everyday', words: ['cotton', 'coton', 'algodón', 'algodon', 'poplin', 'oxford', 'twill', 'قطن'] },
  { id: 'seersucker', warmth: -1, formality: -0.5, texture: 'textured', weight: 'light', register: 'casual', words: ['seersucker'], season: 'summer' },
  { id: 'crochet', warmth: -0.5, formality: -0.5, texture: 'textured', weight: 'light', register: 'casual', words: ['crochet', 'kroshe', 'كروشيه'], season: 'summer' },
  { id: 'raffia', warmth: 0, formality: -0.5, texture: 'rugged', weight: 'light', register: 'casual', words: ['raffia', 'straw', 'wicker', 'rattan', 'jute', 'قش'], season: 'summer' },
  { id: 'mesh', warmth: -1, formality: -0.5, texture: 'sheer', weight: 'light', register: 'casual', words: ['mesh', 'fishnet', 'شبك'] },
  { id: 'silk', warmth: -0.5, formality: 0.5, texture: 'sheen', weight: 'light', register: 'luxe', words: ['silk', 'soie', 'seda', 'حرير'] },
  { id: 'satin', warmth: -0.5, formality: 0.5, texture: 'sheen', weight: 'light', register: 'luxe', words: ['satin', 'saten', 'ساتان'] },
  { id: 'chiffon', warmth: -1, formality: 0.5, texture: 'sheer', weight: 'light', register: 'luxe', words: ['chiffon', 'georgette', 'organza', 'tulle', 'شيفون'] },
  { id: 'lace', warmth: -0.5, formality: 0.5, texture: 'sheer', weight: 'light', register: 'luxe', words: ['lace', 'dentelle', 'encaje', 'دانتيل'] },
  { id: 'viscose', warmth: -0.5, formality: 0, texture: 'smooth', weight: 'light', register: 'everyday', words: ['viscose', 'rayon', 'lyocell', 'tencel', 'modal', 'cupro', 'فسكوز'] },
  { id: 'jersey', warmth: 0, formality: -0.5, texture: 'soft', weight: 'mid', register: 'casual', words: ['jersey', 'knit jersey', 'elastane', 'spandex', 'جيرسيه'] },
  { id: 'polyester', warmth: 0, formality: 0, texture: 'smooth', weight: 'mid', register: 'everyday', words: ['polyester', 'poliéster', 'poliester', 'acrylic', 'acrílico', 'polyamide', 'بوليستر'] },
  { id: 'denim', warmth: 0, formality: -0.5, texture: 'rugged', weight: 'mid', register: 'casual', words: ['denim', 'jean', 'جينز', 'دنيم'] },
  { id: 'knit', warmth: 1, formality: -0.5, texture: 'textured', weight: 'heavy', register: 'everyday', words: ['knit', 'knitted', 'cable', 'chunky', 'تريكو'] },
  { id: 'wool', warmth: 1, formality: 0.5, texture: 'textured', weight: 'heavy', register: 'everyday', words: ['wool', 'laine', 'lana', 'merino', 'mohair', 'alpaca', 'صوف'] },
  { id: 'cashmere', warmth: 1, formality: 0.5, texture: 'soft', weight: 'heavy', register: 'luxe', words: ['cashmere', 'cachemire', 'كشمير'] },
  { id: 'tweed', warmth: 1, formality: 0.5, texture: 'textured', weight: 'heavy', register: 'everyday', words: ['tweed', 'boucle', 'bouclé', 'تويد'], season: 'winter' },
  { id: 'corduroy', warmth: 1, formality: -0.5, texture: 'textured', weight: 'heavy', register: 'casual', words: ['corduroy', 'cord', 'velours côtelé', 'قطيفة مضلعة'], season: 'winter' },
  { id: 'velvet', warmth: 1, formality: 1, texture: 'sheen', weight: 'heavy', register: 'luxe', words: ['velvet', 'velours', 'terciopelo', 'مخمل', 'قطيفة'], season: 'winter' },
  { id: 'fleece', warmth: 1, formality: -1, texture: 'soft', weight: 'heavy', register: 'casual', words: ['fleece', 'polar', 'فليس'], season: 'winter' },
  { id: 'fur', warmth: 2, formality: 1, texture: 'textured', weight: 'heavy', register: 'luxe', words: ['fur', 'faux fur', 'furry', 'mink', 'fox fur', 'فرو', 'فراء'], season: 'winter' },
  { id: 'shearling', warmth: 2, formality: 0, texture: 'textured', weight: 'heavy', register: 'everyday', words: ['shearling', 'sherpa', 'sheepskin', 'teddy', 'borg', 'faux shearling'], season: 'winter' },
  { id: 'down', warmth: 2, formality: -1, texture: 'technical', weight: 'heavy', register: 'casual', words: ['puffer', 'down-filled', 'down jacket', 'down coat', 'down vest', 'duvet coat', 'منفوخ'], season: 'winter' },
  { id: 'sweat', warmth: 0.5, formality: -1, texture: 'soft', weight: 'mid', register: 'casual', words: ['sweatshirt fabric', 'french terry', 'terry', 'sweat', 'brushed fleece', 'loopback'] },
  { id: 'leather', warmth: 0.5, formality: 0, texture: 'smooth', weight: 'heavy', register: 'everyday', words: ['leather', 'cuir', 'cuero', 'piel', 'جلد'] },
  { id: 'suede', warmth: 0.5, formality: 0, texture: 'soft', weight: 'heavy', register: 'everyday', words: ['suede', 'nubuck', 'شمواه', 'سويد'] },
  { id: 'nylon', warmth: 0, formality: -1, texture: 'technical', weight: 'mid', register: 'casual', words: ['nylon', 'technical', 'gore-tex', 'softshell', 'نايلون'] },
  { id: 'sequin', warmth: 0, formality: 1, texture: 'sheen', weight: 'mid', register: 'luxe', words: ['sequin', 'sequins', 'paillette', 'lamé', 'metallic', 'ترتر'] },
];

export const MATERIAL_BY_ID: Record<string, MaterialInfo> = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));
export const MATERIAL_IDS = MATERIALS.map((m) => m.id);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The main fabric named in free text, or null. With a composition ("30% silk 70% cotton") the largest share
 * wins; otherwise the first fabric mentioned does.
 */
export function materialOf(text: string | null | undefined): MaterialInfo | null {
  if (!text) return null;
  const s = text.toLowerCase();
  if (MATERIAL_BY_ID[s.trim()]) return MATERIAL_BY_ID[s.trim()];
  // "Faux fur" / "faux leather" is styled like the real thing, whatever fibre it's made of.
  const faux = /faux[\s-]+(fur|shearling|leather|suede)/.exec(s);
  if (faux) return MATERIAL_BY_ID[faux[1]];
  let best: { m: MaterialInfo; share: number; at: number } | null = null;
  for (const m of MATERIALS) {
    for (const w of m.words) {
      // Arabic has no word boundaries in \b terms; match it as a plain substring.
      const re = /[a-z]/.test(w) ? new RegExp(`(?:^|[^a-zà-ÿ])${escape(w)}(?:s|es)?(?![a-zà-ÿ])`, 'i') : new RegExp(escape(w));
      const hit = re.exec(s);
      if (!hit) continue;
      const pct = /(\d{1,3})\s*%\s*$/.exec(s.slice(0, hit.index + 1).replace(/[^\d%\s]+$/, '')) ?? /^[^\d]{0,3}(\d{1,3})\s*%/.exec(s.slice(hit.index + hit[0].length));
      const share = pct ? Number(pct[1]) : -1;
      const at = hit.index;
      if (!best || share > best.share || (share === best.share && at < best.at)) best = { m, share, at };
    }
  }
  return best?.m ?? null;
}

/** Pairs that are never worn together, whatever the layering (fabric ids, sorted, joined by '+'). */
const NEVER: Record<string, true> = {
  'fleece+satin': true,
  'fleece+sequin': true,
  'fleece+silk': true,
  'fleece+velvet': true,
  'fleece+lace': true,
  'fleece+chiffon': true,
  'satin+sweat': true,
  'sequin+sweat': true,
  'chiffon+sweat': true,
  'down+sequin': true,
  'down+velvet': true,
  'down+fur': true,
  'fur+sweat': true,
  'fleece+fur': true,
  'fur+nylon': true,
  'fur+shearling': true,
  'fur+mesh': true,
  'mesh+wool': true,
  'cashmere+mesh': true,
};

/**
 * A hard fabric clash: a strictly-summer fabric with a strictly-winter one (linen with fur, crochet with
 * shearling, raffia with tweed), or a pairing stylists never make (satin with fleece, fur with a puffer).
 * The engine never builds an outfit with one. Returns the reason, or null.
 */
export function hardFabricClash(a: MaterialInfo, b: MaterialInfo): 'season' | 'register' | null {
  if (a.season && b.season && a.season !== b.season) return 'season';
  if (NEVER[[a.id, b.id].sort().join('+')]) return 'register';
  return null;
}

const SMOOTH: Texture[] = ['smooth', 'sheen', 'crisp', 'sheer'];

/**
 * How well two fabrics go together, 0..1 (0.72 is "fine"). Encodes common stylist rules:
 * - summer-weight with winter-weight clashes (linen with tweed), except a heavy layer over a light piece;
 * - dressy with very casual clashes (satin with fleece), though denim with silk is a classic high-low mix;
 * - the same rugged fabric head to toe (denim on denim, leather on leather) is hard to pull off;
 * - contrasting textures (silk with knit, leather with cashmere) look considered.
 */
export function materialCompat(a: MaterialInfo, b: MaterialInfo, layerIsHeavy = false): number {
  if (hardFabricClash(a, b)) return 0.1;
  const key = [a.id, b.id].sort().join('+');
  const CLASSIC: Record<string, number> = {
    'denim+silk': 0.9,
    'denim+satin': 0.86,
    'cashmere+denim': 0.9,
    'cashmere+leather': 0.9,
    'knit+leather': 0.88,
    'leather+silk': 0.88,
    'silk+wool': 0.9,
    'cashmere+silk': 0.9,
    'cotton+linen': 0.88,
    'linen+linen': 0.84,
    'linen+silk': 0.86,
    'denim+knit': 0.86,
    'denim+suede': 0.86,
    'cotton+denim': 0.82,
    'lace+wool': 0.84,
    'tweed+silk': 0.86,
    'velvet+silk': 0.84,
    'knit+silk': 0.86,
    'knit+satin': 0.84,
    'denim+fur': 0.86,
    'fur+silk': 0.88,
    'fur+satin': 0.88,
    'fur+leather': 0.84,
    'cashmere+fur': 0.86,
    'denim+shearling': 0.88,
    'knit+shearling': 0.86,
    'down+knit': 0.84,
    'down+denim': 0.82,
    'crochet+denim': 0.84,
    'crochet+linen': 0.84,
    'cotton+raffia': 0.84,
    'linen+raffia': 0.88,
    'denim+sweat': 0.84,
  };
  if (CLASSIC[key]) return CLASSIC[key];
  if (a.id === b.id && (a.texture === 'rugged' || a.id === 'leather' || a.id === 'suede' || a.id === 'velvet' || a.id === 'corduroy')) return 0.35;
  const regs = [a.register, b.register];
  if (regs.includes('luxe') && regs.includes('casual')) {
    // Silk with denim is a classic high-low mix; satin with fleece is not.
    return a.texture === 'rugged' || b.texture === 'rugged' ? 0.8 : 0.4;
  }
  const weights = [a.weight, b.weight];
  if (weights.includes('light') && weights.includes('heavy')) {
    // A wool coat over a silk blouse is normal; linen trousers with a chunky sweater are not.
    // Linen is strictly warm-weather: even a wool coat over it reads as mixed seasons.
    const summerOnly = (m: MaterialInfo) => m.season === 'summer';
    if (layerIsHeavy && !summerOnly(a) && !summerOnly(b)) return 0.7;
    return a.register === 'luxe' || b.register === 'luxe' ? 0.55 : 0.4;
  }
  if (a.texture === 'technical' || b.texture === 'technical') return a.texture === b.texture ? 0.75 : 0.6;
  const smoothA = SMOOTH.includes(a.texture);
  const smoothB = SMOOTH.includes(b.texture);
  if (smoothA !== smoothB) return 0.8; // texture contrast
  return 0.72;
}

/** True when a fabric is a poor fit for the weather band (linen in the cold, wool in the heat). */
export function materialOffSeason(m: MaterialInfo, weather: string): boolean {
  // Strictly-seasonal fabrics are out of place a step earlier: linen on a cool day, fur on a mild one.
  if (m.season === 'summer') return weather === 'cold' || weather === 'cool';
  if (m.season === 'winter') return weather === 'hot' || weather === 'warm' || weather === 'mild';
  if (m.weight === 'light') return weather === 'cold';
  if (m.weight === 'heavy') return weather === 'hot' || weather === 'warm';
  return false;
}

/** True when a fabric is especially good for the weather (breathable in heat, cosy in cold). */
export function materialSuitsWeather(m: MaterialInfo, weather: string): boolean {
  if (weather === 'hot' || weather === 'warm') return ['linen', 'cotton', 'seersucker', 'silk', 'chiffon', 'viscose', 'crochet'].includes(m.id);
  if (weather === 'cold' || weather === 'cool') return m.weight === 'heavy' && m.id !== 'leather' && m.id !== 'suede';
  return false;
}

/**
 * The piece's fabric: from its material field first, then its name ("Faux fur coat", "Linen shirt"),
 * then what its type almost always is (jeans are denim, a puffer is down-filled). "Study the fabric
 * first": the engine can only keep linen away from fur if it knows which piece is which.
 */
const TYPE_FABRIC: Record<string, string> = { jeans: 'denim', denimJacket: 'denim', puffer: 'down', hoodie: 'sweat', tshirt: 'jersey', tank: 'jersey', leggings: 'jersey', sportsTop: 'nylon' };
export function materialFor(g: { material?: string | null; name?: string | null; subcategory?: string | null }): MaterialInfo | null {
  return materialOf(g.material) ?? materialOf(g.name) ?? (g.subcategory && TYPE_FABRIC[g.subcategory] ? MATERIAL_BY_ID[TYPE_FABRIC[g.subcategory]] : null);
}

