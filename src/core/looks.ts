/**
 * A library of proven outfit formulas — the repeatable combinations stylists, street-style photos and
 * well-dressed public figures keep coming back to (the Parisian Breton-and-jeans, the off-duty leather
 * jacket, quiet-luxury tonal knits…). Outfits that follow one score higher and say so.
 *
 * Pure data + matching, on-device, free. Formulas are written as generic style archetypes, not tied to
 * real people's names or photos.
 */
import { isNeutral } from './color';
import type { Garment, Slot } from './types';

export interface PieceRule {
  subs?: string[];
  materials?: string[];
  colors?: string[];
  patterns?: string[];
  /** true: neutral colour only; false: a colour, not a neutral. */
  neutral?: boolean;
}

export interface LookFormula {
  id: string;
  /** Every listed slot must be matched (a dress counts for top + bottom when the formula has `dress`). */
  pieces: Partial<Record<Slot, PieceRule>>;
  /** Several pieces must share one colour (tonal / monochrome looks). */
  tonal?: boolean;
}

const KNIT = ['sweater', 'cardigan'];
const TROUSERS = ['trousers'];
const FLAT_SMART = ['loafers', 'flats'];

export const LOOKS: LookFormula[] = [
  { id: 'parisian', pieces: { top: { patterns: ['stripes'] }, bottom: { subs: ['jeans'] }, shoes: { subs: ['flats', 'loafers', 'sneakers'] } } },
  { id: 'parisianTrench', pieces: { outerwear: { subs: ['coat'], colors: ['beige', 'camel'] }, bottom: { subs: ['jeans', 'trousers'] }, shoes: { subs: FLAT_SMART.concat('boots') } } },
  { id: 'offDuty', pieces: { outerwear: { subs: ['jacket'], materials: ['leather'] }, top: { subs: ['tshirt', 'tank'], neutral: true }, bottom: { subs: ['jeans'] } } },
  { id: 'classicDenim', pieces: { top: { subs: ['tshirt'], colors: ['white', 'ivory'] }, bottom: { subs: ['jeans'] }, shoes: { subs: ['sneakers', 'loafers', 'boots'] } } },
  { id: 'quietLuxury', pieces: { top: { subs: KNIT.concat('shirt', 'blouse'), materials: ['cashmere', 'wool', 'silk', 'knit'], neutral: true }, bottom: { subs: TROUSERS, neutral: true }, shoes: { subs: FLAT_SMART } } },
  { id: 'tonalNeutrals', tonal: true, pieces: { top: { neutral: true }, bottom: { neutral: true } } },
  { id: 'smartCasualBlazer', pieces: { outerwear: { subs: ['blazer'] }, top: { subs: ['tshirt', 'shirt', 'blouse', 'sweater'] }, bottom: { subs: ['jeans'] } } },
  { id: 'tailoring', pieces: { outerwear: { subs: ['blazer'] }, top: { subs: ['shirt', 'blouse'] }, bottom: { subs: TROUSERS }, shoes: { subs: ['loafers', 'heels', 'flats'] } } },
  { id: 'summerLinen', pieces: { top: { materials: ['linen', 'cotton'] }, bottom: { materials: ['linen'] }, shoes: { subs: ['sandals', 'flats', 'loafers', 'sneakers'] } } },
  { id: 'rivieraWhite', pieces: { top: { colors: ['white', 'ivory', 'lightBlue'], materials: ['linen', 'cotton'] }, bottom: { colors: ['white', 'ivory', 'beige', 'navy'] }, shoes: { subs: ['sandals', 'loafers', 'flats'] } } },
  { id: 'silkAndDenim', pieces: { top: { materials: ['silk', 'satin'] }, bottom: { subs: ['jeans'] } } },
  { id: 'slipSkirtKnit', pieces: { top: { subs: KNIT }, bottom: { subs: ['skirt'], materials: ['silk', 'satin'] } } },
  { id: 'knitAndBoots', pieces: { top: { subs: KNIT }, bottom: { subs: ['skirt', 'jeans'] }, shoes: { subs: ['boots'] } } },
  { id: 'cosyCoat', pieces: { outerwear: { subs: ['coat'], materials: ['wool', 'cashmere', 'tweed'] }, top: { subs: KNIT }, shoes: { subs: ['boots', 'loafers', 'sneakers'] } } },
  { id: 'denimLayers', pieces: { outerwear: { subs: ['denimJacket'] }, top: { neutral: true }, bottom: { subs: ['trousers', 'skirt', 'shorts'] } } },
  { id: 'colourPop', pieces: { top: { neutral: false }, bottom: { neutral: true }, shoes: { neutral: true } } },
  { id: 'monochromeBlack', tonal: true, pieces: { top: { colors: ['black'] }, bottom: { colors: ['black'] } } },
  { id: 'navyAndCamel', pieces: { top: { colors: ['navy', 'camel', 'beige', 'white'] }, bottom: { colors: ['navy', 'camel', 'beige'] }, outerwear: { colors: ['navy', 'camel'] } } },
  { id: 'easyDress', pieces: { dress: { subs: ['dress'] }, shoes: { subs: ['sandals', 'flats', 'sneakers'] } } },
  { id: 'dressAndJacket', pieces: { dress: { subs: ['dress'] }, outerwear: { subs: ['jacket', 'denimJacket', 'blazer'] } } },
  { id: 'eveningSheen', pieces: { top: { materials: ['silk', 'satin', 'velvet', 'sequin'] }, bottom: { subs: ['trousers', 'skirt'], neutral: true }, shoes: { subs: ['heels', 'flats'] } } },
  { id: 'sportLuxe', pieces: { top: { subs: ['hoodie', 'sweater', 'tshirt'] }, bottom: { subs: ['trousers', 'skirt'] }, shoes: { subs: ['sneakers'] } } },
  { id: 'preppy', pieces: { top: { subs: ['polo', 'shirt', 'cardigan', 'sweater'] }, bottom: { subs: ['trousers', 'skirt'], colors: ['beige', 'camel', 'navy', 'white'] }, shoes: { subs: ['loafers', 'flats'] } } },
  { id: 'modestLayers', pieces: { dress: { subs: ['abaya', 'dress', 'jumpsuit'] }, outerwear: { subs: ['cardigan', 'coat', 'blazer'] }, shoes: { subs: FLAT_SMART.concat('sneakers') } } },
];

