/**
 * Reads a small RGBA thumbnail of a photo, on-device, for colour/pattern/quality analysis.
 * Uses expo-image-manipulator to downscale + encode PNG, then decodes the PNG in JS (UPNG).
 */
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import UPNG from 'upng-js';

import type { PixelImage } from '../core/color';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Uint8Array(256);
for (let i = 0; i < B64.length; i++) LOOKUP[B64.charCodeAt(i)] = i;

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const len = Math.floor((clean.length * 3) / 4);
  const out = new Uint8Array(len);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = LOOKUP[clean.charCodeAt(i)];
    const b = LOOKUP[clean.charCodeAt(i + 1)];
    const c = LOOKUP[clean.charCodeAt(i + 2)];
    const d = LOOKUP[clean.charCodeAt(i + 3)];
    if (p < len) out[p++] = (a << 2) | (b >> 4);
    if (p < len) out[p++] = ((b & 15) << 4) | (c >> 2);
    if (p < len) out[p++] = ((c & 3) << 6) | d;
  }
  return out;
}

export function decodePng(bytes: Uint8Array): PixelImage {
  const img = UPNG.decode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const rgba = new Uint8Array(UPNG.toRGBA8(img)[0]);
  return { width: img.width, height: img.height, data: rgba };
}

export async function readPixels(source: Parameters<typeof ImageManipulator.manipulate>[0], size = 64): Promise<PixelImage> {
  const ctx = ImageManipulator.manipulate(source);
  const full = await ctx.renderAsync();
  ctx.resize(full.width >= full.height ? { width: size } : { height: size });
  const small = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.PNG, base64: true });
  try {
    if (!small.base64) throw new Error('No pixel data');
    return decodePng(base64ToBytes(small.base64));
  } finally {
    try {
      new File(small.uri).delete();
    } catch {
      /* Thumbnail cache cleanup is best-effort. */
    }
  }
}
