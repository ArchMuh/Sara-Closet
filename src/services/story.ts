import { uuid } from 'expo';
import { File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import UPNG from 'upng-js';

import { blankStory, drawStoryPhoto, STORY_WORDMARK, type StoryFrame, type StoryPlacement } from '@/core/story';
import type { Garment } from '@/core/types';
import { photoSource } from './photos';
import { readPixels } from './pixels';

export const STORY_LOGO: number = require('../../assets/brand/wordmark-black.png');
export const STORY_FILE_PREFIX = 'sara-closet-story-';

type StoryPhotoSource = NonNullable<ReturnType<typeof photoSource>>;
export type StoryPhoto = StoryPlacement & { source: StoryPhotoSource };

export function storyPhotoSource(garment: Garment) {
  const display = garment.aiStudio ? null : photoSource(garment.photo);
  return (garment.backgroundRemoved ? display : null) ?? photoSource(garment.cutoutPhoto) ?? display ?? photoSource(garment.originalPhoto);
}

/** Builds the Story image on-device and gives it to the system share sheet. */
export async function shareStory(photos: StoryPhoto[], dialogTitle: string) {
  const canvas = blankStory();
  async function draw(source: StoryPhotoSource, frame: StoryFrame) {
    const size = Math.max(frame.width, frame.height);
    const image = await Image.loadAsync(source, { maxWidth: size, maxHeight: size });
    try {
      drawStoryPhoto(canvas, await readPixels(image, size), frame);
    } finally {
      image.release();
    }
  }
  for (const photo of photos) await draw(photo.source, photo.frame);
  await draw(STORY_LOGO, STORY_WORDMARK);

  const png = UPNG.encode([canvas.data.buffer], canvas.width, canvas.height, 0);
  const file = new File(Paths.cache, `${STORY_FILE_PREFIX}${uuid.v4()}.png`);
  try {
    file.create();
    await file.write(png);
    await Sharing.shareAsync(file.uri, { dialogTitle, mimeType: 'image/png', UTI: 'public.png' });
  } finally {
    try {
      if (file.exists) file.delete();
    } catch {
      /* Cache cleanup is best-effort. */
    }
  }
}
