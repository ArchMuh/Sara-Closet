/**
 * Persistent photo storage. Everything lives under <documents>/sara/ — never just the camera cache.
 * Paths stored in the database are RELATIVE to the documents directory so they survive app updates
 * (absolute container paths change on iOS).
 */
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { alphaBounds, padBounds } from '../core/bounds';
import type { CropRect, PhotoRef } from '../core/types';
import { readPixels } from './pixels';
import { SAMPLE_ASSETS } from '../sample/assets';

const ROOT = 'sara';
const CLOSET = `${ROOT}/closet`;
const LOOKS = `${ROOT}/looks`;
/** The user's own photos for "On me" try-on. Only on this phone; removed by Delete everything. */
const ME = `${ROOT}/me`;

function dir(rel: string): Directory {
  return new Directory(Paths.document, rel);
}

export function ensureDirs() {
  for (const rel of [ROOT, CLOSET, LOOKS, ME]) {
    const d = dir(rel);
    if (!d.exists) d.create({ intermediates: true, idempotent: true });
  }
}

export function itemDir(itemId: string): string {
  return `${CLOSET}/${itemId}`;
}

/**
 * Sizes the picker already reported, so an import can resize while decoding once instead of decoding the
 * full-resolution photo twice (that second pass was most of the multi-second wait on a 12–48 MP photo).
 */
const knownSizes = new Map<string, { width: number; height: number }>();
export function rememberSize(uri: string, width: number | undefined, height: number | undefined) {
  if (width && height) knownSizes.set(uri, { width, height });
  if (knownSizes.size > 20) knownSizes.delete(knownSizes.keys().next().value!);
}

/** Opens a photo capped to `maxEdge` on its long side, decoding it only once when the size is known. */
async function renderCapped(uri: string, maxEdge: number) {
  const ctx = ImageManipulator.manipulate(uri);
  const known = knownSizes.get(uri);
  if (known) {
    if (Math.max(known.width, known.height) > maxEdge) ctx.resize(known.width >= known.height ? { width: maxEdge } : { height: maxEdge });
    const ref = await ctx.renderAsync();
    if (Math.max(ref.width, ref.height) <= maxEdge * 1.05) return ref;
    // The reported size was wrong (e.g. rotated): fall back to capping from the decoded size.
    const again = ImageManipulator.manipulate(uri);
    again.resize(ref.width >= ref.height ? { width: maxEdge } : { height: maxEdge });
    return again.renderAsync();
  }
  const ref = await ctx.renderAsync();
  if (Math.max(ref.width, ref.height) <= maxEdge) return ref;
  ctx.resize(ref.width >= ref.height ? { width: maxEdge } : { height: maxEdge });
  return ctx.renderAsync();
}

/** Stores a photo of the user for "On me" try-on (downscaled; orientation fixed). Returns its relative path. */
export async function importMePhoto(sourceUri: string): Promise<string> {
  ensureDirs();
  const saved = await (await renderCapped(sourceUri, 1600)).saveAsync({ format: SaveFormat.JPEG, compress: 0.88 });
  const rel = `${ME}/me-${Date.now().toString(36)}.jpg`;
  new File(saved.uri).copySync(new File(Paths.document, rel));
  return rel;
}

/** Stores a "see it on a model" photo for a saved look; returns its relative path. */
export function importLookPhoto(outfitId: string, tmpUri: string): string {
  ensureDirs();
  const rel = `${LOOKS}/${outfitId}-${Date.now().toString(36)}.jpg`;
  new File(tmpUri).copySync(new File(Paths.document, rel));
  return rel;
}

export function deleteFile(rel: string | null | undefined) {
  if (!rel) return;
  try {
    const f = new File(Paths.document, rel);
    if (f.exists) f.delete();
  } catch {
    /* best-effort */
  }
}

export function fileUri(rel: string): string {
  return new File(Paths.document, rel).uri;
}

export function fileExists(rel: string | null | undefined): boolean {
  if (!rel) return false;
  try {
    return new File(Paths.document, rel).exists;
  } catch {
    return false;
  }
}

/** Image source for <Image>, or null when the file is missing (broken reference). */
export function photoSource(ref: PhotoRef | null | undefined): { uri: string } | number | null {
  if (!ref) return null;
  if (ref.kind === 'asset') return SAMPLE_ASSETS[ref.key] ?? null;
  return fileExists(ref.path) ? { uri: fileUri(ref.path) } : null;
}

function stamp() {
  return Date.now().toString(36);
}

/**
 * Copies a captured/picked photo into the item's folder, normalising orientation and capping size.
 * Returns the relative path of the stored original.
 */
export async function importOriginal(itemId: string, sourceUri: string): Promise<{ path: string; width: number; height: number }> {
  ensureDirs();
  const d = dir(itemDir(itemId));
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  const saved = await (await renderCapped(sourceUri, 2048)).saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
  const rel = `${itemDir(itemId)}/original-${stamp()}.jpg`;
  new File(saved.uri).copySync(new File(Paths.document, rel));
  return { path: rel, width: saved.width, height: saved.height };
}

/** Crops a photo to a fractional box (plus a margin) and returns a temporary JPEG URI. */
export async function cropToTemp(uri: string, box: CropRect, pad = 0.04): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  const ref = await ctx.renderAsync();
  const x0 = Math.max(0, box.x - pad);
  const y0 = Math.max(0, box.y - pad);
  const x1 = Math.min(1, box.x + box.width + pad);
  const y1 = Math.min(1, box.y + box.height + pad);
  const originX = Math.round(x0 * ref.width);
  const originY = Math.round(y0 * ref.height);
  ctx.crop({ originX, originY, width: Math.max(8, Math.round(x1 * ref.width) - originX), height: Math.max(8, Math.round(y1 * ref.height) - originY) });
  const out = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
  return out.uri;
}

