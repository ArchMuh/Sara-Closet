/**
 * Steps of the add / edit flow that touch storage. Each step persists files immediately so a failure in a
 * later step (recognition, lookup, a crash) never loses the photo.
 */
import { CONFIDENT, type GarmentSuggestions } from '../core/suggestions';
import { SUBCATEGORY_BY_ID } from '../core/taxonomy';
import type { Garment } from '../core/types';
import { aiAnalyze, aiReady, aiStudioPhoto, detectedToGarment, type AiSettings, type DetectedItem, type StudioHints } from '../services/ai';
import { cropToTemp, deleteItemFiles, fileExists, fileUri, importAiPhoto, importCutout, importOriginal, pruneItemFiles, renderDisplay, trimToSubject } from '../services/photos';
import { analyzeGarmentPhoto } from '../services/recognition';
import { SaraVision } from '../../modules/sara-vision';
import { emptyGarment, getDraft, newItemId, setDraft, takeConsiderIntent, updateDraft, updateDraftGarment, type Draft } from './draft';

/** Details from a scanned tag or product, waiting for the photo the user is about to take (10 min). */
let pending: { patch: Partial<Garment>; at: number } | null = null;
export function setPendingDetails(patch: Partial<Garment> | null) {
  pending = patch ? { patch, at: Date.now() } : null;
}
function takePending(): Partial<Garment> {
  const p = pending && Date.now() - pending.at < 10 * 60 * 1000 ? pending.patch : {};
  pending = null;
  return p;
}

/**
 * New piece from a product photo found by a lookup (already a clean shop image, so no studio step):
 * details are filled from the product, the photo is stored, and the AI or on-device tagging adds the rest.
 */
export async function startProductDraft(imageUri: string, patch: Partial<Garment>, ai?: AiSettings): Promise<void> {
  const id = newItemId();
  const orig = await importOriginal(id, imageUri);
  setDraft({
    id,
    mode: 'new',
    consider: takeConsiderIntent(),
    originalPath: orig.path,
    originalSize: { width: orig.width, height: orig.height },
    cutoutPath: null,
    useCutout: false,
    crop: null,
    displayPath: null,
    suggestions: null,
    analyzing: false,
    garment: { ...emptyGarment(id, orig.path), ...patch },
    base: null,
  });
  await commitPhoto();
  analyzeDraft();
  if (ai && aiReady(ai)) {
    aiAnalyze(ai, fileUri(orig.path))
      .then((items) => {
        const d = getDraft();
        if (d?.id === id && items[0]) updateDraftGarment(fillFromDetected(d.garment, items[0]));
      })
      .catch(() => undefined);
  }
}

/** New piece from a camera/library URI. */
export async function startNewDraft(sourceUri: string, ai?: AiSettings): Promise<Draft> {
  const id = newItemId();
  const orig = await importOriginal(id, sourceUri);
  const d: Draft = {
    id,
    mode: 'new',
    consider: takeConsiderIntent(),
    originalPath: orig.path,
    originalSize: { width: orig.width, height: orig.height },
    cutoutPath: null,
    useCutout: false,
    crop: null,
    displayPath: null,
    suggestions: null,
    analyzing: false,
    garment: { ...emptyGarment(id, orig.path), ...takePending() },
    base: null,
  };
  setDraft(d);
  if (ai && aiReady(ai)) autoDetect(d.id, ai);
  else autoStudio(d.id, ai);
  return d;
}

/** Edit details of an existing piece (photo unchanged). */
export function startEditDraft(g: Garment): Draft {
  const orig = g.originalPhoto?.kind === 'file' ? g.originalPhoto.path : g.photo.kind === 'file' ? g.photo.path : '';
  const d: Draft = {
    id: g.id,
    mode: 'edit',
    originalPath: orig,
    originalSize: { width: 0, height: 0 },
    cutoutPath: g.cutoutPhoto?.kind === 'file' ? g.cutoutPhoto.path : null,
    useCutout: g.backgroundRemoved,
    aiPath: g.aiPhoto?.kind === 'file' ? g.aiPhoto.path : null,
    useAi: !!g.aiStudio && g.aiPhoto?.kind === 'file',
    crop: g.crop,
    displayPath: g.photo.kind === 'file' ? g.photo.path : null,
    suggestions: null,
    analyzing: false,
    garment: { ...g },
    base: g,
  };
  setDraft(d);
  return d;
}

