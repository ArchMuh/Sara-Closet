import type { PixelImage } from './color';
import type { WornPiece } from './wear';

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
export const STORY_BACKGROUND = '#f7f3eb';
export const STORY_WORDMARK = { x: 410, y: 1556, width: 260, height: 109 };

export interface StoryFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StoryPlacement extends WornPiece {
  frame: StoryFrame;
}

/** The main garments get the larger column. Smaller pieces sit in pairs below the layers. */
export function layoutStory(pieces: WornPiece[]): StoryPlacement[] {
  if (!pieces.length) return [];
  const top = pieces.find((piece) => piece.slot === 'top');
  const primary = pieces.filter((piece) => piece === top || piece.slot === 'bottom' || piece.slot === 'dress');
  const secondary = pieces.filter((piece) => !primary.includes(piece));
  const split = primary.length > 0 && secondary.length > 0;
  const gap = 24;
  const topEdge = 250;
  const contentHeight = 1250;

  function column(group: WornPiece[], x: number, width: number, pairSmall: boolean): StoryPlacement[] {
    const rows = group.filter((p) => !pairSmall || (p.slot !== 'shoes' && p.slot !== 'accessory'))
      .map((piece) => ({ pieces: [piece], weight: 1 }));
    const small = pairSmall ? group.filter((p) => p.slot === 'shoes' || p.slot === 'accessory') : [];
    for (let i = 0; i < small.length; i += 2) rows.push({ pieces: small.slice(i, i + 2), weight: 0.62 });
    const totalWeight = rows.reduce((sum, row) => sum + row.weight, 0);
    const heightPerWeight = (contentHeight - gap * (rows.length - 1)) / totalWeight;
    let y = topEdge;
    return rows.flatMap((row) => {
      const height = Math.round(heightPerWeight * row.weight);
      const boxWidth = Math.floor((width - gap * (row.pieces.length - 1)) / row.pieces.length);
      const positions = row.pieces.map((piece, index) => ({ ...piece, frame: { x: x + index * (boxWidth + gap), y, width: boxWidth, height } }));
      y += height + gap;
      return positions;
    });
  }

  return split
    ? [...column(primary, 72, 518, false), ...column(secondary, 614, 394, true)]
    : column(pieces, 72, 936, primary.length === 0);
}

export function blankStory(): PixelImage & { data: Uint8Array<ArrayBuffer> } {
  const data = new Uint8Array(STORY_WIDTH * STORY_HEIGHT * 4);
  const color = Number.parseInt(STORY_BACKGROUND.slice(1), 16);
  const row = new Uint8Array(STORY_WIDTH * 4);
  for (let x = 0; x < row.length; x += 4) {
    row[x] = color >> 16;
    row[x + 1] = (color >> 8) & 255;
    row[x + 2] = color & 255;
    row[x + 3] = 255;
  }
  for (let y = 0; y < data.length; y += row.length) data.set(row, y);
  return { width: STORY_WIDTH, height: STORY_HEIGHT, data };
}

/** Fits a garment inside its frame and lays the transparent pixels over the board. */
export function drawStoryPhoto(canvas: PixelImage, photo: PixelImage, frame: StoryFrame) {
  const scale = Math.min(frame.width / photo.width, frame.height / photo.height);
  const width = Math.max(1, Math.round(photo.width * scale));
  const height = Math.max(1, Math.round(photo.height * scale));
  const left = frame.x + Math.floor((frame.width - width) / 2);
  const top = frame.y + Math.floor((frame.height - height) / 2);
  for (let y = 0; y < height; y++) {
    const sourceRow = Math.floor(y * photo.height / height) * photo.width;
    for (let x = 0; x < width; x++) {
      const from = (sourceRow + Math.floor(x * photo.width / width)) * 4;
      const opacity = photo.data[from + 3] / 255;
      if (opacity === 0) continue;
      const to = ((top + y) * canvas.width + left + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        canvas.data[to + channel] = Math.round(canvas.data[to + channel] * (1 - opacity) + photo.data[from + channel] * opacity);
      }
    }
  }
}
