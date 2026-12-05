import { router } from 'expo-router';
import { useEffect } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';

import { getLang, t } from '@/i18n';
import { useApp } from '@/state/app';
import { WeatherLine } from '@/ui/weatherLine';
import { Banner, Button, GarmentImage, Hairline, Numbered, Screen, TILE_RATIO, Txt } from '@/ui/components';
import { Icon } from '@/ui/icons';
import { describeGarment } from '@/ui/outfit';
import { TodayLooks } from '@/ui/todayLooks';
import { useChoosePhoto } from '@/ui/useChoosePhoto';
import { space } from '@/ui/theme';

export default function Today() {
  const app = useApp();
  const c = app.colors;
  const { busy, choose } = useChoosePhoto();
  const recent = app.garments.slice(0, 12);
  const needs = app.garments.filter((g) => !g.category).length;
  // First launch: offer the measurements screen once (skippable; also in Settings and on the try-on screen).
  const askBody = app.ready && !app.settings.bodyAsked;
  useEffect(() => {
    if (!askBody) return;
    const id = setTimeout(() => router.push('/measurements'), 600);
    return () => clearTimeout(id);
  }, [askBody]);
  const date = new Date().toLocaleDateString(getLang() === 'ar' ? 'ar' : undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: space.xxl, gap: space.lg }}>
        <View style={{ gap: 4, paddingTop: space.md }}>
          <Txt variant="small" muted>
            {date}
          </Txt>
          <Txt variant="display" accessibilityRole="header">
            {t('today.title')}
          </Txt>
          <WeatherLine />
        </View>

        <TodayLooks />

        <Hairline />

        <Numbered n={2} label={t('today.addPiece')} />
        <View style={{ gap: space.sm }}>
          <Pressable
            onPress={() => router.push('/add/camera')}
            accessibilityRole="button"
            accessibilityLabel={t('today.takePhoto')}
            style={({ pressed }) => ({ backgroundColor: c.inverseBg, minHeight: 120, padding: space.md, justifyContent: 'space-between', opacity: pressed ? 0.75 : 1 })}
          >
            <Icon name="camera" color={c.inverseText} size={30} />
            <Txt variant="labelStrong" color={c.inverseText} style={{ fontSize: 16 }}>
              {t('today.takePhoto')}
            </Txt>
          </Pressable>
          <Button label={t('today.choosePhoto')} icon="image" onPress={choose} busy={busy} />
          <Button label={t('consider.title')} icon="barcode" variant="outline" onPress={() => router.push({ pathname: '/add', params: { consider: '1' } })} />
          <Txt variant="body" muted>
            {t('today.hint')}
          </Txt>
        </View>

        {needs > 0 ? <Banner tone="warn" text={t('today.needsDetails', { n: needs })} action={{ label: t('closet.needsDetails'), onPress: () => router.push({ pathname: '/closet', params: { filter: 'needs' } }) }} /> : null}

        <Hairline />

        {app.garments.length === 0 ? (
          <View style={{ gap: space.md }}>
            <Txt variant="body">{t('today.emptyCloset')}</Txt>
            <Pressable onPress={() => router.push({ pathname: '/style', params: { source: 'sample' } })} accessibilityRole="button" style={{ gap: 4 }}>
              <Numbered n={3} label={t('today.trySample')} right={<Icon name="chevron" color={c.text} size={18} />} />
              <Txt variant="body" muted>
                {t('today.sampleSub')}
              </Txt>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: space.md }}>
            <Numbered n={3} label={t('today.recent')} />
            <FlatList
              horizontal
              data={recent}
              keyExtractor={(g) => g.id}
              showsHorizontalScrollIndicator={false}
              style={{ marginEnd: -space.md }}
              contentContainerStyle={{ gap: 6, paddingEnd: space.md }}
              renderItem={({ item }) => (
                <Pressable onPress={() => router.push(`/item/${item.id}`)} accessibilityRole="button" accessibilityLabel={describeGarment(item)}>
                  <GarmentImage photo={item.photo} inset={0.12} style={{ width: 160, height: 160 * TILE_RATIO }} />
                </Pressable>
              )}
            />
            <Pressable onPress={() => router.push({ pathname: '/style', params: { source: 'sample' } })} accessibilityRole="button" style={{ gap: 4, marginTop: space.md }}>
              <Numbered n={4} label={t('today.trySample')} right={<Icon name="chevron" color={c.text} size={18} />} />
              <Txt variant="body" muted>
                {t('today.sampleSub')}
              </Txt>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
