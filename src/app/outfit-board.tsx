import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { Platform, ScrollView, View, useWindowDimensions } from 'react-native';

import { layoutStory, STORY_BACKGROUND, STORY_HEIGHT, STORY_WIDTH, STORY_WORDMARK, type StoryFrame } from '@/core/story';
import { fromItems, type WornPiece } from '@/core/wear';
import { t } from '@/i18n';
import { shareStory, storyPhotoSource, STORY_LOGO, type StoryPhoto } from '@/services/story';
import { useApp } from '@/state/app';
import { Banner, Button, Header, Screen } from '@/ui/components';
import { describeGarment } from '@/ui/outfit';
import { space } from '@/ui/theme';

function suggestedPieces(items: string | undefined): WornPiece[] {
  try {
    return fromItems(JSON.parse(items ?? '{}'));
  } catch {
    return [];
  }
}

export default function OutfitBoard() {
  const app = useApp();
  const { outfit, items, source } = useLocalSearchParams<{ outfit?: string; items?: string; source?: string }>();
  const { width, height } = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sharing = useRef(false);
  const saved = app.outfits.find((look) => look.id === outfit);
  const pieces = saved ? fromItems(saved.items, saved.extras, saved.layers) : suggestedPieces(items);
  const closet = new Map(app.closetFor(saved?.source ?? (source === 'sample' ? 'sample' : 'mine')).map((g) => [g.id, g]));
  const available = new Map(pieces.flatMap(({ id }) => {
    const garment = closet.get(id);
    const photo = garment && storyPhotoSource(garment);
    return photo ? [[id, photo] as const] : [];
  }));
  const photos: StoryPhoto[] = layoutStory(pieces.filter((piece) => available.has(piece.id)))
    .map((piece) => ({ ...piece, source: available.get(piece.id)! }));
  const skipped = pieces.length - photos.length;
  const boardWidth = Math.min(width - space.md * 2, Math.max(200, (height - 240) * STORY_WIDTH / STORY_HEIGHT), 400);
  const scale = boardWidth / STORY_WIDTH;
  const position = (frame: StoryFrame) => ({
    position: 'absolute' as const,
    left: frame.x * scale,
    top: frame.y * scale,
    width: frame.width * scale,
    height: frame.height * scale,
  });

  const share = async () => {
    if (sharing.current || !photos.length) return;
    sharing.current = true;
    setBusy(true);
    setError(null);
    try {
      if (await Sharing.isAvailableAsync()) await shareStory(photos, t('board.title'));
      else setError(t('board.unavailable'));
    } catch {
      setError(t('board.failed'));
    } finally {
      sharing.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={t('board.title')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: space.md, gap: space.md }}>
        {photos.length ? (
          <>
            <View style={{ alignSelf: 'center', width: boardWidth, aspectRatio: STORY_WIDTH / STORY_HEIGHT, backgroundColor: STORY_BACKGROUND }}>
              {photos.map((photo) => (
                <Image
                  key={`${photo.slot}:${photo.id}`}
                  source={photo.source}
                  contentFit="contain"
                  style={position(photo.frame)}
                  accessible
                  accessibilityLabel={describeGarment(closet.get(photo.id))}
                />
              ))}
              <Image source={STORY_LOGO} contentFit="contain" style={position(STORY_WORDMARK)} accessible={false} />
            </View>
            {skipped ? <Banner tone="warn" text={t('board.skipped', { n: skipped })} /> : null}
            {Platform.OS === 'web' ? <Banner text={t('board.unavailable')} /> : (
              <Button label={t('board.share')} variant="primary" icon="share" busy={busy} onPress={share} />
            )}
            {error ? <Banner tone="error" text={error} /> : null}
          </>
        ) : <Banner text={t('board.empty')} />}
      </ScrollView>
    </Screen>
  );
}
