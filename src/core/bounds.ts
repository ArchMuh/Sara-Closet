import type { PixelImage } from './color';

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Fractional bounding box (0..1) of the visible pixels in a cut-out, so the garment can be framed
 * like a product shot. A few stray semi-transparent specks are ignored (rows/columns need a minimum
 * number of solid pixels). Returns null when nothing is visible.
 */
export function alphaBounds(img: PixelImage, alphaMin = 32, minRun = 2): Bounds | null {
  const { width: w, height: h, data } = img;
  const rows = new Uint32Array(h);
  const cols = new Uint32Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] >= alphaMin) {
        rows[y]++;
        cols[x]++;
      }
    }
  }
  const first = (a: Uint32Array) => a.findIndex((n) => n >= minRun);
  const last = (a: Uint32Array) => {
    for (let i = a.length - 1; i >= 0; i--) if (a[i] >= minRun) return i;
    return -1;
  };
  const x0 = first(cols);
  const y0 = first(rows);
  if (x0 < 0 || y0 < 0) return null;
  const x1 = last(cols);
  const y1 = last(rows);
  return { x: x0 / w, y: y0 / h, width: (x1 - x0 + 1) / w, height: (y1 - y0 + 1) / h };
}

/** Grows a fractional box by `margin` of its larger side on every edge, clamped to the image. */
export function padBounds(b: Bounds, margin: number): Bounds {
  const m = Math.max(b.width, b.height) * margin;
  const x = Math.max(0, b.x - m);
  const y = Math.max(0, b.y - m);
  return { x, y, width: Math.min(1, b.x + b.width + m) - x, height: Math.min(1, b.y + b.height + m) - y };
}
