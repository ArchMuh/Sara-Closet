import { alphaBounds, padBounds } from '../bounds';
import type { PixelImage } from '../color';

function img(w: number, h: number, solid: (x: number, y: number) => boolean): PixelImage {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[(y * w + x) * 4 + 3] = solid(x, y) ? 255 : 0;
  return { width: w, height: h, data };
}

describe('alphaBounds', () => {
  it('finds the visible garment box', () => {
    const b = alphaBounds(img(10, 20, (x, y) => x >= 2 && x <= 5 && y >= 4 && y <= 15))!;
    expect(b).toEqual({ x: 0.2, y: 0.2, width: 0.4, height: 0.6 });
  });

  it('ignores single stray pixels', () => {
    const b = alphaBounds(img(10, 10, (x, y) => (x >= 3 && x <= 6 && y >= 3 && y <= 6) || (x === 0 && y === 9)))!;
    expect(b).toEqual({ x: 0.3, y: 0.3, width: 0.4, height: 0.4 });
  });

  it('returns null for a fully transparent image', () => {
    expect(alphaBounds(img(8, 8, () => false))).toBeNull();
  });
});

describe('padBounds', () => {
  it('adds a margin and clamps to the image', () => {
    const p = padBounds({ x: 0.02, y: 0.5, width: 0.5, height: 0.4 }, 0.1);
    expect(p.x).toBe(0);
    expect(p.y).toBeCloseTo(0.45);
    expect(p.width).toBeCloseTo(0.57);
    expect(p.height).toBeCloseTo(0.5);
  });
});
