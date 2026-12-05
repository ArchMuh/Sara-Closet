/**
 * The pieces worn in a try-on photo, and what changed since the photo was made. Pure.
 *
 * One piece per clothing slot, but several accessories (a belt, a bag and a cap together). A dress
 * replaces top + bottom, and a top or bottom replaces a dress.
 */
import type { Slot } from './types';

export interface WornPiece {
  slot: Slot;
  id: string;
}

export const MAX_ACCESSORIES = 4;
/** Tops worn together as layers (e.g. a tee under a shirt under a sweater). */
export const MAX_TOPS = 3;

/** How close to the body a top is worn: lower goes under. Unknown types sit in the middle. */
export function layerRank(subcategory: string | null | undefined): number {
  switch (subcategory) {
    case 'tank':
    case 'sportsTop':
      return 0;
    case 'tshirt':
      return 1;
    case 'shirt':
    case 'blouse':
    case 'polo':
      return 2;
    case 'sweater':
    case 'hoodie':
      return 3;
    default:
      return 2;
  }
}
/** Pieces that can't simply be taken off (something must be worn there). */
const CORE: Slot[] = ['top', 'bottom', 'dress'];
const ORDER: Slot[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];

const sorted = (list: WornPiece[]) => [...list].sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot));

export function fromItems(items: Partial<Record<Slot, string>>, extras: string[] = [], layers: string[] = []): WornPiece[] {
  const list: WornPiece[] = [];
  for (const slot of ORDER) if (items[slot]) list.push({ slot, id: items[slot]! });
  for (const id of layers.slice(0, MAX_TOPS - 1)) if (!list.some((p) => p.id === id)) list.push({ slot: 'top', id });
  for (const id of extras) if (!list.some((p) => p.id === id)) list.push({ slot: 'accessory', id });
  let accessories = 0;
  return sorted(list).filter((p) => p.slot !== 'accessory' || ++accessories <= MAX_ACCESSORIES);
}

/** Back to a saved look: one accessory and the innermost top in `items`, more accessories in `extras`, outer tops in `layers`. */
export function toItems(list: WornPiece[]): { items: Partial<Record<Slot, string>>; extras: string[]; layers: string[] } {
  const items: Partial<Record<Slot, string>> = {};
  const extras: string[] = [];
  const layers: string[] = [];
  for (const p of sorted(list)) {
    if (!items[p.slot]) items[p.slot] = p.id;
    else if (p.slot === 'accessory') extras.push(p.id);
    else if (p.slot === 'top') layers.push(p.id);
  }
  return { items, extras, layers };
}

/**
 * Adds a top as another layer, placed by `rankOf` (a shirt goes under a sweater, a sweater over a polo).
 * Returns the same list at the layer cap or if it is already worn.
 */
export function addLayer(list: WornPiece[], id: string, rankOf: (id: string) => number): WornPiece[] {
  const tops = list.filter((p) => p.slot === 'top');
  if (tops.length >= MAX_TOPS || list.some((p) => p.id === id)) return list;
  const r = rankOf(id);
  const at = tops.findIndex((p) => rankOf(p.id) > r);
  const nextTops = at < 0 ? [...tops, { slot: 'top' as Slot, id }] : [...tops.slice(0, at), { slot: 'top' as Slot, id }, ...tops.slice(at)];
  const rest = list.filter((p) => p.slot !== 'top');
  return sorted([...nextTops, ...rest]);
}

/** For a top worn with other tops: the piece right under it and right over it. */
export function layerNeighbours(list: WornPiece[], id: string): { under: string | null; over: string | null } {
  const tops = list.filter((p) => p.slot === 'top');
  const i = tops.findIndex((p) => p.id === id);
  return { under: i > 0 ? tops[i - 1].id : null, over: i >= 0 && i < tops.length - 1 ? tops[i + 1].id : null };
}

/**
 * Puts a piece on. Accessories are added (up to MAX_ACCESSORIES); anything else replaces what is in its
 * slot. `replacing` swaps one specific accessory instead of adding.
 */
