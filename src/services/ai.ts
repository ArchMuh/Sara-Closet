/**
 * AI photos (opt-in, off by default): studio product shots and "see it on a model".
 *
 * Photos go only to the user's own Sara server (see /backend), which holds the Google Gemini API key and
 * forwards the request. The app never holds the key. Images are downscaled before upload.
 */
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Network from 'expo-network';
import { Image as RNImage } from 'react-native';

import { DETECT_VOCAB, sanitizeDetected, type DetectedItem } from '../core/detect';
import { materialOf } from '../core/material';
import type { RerankResponse } from '../core/rerank';
import { buildStylistRequest, parseStylistResponse } from '../core/stylist';
import type { Garment, OutfitSuggestion, PhotoRef, Slot, StyleRequest } from '../core/types';
import { SAMPLE_ASSETS } from '../sample/assets';
import { canMakeAiImage, chargeAiImage } from '../state/billing';
import { normalizeBaseUrl } from './lookup';
import { fileExists, fileUri } from './photos';
import { base64ToBytes } from './pixels';

export interface AiSettings {
  aiPhotos: boolean;
  lookupUrl: string;
  accessCode: string;
}

export type ModelPerson = 'woman' | 'man' | 'neutral' | 'me';

export class AiError extends Error {
  constructor(
    message: string,
    readonly kind: 'off' | 'noServer' | 'offline' | 'locked' | 'billing' | 'credits' | 'failed',
  ) {
    super(message);
  }
}

export function aiReady(s: AiSettings): boolean {
  return s.aiPhotos && !!normalizeBaseUrl(s.lookupUrl);
}

/** Local URI for a photo reference (file or bundled sample illustration). */
export function photoUri(ref: PhotoRef | null | undefined): string | null {
  if (!ref) return null;
  if (ref.kind === 'file') return fileExists(ref.path) ? fileUri(ref.path) : null;
  const mod = SAMPLE_ASSETS[ref.key];
  return mod ? (RNImage.resolveAssetSource(mod)?.uri ?? null) : null;
}

/** Downscales for upload. PNG keeps transparency (cut-outs, illustrations); photos go as JPEG. */
async function encode(uri: string, maxEdge: number): Promise<{ mimeType: string; data: string }> {
  const png = /\.png($|\?)/i.test(uri);
  const ctx = ImageManipulator.manipulate(uri);
  const ref = await ctx.renderAsync();
  if (Math.max(ref.width, ref.height) > maxEdge) ctx.resize(ref.width >= ref.height ? { width: maxEdge } : { height: maxEdge });
  const out = await (await ctx.renderAsync()).saveAsync({ format: png ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.82, base64: true });
  if (!out.base64) throw new AiError('Could not read the photo', 'failed');
  return { mimeType: png ? 'image/png' : 'image/jpeg', data: out.base64 };
}

function friendly(status: number, message: string): AiError {
  if (status === 401) return new AiError('The access code is wrong. Check it in Settings.', 'locked');
  if (/billing|quota|exceed|limit: 0|RESOURCE_EXHAUSTED|429/i.test(message)) {
    return new AiError(`Google declined the request: ${message}. The free tier may not cover image generation; billing may need to be turned on in Google AI Studio.`, 'billing');
  }
  return new AiError(message || `HTTP ${status}`, 'failed');
}

async function postJson(s: AiSettings, path: string, body: unknown): Promise<Record<string, unknown>> {
  if (!s.aiPhotos) throw new AiError('AI photos are off', 'off');
  const base = normalizeBaseUrl(s.lookupUrl);
  if (!base) throw new AiError('No Sara server is set in Settings', 'noServer');
  try {
    const st = await Network.getNetworkStateAsync();
    if (st.isConnected === false || st.isInternetReachable === false) throw new AiError('You are offline', 'offline');
  } catch (e) {
    if (e instanceof AiError) throw e;
  }
  const ctrl = new AbortController();
  // FASHN's quality model can take 1.5–3 minutes per piece; the server allows 4, so wait a little longer.
  const timer = setTimeout(() => ctrl.abort(), path === '/v1/tryon/fashn' ? 270000 : 150000);
  try {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(s.accessCode ? { 'x-sara-access': s.accessCode } : {}) },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw friendly(res.status, typeof json.error === 'string' ? json.error.slice(0, 300) : '');
    return json;
  } catch (e) {
    if (e instanceof AiError) throw e;
    if ((e as Error).name === 'AbortError') throw new AiError('Timed out. Try again.', 'failed');
    throw new AiError((e as Error).message || 'Network error', 'failed');
  } finally {
    clearTimeout(timer);
  }
}