/** Stores a background-removed PNG produced by the native module. */
export async function importCutout(itemId: string, tmpUri: string): Promise<string> {
  const rel = `${itemDir(itemId)}/cutout-${stamp()}.png`;
  new File(tmpUri).copySync(new File(Paths.document, rel));
  try {
    new File(tmpUri).delete();
  } catch {
    /* temp file cleanup is best-effort */
  }
  return rel;
}

/** Stores an AI studio photo (from a temporary file) in the item's folder. */
export async function importAiPhoto(itemId: string, tmpUri: string): Promise<{ path: string; width: number; height: number }> {
  const rel = `${itemDir(itemId)}/ai-${stamp()}.jpg`;
  new File(tmpUri).copySync(new File(Paths.document, rel));
  try {
    new File(tmpUri).delete();
  } catch {
    /* temp file cleanup is best-effort */
  }
  const ref = await ImageManipulator.manipulate(fileUri(rel)).renderAsync();
  return { path: rel, width: ref.width, height: ref.height };
}

/**
 * Crops a transparent cut-out to the garment plus a small margin, so it sits centred in a product tile
 * instead of floating somewhere in the original frame. Returns the (possibly new) path and its size.
 */
export async function trimToSubject(itemId: string, rel: string): Promise<{ path: string; width: number; height: number }> {
  const ctx = ImageManipulator.manipulate(fileUri(rel));
  const full = await ctx.renderAsync();
  const W = full.width;
  const H = full.height;
  const bounds = alphaBounds(await readPixels(fileUri(rel), 256));
  if (!bounds) throw new Error('No garment was found in the cut-out.');
  const p = padBounds(bounds, 0.03);
  const originX = Math.floor(p.x * W);
  const originY = Math.floor(p.y * H);
  const width = Math.min(W - originX, Math.ceil(p.width * W));
  const height = Math.min(H - originY, Math.ceil(p.height * H));
  if (width * height > W * H * 0.94 || width < 16 || height < 16) return { path: rel, width: W, height: H };
  ctx.crop({ originX, originY, width, height });
  const out = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.PNG });
  const next = `${itemDir(itemId)}/cutout-${stamp()}.png`;
  new File(out.uri).copySync(new File(Paths.document, next));
  try {
    new File(Paths.document, rel).delete();
  } catch {
    /* the untrimmed cut-out is pruned later anyway */
  }
  return { path: next, width, height };
}

/** Renders the display image (crop applied) from the original or the cut-out. */
export async function renderDisplay(itemId: string, sourceRel: string, crop: CropRect | null): Promise<string> {
  const isPng = sourceRel.endsWith('.png');
  const ctx = ImageManipulator.manipulate(fileUri(sourceRel));
  const full = await ctx.renderAsync();
  if (crop) {
    const originX = Math.max(0, Math.round(crop.x * full.width));
    const originY = Math.max(0, Math.round(crop.y * full.height));
    const width = Math.min(full.width - originX, Math.round(crop.width * full.width));
    const height = Math.min(full.height - originY, Math.round(crop.height * full.height));
    if (width > 8 && height > 8) ctx.crop({ originX, originY, width, height });
  }
  const ref = await ctx.renderAsync();
  if (Math.max(ref.width, ref.height) > 1400) {
    ctx.resize(ref.width >= ref.height ? { width: 1400 } : { height: 1400 });
  }
  const out = await (await ctx.renderAsync()).saveAsync({ format: isPng ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.88 });
  const rel = `${itemDir(itemId)}/display-${stamp()}.${isPng ? 'png' : 'jpg'}`;
  new File(out.uri).copySync(new File(Paths.document, rel));
  return rel;
}

/** Deletes files in the item folder that are no longer referenced. */
export function pruneItemFiles(itemId: string, keep: (string | null | undefined)[]) {
  const d = dir(itemDir(itemId));
  if (!d.exists) return;
  const keepNames = new Set(keep.filter(Boolean).map((p) => p!.split('/').pop()));
  for (const entry of d.list()) {
    if (entry instanceof File && !keepNames.has(entry.name)) {
      try {
        entry.delete();
      } catch {
        /* ignore */
      }
    }
  }
}

export function deleteItemFiles(itemId: string) {
  const d = dir(itemDir(itemId));
  try {
    if (d.exists) d.delete();
  } catch {
    /* ignore */
  }
}

/** Removes item folders that have no database row (e.g. an add flow that was abandoned). */
export function removeOrphans(knownIds: Set<string>, activeDraftId: string | null) {
  const d = dir(CLOSET);
  if (!d.exists) return;
  for (const entry of d.list()) {
    if (entry instanceof Directory && !knownIds.has(entry.name) && entry.name !== activeDraftId) {
      try {
        entry.delete();
      } catch {
        /* ignore */
      }
    }
  }
}

export function deleteAllPhotos() {
  const d = dir(ROOT);
  try {
    if (d.exists) d.delete();
  } catch {
    /* ignore */
  }
  ensureDirs();
}

export async function readBase64(rel: string): Promise<string | null> {
  try {
    const f = new File(Paths.document, rel);
    return f.exists ? await f.base64() : null;
  } catch {
    return null;
  }
}