/** Replace the photo of an existing piece; details are kept. */
export async function startReplacePhoto(g: Garment, sourceUri: string, ai?: AiSettings): Promise<Draft> {
  const orig = await importOriginal(g.id, sourceUri);
  const d: Draft = {
    id: g.id,
    mode: 'edit',
    originalPath: orig.path,
    originalSize: { width: orig.width, height: orig.height },
    cutoutPath: null,
    useCutout: false,
    crop: null,
    displayPath: null,
    suggestions: null,
    analyzing: false,
    garment: { ...g },
    base: g,
  };
  setDraft(d);
  autoStudio(d.id, ai);
  return d;
}

export function canAdjustPhoto(g: Garment): boolean {
  return g.originalPhoto?.kind === 'file' && fileExists(g.originalPhoto.path);
}

/** Runs native background removal on the original; stores the PNG cut-out. */
export async function makeCutout(): Promise<void> {
  const d = getDraft();
  if (!d) return;
  if (d.cutoutPath && fileExists(d.cutoutPath)) {
    updateDraft({ useCutout: true, useAi: false });
    return;
  }
  const tmp = await SaraVision.removeBackground(fileUri(d.originalPath));
  const rel = await importCutout(d.id, tmp);
  let cut = { path: rel, width: 0, height: 0 };
  try {
    cut = await trimToSubject(d.id, rel);
  } catch {
    /* keep the untrimmed cut-out; it still works, just with more empty space */
  }
  if (getDraft()?.id !== d.id) return; // the user left this draft meanwhile
  updateDraft({ cutoutPath: cut.path, cutoutSize: { width: cut.width, height: cut.height }, useCutout: true, useAi: false, crop: null });
}

/** The piece's own name, cut notes and fabric (from AI tagging or the user), falling back to a type label. */
function hintsFor(g: Garment, label?: string | null): StudioHints {
  return { label: g.name || label, details: g.shape, material: g.material };
}

/** One retry: image models occasionally return nothing or time out. */
async function studioWithRetry(ai: AiSettings, uri: string, hints: StudioHints): Promise<string> {
  try {
    return await aiStudioPhoto(ai, uri, hints);
  } catch (e) {
    const kind = (e as { kind?: string }).kind;
    if (kind && kind !== 'failed') throw e; // wrong code, offline, billing: retrying won't help
    return aiStudioPhoto(ai, uri, hints);
  }
}

/** Studio photo for a saved piece from its kept original (fixes old or failed shots). Returns the updated record. */
export async function redoStudio(ai: AiSettings, g: Garment, label: string): Promise<Garment> {
  if (g.originalPhoto?.kind !== 'file' || !fileExists(g.originalPhoto.path)) throw new Error('The original photo is missing');
  const saved = await importAiPhoto(g.id, await studioWithRetry(ai, fileUri(g.originalPhoto.path), hintsFor(g, label)));
  const display = await renderDisplay(g.id, saved.path, null);
  return { ...g, photo: { kind: 'file', path: display }, aiPhoto: { kind: 'file', path: saved.path }, aiStudio: true, crop: null, backgroundRemoved: false, updatedAt: new Date().toISOString() };
}

/** Makes the AI studio product shot of the current draft's original photo (opt-in). */
export async function makeAiStudio(ai: AiSettings, label?: string | null, fresh = false): Promise<void> {
  const d = getDraft();
  if (!d) return;
  if (!fresh && d.aiPath && fileExists(d.aiPath)) {
    updateDraft({ useAi: true, crop: null });
    return;
  }
  const tmp = await studioWithRetry(ai, fileUri(d.originalPath), hintsFor(d.garment, label));
  const saved = await importAiPhoto(d.id, tmp);
  if (getDraft()?.id !== d.id) return;
  updateDraft({ aiPath: saved.path, aiSize: { width: saved.width, height: saved.height }, useAi: true, crop: null, aiError: null });
}

/**
 * Studio look by default. With AI photos on, the photo becomes an AI product shot; otherwise (or if that
 * fails) its background is removed on-device and it is framed on white. Failing both, the original is used.
 */
function autoStudio(id: string, ai?: AiSettings, label?: string | null) {
  const useAi = !!ai && aiReady(ai);
  const onDevice = SaraVision.capabilities().backgroundRemoval;
  if (!useAi && !onDevice) return;
  updateDraft({ studio: 'working' });
  const same = () => getDraft()?.id === id;
  (async () => {
    let aiError: string | null = null;
    if (useAi) {
      try {
        await makeAiStudio(ai!, label);
        if (same()) updateDraft({ studio: null });
        return;
      } catch (e) {
        aiError = (e as Error).message || 'unknown error';
      }
    }
    try {
      if (!onDevice) throw new Error('unavailable');
      await makeCutout();
      if (same()) updateDraft({ studio: null, aiError, useAi: false });
    } catch {
      if (same()) updateDraft({ studio: 'failed', useCutout: false, useAi: false, aiError });
    }
  })();
}