export function wear(list: WornPiece[], slot: Slot, id: string, replacing?: string): WornPiece[] {
  // One layer of several tops swapped for another top: same place in the stack.
  const old = replacing ? list.find((p) => p.id === replacing) : undefined;
  if (old && old.slot === 'top' && slot === 'top' && list.filter((p) => p.slot === 'top').length > 1 && !list.some((p) => p.id === id)) {
    return list.map((p) => (p.id === replacing ? { slot, id } : p));
  }
  let next = list.filter((p) => p.id !== id && p.id !== replacing);
  if (slot === 'accessory') {
    if (next.filter((p) => p.slot === 'accessory').length >= MAX_ACCESSORIES) return list;
  } else {
    next = next.filter((p) => p.slot !== slot);
    if (slot === 'dress') next = next.filter((p) => p.slot !== 'top' && p.slot !== 'bottom');
    if (slot === 'top' || slot === 'bottom') next = next.filter((p) => p.slot !== 'dress');
  }
  return sorted([...next, { slot, id }]);
}

/**
 * Takes a piece off. Tops, bottoms and dresses can only be changed, not removed (someone must wear
 * something), except one of several layered tops.
 */
export function canRemove(p: WornPiece, list: WornPiece[] = []): boolean {
  if (p.slot === 'top') return list.filter((x) => x.slot === 'top').length > 1;
  return !CORE.includes(p.slot);
}

export function takeOff(list: WornPiece[], id: string): WornPiece[] {
  return list.filter((p) => p.id !== id || !canRemove(p, list));
}

export interface WearChanges {
  /** A new piece in place of an old one in the same slot. */
  replace: { slot: Slot; from: string; to: string }[];
  /** New pieces with nothing replaced (accessories, a layer, shoes). */
  add: WornPiece[];
  /** Pieces taken off. */
  remove: WornPiece[];
}

/** What changed between the pieces in the current photo and the pieces chosen now. */
export function changesSince(rendered: WornPiece[], now: WornPiece[]): WearChanges {
  const was = new Set(rendered.map((p) => p.id));
  const is = new Set(now.map((p) => p.id));
  const gone = rendered.filter((p) => !is.has(p.id));
  const fresh = now.filter((p) => !was.has(p.id));
  const replace: WearChanges['replace'] = [];
  const add: WornPiece[] = [];
  const used = new Set<string>();
  for (const p of fresh) {
    // Same slot, or a dress for top/bottom (and back): the new piece takes the old one's place.
    const old = gone.find(
      (g) => !used.has(g.id) && (g.slot === p.slot || (p.slot === 'dress' && (g.slot === 'top' || g.slot === 'bottom')) || (g.slot === 'dress' && (p.slot === 'top' || p.slot === 'bottom'))),
    );
    if (old && old.slot !== 'accessory') {
      used.add(old.id);
      replace.push({ slot: p.slot, from: old.id, to: p.id });
    } else add.push(p);
  }
  const remove = gone.filter((g) => !used.has(g.id));
  return { replace, add, remove };
}

export function hasChanges(c: WearChanges): boolean {
  return c.replace.length + c.add.length + c.remove.length > 0;
}

export interface DressStep {
  slot: Slot;
  id: string;
  /** The piece already on that this one goes over (layers), if any. */
  over: string | null;
  /** The piece that will later go over this one, if any. */
  under: string | null;
}

/**
 * Order to put a look on one piece at a time (FASHN dresses a photo piece by piece): the innermost top
 * (or the dress) first, then outer tops, the bottom, the coat, shoes, and accessories last. Each step
 * knows which piece it goes over or under, so layers end up in the right order.
 */
export function dressingSteps(list: WornPiece[]): DressStep[] {
  const tops = list.filter((p) => p.slot === 'top');
  const of = (s: Slot) => list.filter((p) => p.slot === s);
  const upper = [...of('dress'), ...tops, ...of('outerwear')];
  const steps: DressStep[] = upper.map((p, i) => ({ slot: p.slot, id: p.id, over: i > 0 ? upper[i - 1].id : null, under: upper[i + 1]?.id ?? null }));
  // The bottom goes on after the tops so a tucked top stays tucked; shoes and accessories last.
  const bottomAt = Math.max(0, steps.findIndex((s) => s.slot === 'outerwear'));
  const bottoms = of('bottom').map((p) => ({ slot: p.slot, id: p.id, over: null, under: null }));
  steps.splice(steps.some((s) => s.slot === 'outerwear') ? bottomAt : steps.length, 0, ...bottoms);
  for (const p of [...of('shoes'), ...of('accessory')]) steps.push({ slot: p.slot, id: p.id, over: null, under: null });
  return steps;
}