function matches(g: Garment, r: PieceRule, materialId: string | null): boolean {
  if (r.subs && !(g.subcategory && r.subs.includes(g.subcategory))) return false;
  if (r.materials && !(materialId && r.materials.includes(materialId))) return false;
  if (r.colors && !(g.primaryColor && r.colors.includes(g.primaryColor))) return false;
  if (r.patterns && !(g.pattern && r.patterns.includes(g.pattern))) return false;
  if (r.neutral !== undefined) {
    if (!g.primaryColor || isNeutral(g.primaryColor) !== r.neutral) return false;
  }
  return true;
}

/**
 * The most specific formula this outfit follows, or null. More constrained formulas win, since following
 * "silk with denim" says more than "neutral top".
 */
export function matchLook(items: { g: Garment; materialId: string | null }[]): LookFormula | null {
  const bySlot = new Map<Slot, { g: Garment; materialId: string | null }>();
  for (const it of items) if (it.g.category) bySlot.set(it.g.category, it);
  let best: { f: LookFormula; weight: number } | null = null;
  for (const f of LOOKS) {
    let ok = true;
    let weight = 0;
    for (const [slot, rule] of Object.entries(f.pieces) as [Slot, PieceRule][]) {
      const it = bySlot.get(slot);
      if (!it || !matches(it.g, rule, it.materialId)) {
        ok = false;
        break;
      }
      weight += Object.keys(rule).length;
    }
    if (!ok) continue;
    if (f.tonal) {
      const colors = Object.keys(f.pieces).map((s) => bySlot.get(s as Slot)?.g.primaryColor);
      if (new Set(colors).size !== 1) continue;
      weight += 1;
    }
    if (!best || weight > best.weight) best = { f, weight };
  }
  return best?.f ?? null;
}