/** Fills only the fields the user hasn't set from an AI detection. */
function fillFromDetected(g: Garment, d: DetectedItem): Partial<Garment> {
  const patch: Partial<Garment> = {};
  for (const [k, v] of Object.entries(detectedToGarment(d)) as [keyof Garment, unknown][]) {
    const cur = g[k];
    const empty = cur == null || (Array.isArray(cur) && !cur.length);
    const has = v != null && !(Array.isArray(v) && !v.length);
    if (empty && has) (patch as Record<string, unknown>)[k] = v;
  }
  return patch;
}

/**
 * With AI on, a new photo is first scanned for pieces (a fraction of a cent). One piece: its details are
 * filled in and the studio shot is made. Several: the photo screen shows them so the user picks one or all.
 */
function autoDetect(id: string, ai: AiSettings) {
  updateDraft({ detect: 'working' });
  const same = () => getDraft()?.id === id;
  (async () => {
    let items: DetectedItem[] = [];
    try {
      const d = getDraft();
      if (d) items = await aiAnalyze(ai, fileUri(d.originalPath));
    } catch {
      /* detection is a convenience; carry on with the plain studio photo */
    }
    if (!same()) return;
    if (items.length > 1) {
      updateDraft({ detect: null, detected: items });
      return;
    }
    updateDraft({ detect: null, detected: null });
    if (items.length === 1) updateDraftGarment(fillFromDetected(getDraft()!.garment, items[0]));
    autoStudio(id, ai, items[0]?.name);
  })();
}

/** The user picked one of several detected pieces: crop to it, fill its details, make its studio shot. */
export async function pickDetected(ai: AiSettings, index: number): Promise<void> {
  const d = getDraft();
  const item = d?.detected?.[index];
  if (!d || !item) return;
  const tmp = await cropToTemp(fileUri(d.originalPath), item.box);
  const orig = await importOriginal(d.id, tmp);
  if (getDraft()?.id !== d.id) return;
  updateDraft({ originalPath: orig.path, originalSize: { width: orig.width, height: orig.height }, detected: null, cutoutPath: null, cutoutSize: undefined, useCutout: false, aiPath: null, aiSize: undefined, useAi: false, aiError: null, crop: null });
  updateDraftGarment({ ...fillFromDetected(d.garment, item), photo: { kind: 'file', path: orig.path }, originalPhoto: { kind: 'file', path: orig.path } });
  autoStudio(d.id, ai, item.name);
}

/** Ignore the detection and keep the whole photo as one piece. */
export function keepWholePhoto(ai: AiSettings) {
  const d = getDraft();
  if (!d) return;
  updateDraft({ detected: null });
  autoStudio(d.id, ai);
}

/**
 * Saves every detected piece as its own wardrobe item, each cropped from the photo with its details filled
 * and (when the AI shot works) a studio photo. Returns how many were saved.
 */
export async function addAllDetected(ai: AiSettings, save: (g: Garment) => Promise<void>, onProgress: (done: number, total: number) => void): Promise<number> {
  const d = getDraft();
  const items = d?.detected ?? [];
  if (!d || !items.length) return 0;
  const source = fileUri(d.originalPath);
  let saved = 0;
  for (let i = 0; i < items.length; i++) {
    onProgress(i, items.length);
    const item = items[i];
    const id = newItemId();
    try {
      const orig = await importOriginal(id, await cropToTemp(source, item.box));
      let ai_: { path: string } | null = null;
      let cut: string | null = null;
      try {
        ai_ = await importAiPhoto(id, await studioWithRetry(ai, fileUri(orig.path), { label: item.name, details: item.details, material: item.material }));
      } catch {
        // Fall back to the on-device cut-out on white, so it never shows the raw room photo if avoidable.
        try {
          if (SaraVision.capabilities().backgroundRemoval) cut = (await trimToSubject(id, await importCutout(id, await SaraVision.removeBackground(fileUri(orig.path))))).path;
        } catch {
          /* keep the cropped photo */
        }
      }
      const display = await renderDisplay(id, ai_ ? ai_.path : (cut ?? orig.path), null);
      const now = new Date().toISOString();
      const g: Garment = {
        ...emptyGarment(id, orig.path),
        ...detectedToGarment(item),
        photo: { kind: 'file', path: display },
        aiPhoto: ai_ ? { kind: 'file', path: ai_.path } : null,
        aiStudio: !!ai_,
        cutoutPhoto: cut ? { kind: 'file', path: cut } : null,
        backgroundRemoved: !ai_ && !!cut,
        createdAt: now,
        updatedAt: now,
      };
      await save(g);
      saved++;
    } catch {
      deleteItemFiles(id);
    }
  }
  onProgress(items.length, items.length);
  if (saved) abandonDraft();
  return saved;
}

