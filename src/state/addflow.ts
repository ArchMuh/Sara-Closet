/**
 * Steps of the add / edit flow that touch storage. Each step persists files immediately so a failure in a
 * later step (recognition, lookup, a crash) never loses the photo.
 */
import { CONFIDENT, type GarmentSuggestions } from '../core/suggestions';
import { SUBCATEGORY_BY_ID } from '../core/taxonomy';
import type { Garment } from '../core/types';
import { aiReady, aiStudioPhoto, type AiSettings } from '../services/ai';
import { deleteItemFiles, fileExists, fileUri, importAiPhoto, importCutout, importOriginal, pruneItemFiles, renderDisplay, trimToSubject } from '../services/photos';
import { analyzeGarmentPhoto } from '../services/recognition';
import { SaraVision } from '../../modules/sara-vision';
import { emptyGarment, getDraft, newItemId, setDraft, updateDraft, updateDraftGarment, type Draft } from './draft';

/** New piece from a camera/library URI. */
export async function startNewDraft(sourceUri: string, ai?: AiSettings): Promise<Draft> {
  const id = newItemId();
  const orig = await importOriginal(id, sourceUri);
  const d: Draft = {
    id,
    mode: 'new',
    originalPath: orig.path,
    originalSize: { width: orig.width, height: orig.height },
    cutoutPath: null,
    useCutout: false,
    crop: null,
    displayPath: null,
    suggestions: null,
    analyzing: false,
    garment: emptyGarment(id, orig.path),
    base: null,
  };
  setDraft(d);
  autoStudio(d.id, ai);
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

/** Makes the AI studio product shot of the current draft's original photo (opt-in). */
export async function makeAiStudio(ai: AiSettings, label?: string | null): Promise<void> {
  const d = getDraft();
  if (!d) return;
  if (d.aiPath && fileExists(d.aiPath)) {
    updateDraft({ useAi: true, crop: null });
    return;
  }
  const tmp = await aiStudioPhoto(ai, fileUri(d.originalPath), label);
  const saved = await importAiPhoto(d.id, tmp);
  if (getDraft()?.id !== d.id) return;
  updateDraft({ aiPath: saved.path, aiSize: { width: saved.width, height: saved.height }, useAi: true, crop: null, aiError: null });
}

/**
 * Studio look by default. With AI photos on, the photo becomes an AI product shot; otherwise (or if that
 * fails) its background is removed on-device and it is framed on white. Failing both, the original is used.
 */
function autoStudio(id: string, ai?: AiSettings) {
  const useAi = !!ai && aiReady(ai);
  const onDevice = SaraVision.capabilities().backgroundRemoval;
  if (!useAi && !onDevice) return;
  updateDraft({ studio: 'working' });
  const same = () => getDraft()?.id === id;
  (async () => {
    let aiError: string | null = null;
    if (useAi) {
      try {
        await makeAiStudio(ai!);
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
