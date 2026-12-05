/**
 * The piece currently being added or edited. Lives in memory across the add-flow screens
 * (camera → photo → review → scan). Files are already written to the item folder as the user goes,
 * so nothing captured is lost if a later step (recognition, lookup) fails.
 */
import { uuid } from 'expo';
import { useSyncExternalStore } from 'react';

import type { GarmentSuggestions } from '../core/suggestions';
import type { CropRect, Garment } from '../core/types';
import type { DetectedItem } from '../services/ai';

export interface Draft {
  id: string;
  mode: 'new' | 'edit';
  /** Relative path of the stored original photo. */
  originalPath: string;
  originalSize: { width: number; height: number };
  cutoutPath: string | null;
  /** Size of the cut-out (it is trimmed to the garment, so it differs from the original). 0 = unknown. */
  cutoutSize?: { width: number; height: number };
  useCutout: boolean;
  /** Automatic studio photo started when a new photo comes in. */
  studio?: 'working' | 'failed' | null;
  /** AI studio product shot (opt-in), and whether it is the chosen photo. */
  aiPath?: string | null;
  aiSize?: { width: number; height: number };
  useAi?: boolean;
  /** Why the AI studio photo failed, shown once. */
  aiError?: string | null;
  /** AI detection of the pieces in a new photo: running, or the pieces found when there are several. */
  detect?: 'working' | null;
  detected?: DetectedItem[] | null;
  crop: CropRect | null;
  displayPath: string | null;
  suggestions: GarmentSuggestions | null;
  analyzing: boolean;
  /** "Should I buy this?": a piece seen in a shop, checked against the closet before (maybe) saving. */
  consider?: boolean;
  /** The editable record; saved as-is. */
  garment: Garment;
  /** The garment's photo set before this edit began (to clean up or restore). */
  base: Garment | null;
}

let draft: Draft | null = null;

/** Set when the user starts "Should I buy this?"; the next new draft takes it (within 10 minutes). */
let considerSince: number | null = null;
export function setConsiderIntent(on: boolean) {
  considerSince = on ? Date.now() : null;
}
export function takeConsiderIntent(): boolean {
  const on = considerSince != null && Date.now() - considerSince < 10 * 60 * 1000;
  considerSince = null;
  return on;
}
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function newItemId(): string {
  return uuid.v4();
}

export function emptyGarment(id: string, photoPath: string): Garment {
  const now = new Date().toISOString();
  return {
    id,
    isSample: false,
    category: null,
    subcategory: null,
    primaryColor: null,
    accentColors: [],
    pattern: null,
    styles: [],
    formality: null,
    seasons: [],
    sleeve: null,
    length: null,
    brand: null,
    size: null,
    material: null,
    productCode: null,
    productUrl: null,
    lookupSource: null,
    notes: null,
    photo: { kind: 'file', path: photoPath },
    originalPhoto: { kind: 'file', path: photoPath },
    cutoutPhoto: null,
    crop: null,
    backgroundRemoved: false,
    timesWorn: 0,
    lastWornAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function getDraft(): Draft | null {
  return draft;
}

export function activeDraftId(): string | null {
  return draft?.id ?? null;
}

export function setDraft(next: Draft | null) {
  draft = next;
  emit();
}

export function updateDraft(patch: Partial<Draft>) {
  if (!draft) return;
  draft = { ...draft, ...patch };
  emit();
}

export function updateDraftGarment(patch: Partial<Garment>) {
  if (!draft) return;
  draft = { ...draft, garment: { ...draft.garment, ...patch } };
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useDraft(): Draft | null {
  return useSyncExternalStore(subscribe, getDraft, getDraft);
}
