import { COLORS, COLOR_BY_ID, type NamedColor } from './taxonomy';

export type RGB = [number, number, number];
type Lab = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function rgbToLab([r, g, b]: RGB): Lab {
  const R = srgbToLinear(r);
  const G = srgbToLinear(g);
  const B = srgbToLinear(b);
  // D65
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function deltaE(a: Lab, b: Lab): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

const PALETTE_LAB: { color: NamedColor; lab: Lab }[] = COLORS.filter(
  // gold/silver are kept for manual tagging (jewellery) but are too easily confused with beige/grey fabric.
  (c) => c.id !== 'gold' && c.id !== 'silver',
).map((color) => ({ color, lab: rgbToLab(hexToRgb(color.hex)) }));

export function nearestNamedColor(rgb: RGB): { id: string; distance: number } {
  const lab = rgbToLab(rgb);
  let best = PALETTE_LAB[0];
  let bestD = Infinity;
  for (const p of PALETTE_LAB) {
    const d = deltaE(lab, p.lab);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return { id: best.color.id, distance: bestD };
}

export interface PixelImage {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel. */
  data: Uint8Array | Uint8ClampedArray;
}

export interface ColorShare {
  id: string;
  share: number;
}

export interface PixelAnalysis {
  /** Share of the image judged to be the garment (0..1). */
  foregroundShare: number;
  colors: ColorShare[];
  /** Fraction of neighbouring garment pixels whose named color differs (0..1). */
  transitionRate: number;
  /** Ratio of horizontal-neighbour to vertical-neighbour transitions (stripes are strongly directional). */
  directionality: number;
  /** Mean luminance 0..255 of the whole image. */
  brightness: number;
  /** Mean absolute Laplacian response: low values mean blur or a featureless photo. */
  sharpness: number;
  usedAlpha: boolean;
}

function luminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Estimates garment colors from a small RGBA image.
 * - If the image has transparency (background removed), only opaque pixels count.
 * - Otherwise the background is estimated from the border ring and pixels close to it are ignored,
 *   and center pixels are weighted more (people photograph one piece, roughly centered).
 */
export function analyzePixels(img: PixelImage): PixelAnalysis {
  const { width: w, height: h, data } = img;
  const n = w * h;
  let transparent = 0;
  let lumSum = 0;
  for (let i = 0; i < n; i++) {
    if (data[i * 4 + 3] < 128) transparent++;
    lumSum += luminance(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  }
  const usedAlpha = transparent > n * 0.05;

  // Background estimate from the border ring (median of each channel).
  let bgLab: Lab | null = null;
  if (!usedAlpha) {
    const rs: number[] = [];
    const gs: number[] = [];
    const bs: number[] = [];
    const ring = Math.max(1, Math.round(Math.min(w, h) * 0.06));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x < ring || y < ring || x >= w - ring || y >= h - ring) {
          const i = (y * w + x) * 4;
          rs.push(data[i]);
          gs.push(data[i + 1]);
          bs.push(data[i + 2]);
        }
      }
    }
    const med = (a: number[]) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)];
    bgLab = rgbToLab([med(rs), med(gs), med(bs)]);
  }

  const labels: (string | null)[] = new Array(n).fill(null);
  const tally = new Map<string, number>();
  let fgWeight = 0;
  let fgCount = 0;
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      if (usedAlpha && data[i + 3] < 128) continue;
      const rgb: RGB = [data[i], data[i + 1], data[i + 2]];
      if (bgLab) {
        if (deltaE(rgbToLab(rgb), bgLab) < 14) continue;
      }
      const { id } = nearestNamedColor(rgb);
      labels[p] = id;
      const dx = (x - cx) / (w / 2);
      const dy = (y - cy) / (h / 2);
      const weight = usedAlpha ? 1 : 1.5 - Math.min(1, Math.hypot(dx, dy)) ; // 0.5 at edges, 1.5 at centre
      tally.set(id, (tally.get(id) ?? 0) + weight);
      fgWeight += weight;
      fgCount++;
    }
  }

  const colors: ColorShare[] = [...tally.entries()]
    .map(([id, wgt]) => ({ id, share: fgWeight > 0 ? wgt / fgWeight : 0 }))
    .sort((a, b) => b.share - a.share || a.id.localeCompare(b.id));

  // Transitions between neighbouring garment pixels.
  let hT = 0;
  let hN = 0;
  let vT = 0;
  let vN = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = labels[y * w + x];
      if (!a) continue;
      if (x + 1 < w) {
        const b = labels[y * w + x + 1];
        if (b) {
          hN++;
          if (b !== a) hT++;
        }
      }
      if (y + 1 < h) {
        const b = labels[(y + 1) * w + x];
        if (b) {
          vN++;
          if (b !== a) vT++;
        }
      }
    }
  }
  const hRate = hN ? hT / hN : 0;
  const vRate = vN ? vT / vN : 0;
  const transitionRate = hN + vN ? (hT + vT) / (hN + vN) : 0;
  const directionality = Math.max(hRate, vRate) / Math.max(0.001, Math.min(hRate, vRate));

  // Sharpness: mean |Laplacian| of luminance over the interior.
  let lapSum = 0;
  let lapN = 0;
  const L = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return luminance(data[i], data[i + 1], data[i + 2]);
  };
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      lapSum += Math.abs(4 * L(x, y) - L(x - 1, y) - L(x + 1, y) - L(x, y - 1) - L(x, y + 1));
      lapN++;
    }
  }

  return {
    foregroundShare: n ? fgCount / n : 0,
    colors,
    transitionRate,
    directionality,
    brightness: n ? lumSum / n : 0,
    sharpness: lapN ? lapSum / lapN : 0,
    usedAlpha,
  };
}

/** Perceptual distance between two named colours (CIE76 ΔE); null when either is unknown. */
export function colorDistance(a: string | null | undefined, b: string | null | undefined): number | null {
  const ca = a ? COLOR_BY_ID[a] : undefined;
  const cb = b ? COLOR_BY_ID[b] : undefined;
  if (!ca || !cb) return null;
  return deltaE(rgbToLab(hexToRgb(ca.hex)), rgbToLab(hexToRgb(cb.hex)));
}

export function isNeutral(colorId: string | null | undefined): boolean {
  if (!colorId) return true;
  return COLOR_BY_ID[colorId]?.neutral ?? true;
}

export function hueDistance(a: string, b: string): number | null {
  const ha = COLOR_BY_ID[a]?.hue;
  const hb = COLOR_BY_ID[b]?.hue;
  if (ha == null || hb == null) return null;
  const d = Math.abs(ha - hb) % 360;
  return d > 180 ? 360 - d : d;
}