/** Image routes cost one AI credit each, charged only when an image actually comes back. */
async function post(s: AiSettings, path: string, body: unknown): Promise<{ mimeType: string; data: string }> {
  if (!canMakeAiImage()) throw new AiError('You have no AI images left. See Plans in Settings.', 'credits');
  const img = (await postJson(s, path, body)).image as { mimeType?: unknown; data?: unknown } | undefined;
  if (!img || typeof img.data !== 'string' || !/^image\/(png|jpeg|webp)$/.test(String(img.mimeType))) {
    throw new AiError('The server returned no image', 'failed');
  }
  chargeAiImage();
  return { mimeType: String(img.mimeType), data: img.data };
}

/** Writes the returned image to a temporary JPEG and returns its URI. */
async function saveTemp(img: { mimeType: string; data: string }, prefix: string): Promise<string> {
  const ext = img.mimeType === 'image/png' ? 'png' : img.mimeType === 'image/webp' ? 'webp' : 'jpg';
  const tmp = new File(Paths.cache, `${prefix}-${Date.now().toString(36)}.${ext}`);
  tmp.create({ overwrite: true });
  tmp.writeSync(base64ToBytes(img.data));
  // Normalise to JPEG: AI shots are opaque white-background images, and JPEG keeps them small.
  const out = await (await ImageManipulator.manipulate(tmp.uri).renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
  try {
    tmp.delete();
  } catch {
    /* cache cleanup is best-effort */
  }
  return out.uri;
}

/** Studio product shot of one piece. Sends only that piece's photo (and an optional short label). */
/** What the studio shot should know about the piece beyond the photo. */
export interface StudioHints {
  label?: string | null;
  /** Cut and shape to keep, e.g. "longer curved back hem". */
  details?: string | null;
  /** Main fabric, e.g. "linen". */
  material?: string | null;
}

export async function aiStudioPhoto(s: AiSettings, sourceUri: string, hints: StudioHints = {}): Promise<string> {
  const image = await encode(sourceUri, 1024);
  const out = await post(s, '/v1/studio', {
    image,
    label: hints.label || undefined,
    details: hints.details || undefined,
    material: materialOf(hints.material)?.id ?? undefined,
  });
  return saveTemp(out, 'ai-studio');
}

/** One model wearing every piece of a look: clothes, shoes, bag and accessories. */
export async function aiTryOn(
  s: AiSettings,
  items: { slot: Slot; label: string; photo: PhotoRef | null | undefined }[],
  person: ModelPerson,
  me: { face: string | null; body: string[] } = { face: null, body: [] },
  /** The user's measurements as one line (core/body describeBody), or '' to leave the body to the model. */
  bodyText = '',
  /** The look's hairstyle or hijab in plain English (core/hair hairPrompt), or '' to leave the hair alone. */
  hair = '',
): Promise<string> {
  const payload: { slot: Slot; label: string; image: { mimeType: string; data: string } }[] = [];
  for (const it of items) {
    const uri = photoUri(it.photo);
    if (!uri) continue;
    payload.push({ slot: it.slot, label: it.label, image: await encode(uri, items.length > 4 ? 640 : 768) });
  }
  if (!payload.length) throw new AiError('None of these pieces has a photo', 'failed');
  // "On me": the user's own photos go first, only for this request (the server doesn't keep them).
  const self: { mimeType: string; data: string }[] = [];
  const hasFace = person === 'me' && !!me.face && fileExists(me.face);
  if (person === 'me') {
    // Face first, then body photos at a higher resolution so the person's shape and details survive.
    if (hasFace) self.push(await encode(fileUri(me.face!), 1024));
    for (const rel of me.body.slice(0, 2)) if (fileExists(rel)) self.push(await encode(fileUri(rel), 1536));
    if (!self.length) throw new AiError('Add a photo of yourself first', 'failed');
  }
  const out = await post(s, '/v1/tryon', { items: payload, person, ...(bodyText ? { body: bodyText.slice(0, 260) } : {}), ...(hair ? { hair: hair.slice(0, 120) } : {}), ...(self.length ? { self, selfFace: hasFace } : {}) });
  return saveTemp(out, 'ai-tryon');
}

/**
 * Changes pieces on an existing try-on photo (same person, pose and background): `changes` are new pieces
 * (with `from` naming the piece they replace, if any), `removes` are pieces taken off.
 */
export async function aiTryOnEdit(
  s: AiSettings,
  baseUri: string,
  changes: { slot: Slot; label: string; from: string | null; photo: PhotoRef | null | undefined; under?: string | null; over?: string | null }[],
  removes: { slot: Slot; label: string }[],
  face: string | null,
): Promise<string> {
  const payload: { slot: Slot; label: string; from: string | null; under: string | null; over: string | null; image: { mimeType: string; data: string } }[] = [];
  for (const c of changes) {
    const uri = photoUri(c.photo);
    if (uri) payload.push({ slot: c.slot, label: c.label, from: c.from, under: c.under ?? null, over: c.over ?? null, image: await encode(uri, 768) });
  }
  if (!payload.length && !removes.length) throw new AiError('Nothing to change', 'failed');
  const base = await encode(baseUri, 1280);
  const faceImg = face && fileExists(face) ? await encode(fileUri(face), 1024) : undefined;
  const out = await post(s, '/v1/tryon/edit', { base, face: faceImg, changes: payload, removes });
  return saveTemp(out, 'ai-tryon');
}

/**
 * FASHN: puts ONE piece on the person in `personUri` (keeps the person, pose and background). The app
 * dresses a look by calling this once per piece. `over` / `under` name the layers it goes over or under.
 */
export async function aiFashnStep(
  s: AiSettings,
  personUri: string,
  piece: { slot: Slot; label: string; photo: PhotoRef | null | undefined; over?: string | null; under?: string | null },
): Promise<string> {
  const uri = photoUri(piece.photo);
  if (!uri) throw new AiError(`No photo for ${piece.label}`, 'failed');
  const person = await encode(personUri, 1536);
  const product = await encode(uri, 1024);
  const out = await post(s, '/v1/tryon/fashn', { person, product, slot: piece.slot, label: piece.label, over: piece.over ?? undefined, under: piece.under ?? undefined });
  return saveTemp(out, 'ai-fashn');
}

/** A plain base model (simple basics, neutral pose) for FASHN "On a model"; made once and reused. */
export async function aiBaseModel(s: AiSettings, person: 'woman' | 'man' | 'neutral', bodyText = ''): Promise<string> {
  const out = await post(s, '/v1/tryon/base', { person, ...(bodyText ? { body: bodyText.slice(0, 260) } : {}) });
  return saveTemp(out, 'ai-base');
}

/** Finds and tags every piece in a photo (cheap text model; a fraction of a cent per photo). */
export async function aiAnalyze(s: AiSettings, uri: string): Promise<DetectedItem[]> {
  const image = await encode(uri, 1024);
  const json = await postJson(s, '/v1/analyze', { image, vocab: DETECT_VOCAB });
  return sanitizeDetected(json);
}

/**
 * AI stylist pass over the engine's best outfits. Sends text tags only (no photos, no closet ids) and
 * costs a fraction of a cent, so it doesn't use AI image credits. Returns a validated rerank.
 */
export async function aiStylist(s: AiSettings, looks: OutfitSuggestion[], closet: Garment[], req: StyleRequest, lang: 'en' | 'ar'): Promise<RerankResponse> {
  const { payload, keyById } = buildStylistRequest(looks, closet, req, lang);
  if (payload.outfits.length < 2) throw new AiError('Need at least two outfits', 'failed');
  return parseStylistResponse(await postJson(s, '/v1/stylist', payload), keyById);
}

export { detectedToGarment, sanitizeDetected, type DetectedItem } from '../core/detect';
