import { requireOptionalNativeModule } from 'expo';

export interface VisionCapabilities {
  engine: 'mlkit' | 'vision' | 'none';
  labeling: boolean;
  textRecognition: boolean;
  backgroundRemoval: boolean;
}

export interface VisionLabel {
  text: string;
  confidence: number;
}

interface NativeSaraVision {
  capabilities(): VisionCapabilities;
  labelImage(uri: string): Promise<VisionLabel[]>;
  recognizeText(uri: string): Promise<{ text: string; lines: string[] }>;
  removeBackground(uri: string): Promise<string>;
}

/** null in Expo Go or on the web: the app then falls back to manual entry. */
const native = requireOptionalNativeModule<NativeSaraVision>('SaraVision');

const NONE: VisionCapabilities = { engine: 'none', labeling: false, textRecognition: false, backgroundRemoval: false };

export const SaraVision = {
  isAvailable: native != null,
  capabilities(): VisionCapabilities {
    try {
      return native ? native.capabilities() : NONE;
    } catch {
      return NONE;
    }
  },
  labelImage(uri: string): Promise<VisionLabel[]> {
    if (!native) return Promise.reject(new Error('On-device recognition is not available in this build.'));
    return native.labelImage(uri);
  },
  recognizeText(uri: string): Promise<{ text: string; lines: string[] }> {
    if (!native) return Promise.reject(new Error('Text recognition is not available in this build.'));
    return native.recognizeText(uri);
  },
  removeBackground(uri: string): Promise<string> {
    if (!native) return Promise.reject(new Error('Background removal is not available in this build.'));
    return native.removeBackground(uri);
  },
};
