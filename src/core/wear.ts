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
/** Pieces that can't simply be taken off (something must be worn there). */
const CORE: Slot[] = ['top', 'bottom', 'dress'];
const ORDER: Slot[] = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];

const sorted = (list: WornPiece[]) => [...list].sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot));

export function fromItems(items: Partial<Record<Slot, string>>, extras: string[] = []): WornPiece[] {
  const list: WornPiece[] = [];
  for (const slot of ORDER) if (items[slot]) list.push({ slot, id: items[slot]! });
  for (const id of extras) if (!list.some((p) => p.id === id)) list.push({ slot: 'accessory', id });
  let accessories = 0;
  return sorted(list).filter((p) => p.slot !== 'accessory' || ++accessories <= MAX_ACCESSORIES);
}

/** Back to a saved look: one accessory in `items`, the rest in `extras`. */
export function toItems(list: WornPiece[]): { items: Partial<Record<Slot, string>>; extras: string[] } {
  const items: Partial<Record<Slot, string>> = {};
  const extras: string[] = [];
  for (const p of sorted(list)) {
    if (!items[p.slot]) items[p.slot] = p.id;
    else if (p.slot === 'accessory') extras.push(p.id);
  }
  return { items, extras };
}

/**
 * Puts a piece on. Accessories are added (up to MAX_ACCESSORIES); anything else replaces what is in its
 * slot. `replacing` swaps one specific accessory instead of adding.
 */
export function wear(list: WornPiece[], slot: Slot, id: string, replacing?: string): WornPiece[] {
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

/** Takes a piece off. Tops, bottoms and dresses can only be changed, not removed (someone must wear something). */
export function canRemove(p: WornPiece): boolean {
  return !CORE.includes(p.slot);
}

export function takeOff(list: WornPiece[], id: string): WornPiece[] {
  return list.filter((p) => p.id !== id || !canRemove(p));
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
