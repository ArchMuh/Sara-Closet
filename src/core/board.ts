/**
 * Outfit board layout: where each real photo of a look goes on a 9:16 Story canvas. Pure.
 *
 * A tall main column holds the hero pieces (the outermost top over the bottom, or a dress); a narrower
 * side column holds the rest (inner tops, accessories, shoes at the foot). Boxes never overlap; small
 * pieces get a slight tilt so the board feels hand-made rather than a grid.
 */
import type { WornPiece } from './wear';
import type { Slot } from './types';

export const BOARD_W = 1080;
export const BOARD_H = 1920;
/** Space kept for the title above and the wordmark (and optional piece names) below. */
export const BOARD_TOP = 270;
export const BOARD_BOTTOM = 1640;
const MARGIN = 64;
const GAP = 28;

export interface BoardBox {
  id: string;
  slot: Slot;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, small (only for accessories and shoes). */
  rotate: number;
}

/** How much height a piece gets relative to the others in its column. */
const WEIGHT: Record<Slot, number> = { outerwear: 1.15, top: 1, dress: 2.2, bottom: 1.3, shoes: 0.75, accessory: 0.6 };

function stack(list: WornPiece[], x: number, w: number, tilt: boolean): BoardBox[] {
  if (!list.length) return [];
  const total = list.reduce((n, p) => n + WEIGHT[p.slot], 0);
  const avail = BOARD_BOTTOM - BOARD_TOP - GAP * (list.length - 1);
  let y = BOARD_TOP;
  return list.map((p, i) => {
    const h = Math.round((avail * WEIGHT[p.slot]) / total);
    const small = p.slot === 'accessory' || p.slot === 'shoes';
    const box = { id: p.id, slot: p.slot, x, y, w, h, rotate: tilt && small ? (i % 2 ? 4 : -4) : 0 };
    y += h + GAP;
    return box;
  });
}

/**
 * Places a look's pieces. `worn` is the order the try-on uses: tops innermost first, then the rest.
 * Pieces missing from the closet should be filtered out before calling.
 */
export function layoutBoard(worn: WornPiece[]): BoardBox[] {
  const of = (s: Slot) => worn.filter((p) => p.slot === s);
  const outer = of('outerwear');
  const tops = of('top');
  const dress = of('dress');
  const bottom = of('bottom');
  const shoes = of('shoes');
  const acc = of('accessory');

  const main: WornPiece[] = [];
  const side: WornPiece[] = [];
  // The hero of the upper body is what's seen first: the coat, else the outermost top.
  const upper = [...tops, ...outer];
  const hero = upper.pop();
  if (dress.length) {
    main.push(...dress);
    side.push(...upper.reverse());
    if (hero) side.unshift(hero);
  } else {
    if (hero) main.push(hero);
    main.push(...bottom);
    side.push(...upper.reverse());
  }
  side.push(...acc, ...shoes);

  // Nothing tall enough for a main column (only accessories, say): one centred column.
  if (!main.length) return stack(side, MARGIN + 160, BOARD_W - 2 * (MARGIN + 160), true);
  if (!side.length) return stack(main, MARGIN + 120, BOARD_W - 2 * (MARGIN + 120), false);
  const mainW = Math.round((BOARD_W - 2 * MARGIN - GAP) * 0.6);
  return [...stack(main, MARGIN, mainW, false), ...stack(side, MARGIN + mainW + GAP, BOARD_W - 2 * MARGIN - mainW - GAP, true)];
}

export interface BoardTheme {
  id: string;
  bg: string;
  text: string;
  muted: string;
  /** Light tile drawn behind each piece, so dark clothes still show on a dark board. */
  card?: string;
}

export const BOARD_THEMES: BoardTheme[] = [
  { id: 'cream', bg: '#F4EFE6', text: '#1A1A1A', muted: '#6B645A' },
  { id: 'white', bg: '#FFFFFF', text: '#111111', muted: '#6F6F6F' },
  { id: 'blush', bg: '#F2DCD5', text: '#2A1A17', muted: '#7A5A52' },
  { id: 'sage', bg: '#DDE3D5', text: '#1C2218', muted: '#5C6653' },
  { id: 'black', bg: '#111111', text: '#F5F2EC', muted: '#A39E95', card: '#EDE9E2' },
];