/** Renders the display image from the current crop/cut-out choice. */
export async function commitPhoto(): Promise<void> {
  const d = getDraft();
  if (!d) return;
  const ai = !!d.useAi && !!d.aiPath;
  const source = ai ? d.aiPath! : d.useCutout && d.cutoutPath ? d.cutoutPath : d.originalPath;
  const display = await renderDisplay(d.id, source, d.crop);
  updateDraft({ displayPath: display });
  updateDraftGarment({
    photo: { kind: 'file', path: display },
    originalPhoto: { kind: 'file', path: d.originalPath },
    cutoutPhoto: d.cutoutPath ? { kind: 'file', path: d.cutoutPath } : null,
    crop: d.crop,
    backgroundRemoved: !ai && d.useCutout && !!d.cutoutPath,
    aiPhoto: d.aiPath ? { kind: 'file', path: d.aiPath } : null,
    aiStudio: ai,
  });
}

/** Applies confident suggestions to empty fields only — never overwrites what the user chose. */
export function applySuggestions(g: Garment, s: GarmentSuggestions): Partial<Garment> {
  const patch: Partial<Garment> = {};
  if (!g.category && s.category && s.category.confidence >= CONFIDENT) patch.category = s.category.value;
  if (!g.subcategory && s.subcategory && s.subcategory.confidence >= CONFIDENT) {
    patch.subcategory = s.subcategory.value;
    const info = SUBCATEGORY_BY_ID[s.subcategory.value];
    if (info) {
      patch.category = info.category;
      if (!g.sleeve && info.sleeve) patch.sleeve = info.sleeve;
      if (!g.length && info.length) patch.length = info.length;
    }
  }
  if (!g.primaryColor && s.primaryColor && s.primaryColor.confidence >= CONFIDENT) patch.primaryColor = s.primaryColor.value;
  if (!g.accentColors.length) {
    const acc = s.accentColors.filter((a) => a.confidence >= CONFIDENT).map((a) => a.value);
    if (acc.length) patch.accentColors = acc.slice(0, 2);
  }
  if (!g.pattern && s.pattern && s.pattern.confidence >= CONFIDENT) patch.pattern = s.pattern.value;
  if (!g.styles.length) {
    const st = s.styles.filter((x) => x.confidence >= CONFIDENT).map((x) => x.value);
    if (st.length) patch.styles = st.slice(0, 2);
  }
  if (g.formality == null && s.formality && s.formality.confidence >= CONFIDENT) patch.formality = s.formality.value;
  if (!g.seasons.length && s.seasons && s.seasons.confidence >= CONFIDENT) patch.seasons = s.seasons.value;
  return patch;
}

/** Analyses the display photo of a new piece and pre-fills confident suggestions. */
export async function analyzeDraft(): Promise<void> {
  const d = getDraft();
  if (!d || !d.displayPath) return;
  const id = d.id;
  updateDraft({ analyzing: true });
  const s = await analyzeGarmentPhoto(fileUri(d.displayPath));
  const cur = getDraft();
  if (!cur || cur.id !== id) return; // user left the flow
  updateDraft({ suggestions: s, analyzing: false });
  updateDraftGarment(applySuggestions(cur.garment, s));
}

/** Final record for saving + file cleanup of abandoned photo versions. */
export function finalizeDraft(): Garment | null {
  const d = getDraft();
  if (!d) return null;
  const now = new Date().toISOString();
  const g: Garment = { ...d.garment, updatedAt: now };
  if (d.mode === 'new') g.createdAt = now;
  return g;
}

export function cleanupAfterSave(g: Garment) {
  const keep = [g.photo, g.originalPhoto, g.cutoutPhoto, g.aiPhoto].map((p) => (p && p.kind === 'file' ? p.path : null));
  try {
    pruneItemFiles(g.id, keep);
  } catch {
    /* best-effort */
  }
}

/** Leaving the flow without saving: new pieces are removed; edits keep the original files. */
export function abandonDraft() {
  const d = getDraft();
  setDraft(null);
  if (!d) return;
  if (d.base) cleanupAfterSave(d.base);
  else deleteItemFiles(d.id);
}
