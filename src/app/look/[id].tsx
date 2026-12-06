import { router, useLocalSearchParams } from 'expo-router';
import { Alert, ScrollView, View } from 'react-native';

import { evaluateOutfit } from '@/core/engine';
import type { Slot } from '@/core/types';
import { getLang, t, tk } from '@/i18n';
import { useApp } from '@/state/app';
import { Banner, Button, Header, IconButton, Screen, Txt } from '@/ui/components';
import { Image } from 'expo-image';

import { fileExists, fileUri } from '@/services/photos';
import { Collage, FitLine, HairLine, reasonSentence } from '@/ui/outfit';
import { space } from '@/ui/theme';

export default function LookDetail() {
  const app = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const look = app.outfits.find((o) => o.id === id);
  if (!look) {
    return (
      <Screen>
        <Header onBack={() => router.back()} />
        <Txt variant="body" style={{ padding: space.md }}>
          {t('item.notFound')}
        </Txt>
      </Screen>
    );
  }
  const closet = app.closetFor(look.source);
  const ids = new Set(closet.map((g) => g.id));
  const present = Object.fromEntries(Object.entries(look.items).filter(([, gid]) => gid && ids.has(gid))) as Partial<Record<Slot, string>>;
  const missing = Object.keys(look.items).length - Object.keys(present).length;
  const evald = evaluateOutfit(closet, { occasion: look.occasion ?? undefined, weather: look.weather ?? undefined }, present);
  const sentence = reasonSentence(evald.reasons, closet);
  const today = new Date().toISOString();

  const remove = () =>
    Alert.alert(t('outfits.deleteConfirm'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await app.removeOutfit(look.id);
          router.back();
        },
      },
    ]);

  return (
    <Screen>
      <Header title={look.occasion ? tk('occasion', look.occasion) : t('style.look')} onBack={() => router.back()} right={<IconButton name="trash" label={t('common.delete')} onPress={remove} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl, gap: space.md }}>
        {look.modelPhoto && fileExists(look.modelPhoto) ? (
          <Image source={{ uri: fileUri(look.modelPhoto) }} style={{ width: '100%', aspectRatio: 2 / 3, backgroundColor: app.colors.photoBg }} contentFit="contain" accessibilityLabel={t('tryon.title')} />
        ) : null}
        <Collage items={present} closet={closet} onPressItem={(_, gid) => router.push(`/item/${gid}`)} />
        <View style={{ paddingHorizontal: space.md, gap: space.md }}>
          {missing ? <Banner tone="warn" text={t('outfits.missingPieces', { n: missing })} /> : null}
          {evald.warnings.includes('fabricClash') ? <Banner tone="warn" text={t('style.warn.fabricClash')} /> : null}
          {sentence ? <Txt variant="body">{sentence}</Txt> : null}
          <FitLine items={present} closet={closet} />
          <HairLine items={present} closet={closet} occasion={look.occasion} weather={look.weather} prefs={app.settings.hair} />
          <Txt variant="small" muted>
            {t('outfits.savedOn', { date: new Date(look.createdAt).toLocaleDateString(getLang() === 'ar' ? 'ar' : undefined) })}
            {look.wornDates.length ? ` · ${t('outfits.wornCount', { n: look.wornDates.length })}` : ''}
          </Txt>
          <Button label={t('tryon.see')} icon="sparkle" variant="outline" onPress={() => router.push({ pathname: '/tryon', params: { outfit: look.id, source: look.source } })} />
          <Button label={t('board.open')} icon="share" variant="outline" onPress={() => router.push({ pathname: '/board', params: { outfit: look.id, source: look.source } })} />
          {look.source === 'mine' ? (
            <Button
              label={t('style.wornToday')}
              variant="primary"
              onPress={async () => {
                await app.markWorn(Object.values(present).filter(Boolean) as string[]);
                await app.saveOutfit({ ...look, wornDates: [...look.wornDates, today] });
              }}
            />
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}
