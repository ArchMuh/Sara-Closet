/**
 * Export and delete-all. The export is a single JSON file (written in appended chunks so large closets
 * don't need one giant string in memory) containing every piece, saved look and setting, with each
 * piece's photos embedded as base64. It's handed to the system share sheet; nothing is uploaded by Sara.
 */
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { Garment, PhotoRef } from '../core/types';
import { listGarments, listOutfits, loadSettings, wipeAll } from './db';
import { deleteAllPhotos, readBase64 } from './photos';
import { STORY_FILE_PREFIX } from './story';

async function photoField(ref: PhotoRef | null): Promise<{ path: string; base64: string | null } | null> {
  if (!ref || ref.kind !== 'file') return null;
  return { path: ref.path, base64: await readBase64(ref.path) };
}

export async function exportAllData(): Promise<void> {
  const [garments, outfits, settings] = await Promise.all([listGarments(), listOutfits(), loadSettings()]);
  const stamp = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `sara-closet-export-${stamp}.json`);
  if (file.exists) file.delete();
  file.create();
  const header = {
    format: 'sara-closet-export',
    version: 1,
    exportedAt: new Date().toISOString(),
    appVersion: Constants.expoConfig?.version ?? null,
    settings: { theme: settings.theme, language: settings.language, lookupEnabled: settings.lookupEnabled, lookupUrl: settings.lookupUrl },
    outfits,
  };
  const headJson = JSON.stringify(header);
  file.writeSync(`${headJson.slice(0, -1)},"garments":[`);
  for (let i = 0; i < garments.length; i++) {
    const g: Garment = garments[i];
    const entry = {
      ...g,
      files: {
        photo: await photoField(g.photo),
        originalPhoto: await photoField(g.originalPhoto),
        cutoutPhoto: await photoField(g.cutoutPhoto),
        aiPhoto: await photoField(g.aiPhoto ?? null),
      },
    };
    file.writeSync(`${i ? ',' : ''}${JSON.stringify(entry)}`, { append: true });
  }
  file.writeSync(']}', { append: true });

  if (!(await Sharing.isAvailableAsync())) throw new Error('sharing is not available on this device');
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Sara Closet export', UTI: 'public.json' });
}

/** Removes every piece, photo, saved look and setting from this device. */
export async function deleteAllData(): Promise<void> {
  await wipeAll();
  deleteAllPhotos();
  try {
    for (const entry of Paths.cache.list()) {
      if (entry instanceof File && (entry.name.startsWith('sara-closet-export') || entry.name.startsWith(STORY_FILE_PREFIX))) entry.delete();
    }
  } catch {
    /* cache cleanup is best-effort */
  }
}
