/**
 * Garment recognition behind a replaceable interface.
 *
 * Default provider: on-device only.
 *  - Garment type: Apple Vision image classification (iOS) / Google ML Kit image labeling (Android),
 *    via the local `sara-vision` Expo module. Labels are mapped to clothing types by core/suggestions.
 *  - Colours, pattern hints and photo quality: computed in JS from a 64px thumbnail (core/color).
 * Nothing is uploaded. If the native module is missing (Expo Go, web) the status is "unavailable" and
 * the user enters details manually — no fake model is substituted.
 */
import { SaraVision, type VisionCapabilities } from '../../modules/sara-vision';

import { analyzePixels, type PixelAnalysis } from '../core/color';
import { buildSuggestions, type GarmentSuggestions, type RawLabel } from '../core/suggestions';
import { readPixels } from './pixels';

export interface RecognitionProvider {
  id: string;
  capabilities(): VisionCapabilities;
  analyze(uri: string): Promise<GarmentSuggestions>;
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const onDeviceProvider: RecognitionProvider = {
  id: 'on-device',
  capabilities: () => SaraVision.capabilities(),
  async analyze(uri: string): Promise<GarmentSuggestions> {
    const caps = SaraVision.capabilities();
    const labelTask: Promise<{ labels: RawLabel[] | null; status: 'ok' | 'unavailable' | 'failed' }> = caps.labeling
      ? withTimeout(SaraVision.labelImage(uri), 15000)
          .then((labels) => ({ labels, status: 'ok' as const }))
          .catch(() => ({ labels: null, status: 'failed' as const }))
      : Promise.resolve({ labels: null, status: 'unavailable' as const });
    const pixelTask: Promise<PixelAnalysis | null> = withTimeout(readPixels(uri, 64), 10000)
      .then((img) => analyzePixels(img))
      .catch(() => null);
    const [{ labels, status }, pixels] = await Promise.all([labelTask, pixelTask]);
    return buildSuggestions(labels, pixels, status);
  },
};

let active: RecognitionProvider = onDeviceProvider;

/** Swap in another provider (e.g. a server model the user explicitly opted into). */
export function setRecognitionProvider(p: RecognitionProvider) {
  active = p;
}

export function recognitionCapabilities(): VisionCapabilities {
  return active.capabilities();
}

/** Never throws: a failure becomes a "failed" result so the user can still save the piece. */
export async function analyzeGarmentPhoto(uri: string): Promise<GarmentSuggestions> {
  try {
    return await active.analyze(uri);
  } catch {
    return buildSuggestions(null, null, 'failed');
  }
}
