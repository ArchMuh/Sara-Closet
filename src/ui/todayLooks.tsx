import { uuid } from 'expo';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { generateOutfits } from '@/core/engine';
import type { Category, OutfitSuggestion } from '@/core/types';
import { t, tk } from '@/i18n';
import { useApp } from '@/state/app';
import { Button, Numbered, Txt } from '@/ui/components';
import { Collage, FitLine, HairLine, reasonSentence } from '@/ui/outfit';
import { useTodayWeather } from '@/state/weather';
import { space } from '@/ui/theme';

const READINESS: Category[] = ['top', 'bottom', 'dress', 'shoes', 'outerwear'];

/**
 * The heart of the app on the Today screen: outfits built automatically from the user's own closet,
 * or — until there are enough pieces — a short checklist of what to photograph next.
 */
export function TodayLooks() {
  const app = useApp();
  const c = app.colors;
  const { width } = useWindowDimensions();
  const cardW = width - space.md * 2;
  const closet = app.closetFor('mine');
  const today = useTodayWeather();
  const band = today.data?.band;
  // Dressed for today's real weather when a city is set; if nothing fits it, fall back to any weather.
  const result = useMemo(() => {
    if (band) {
      const r = generateOutfits(closet, { maxOutfits: 10, weather: band });
      if (r.outfits.some((l) => l.key && l.complete)) return r;
    }
    return generateOutfits(closet, { maxOutfits: 10 });
  }, [closet, band]);
  const looks = result.outfits.filter((l) => l.key && l.complete);
  const [saved, setSaved] = useState<Record<string, true>>({});
  const [worn, setWorn] = useState<Record<string, true>>({});
  const [page, setPage] = useState(0);

  const save = async (look: OutfitSuggestion, wornToday: boolean) => {
    const now = new Date().toISOString();
    if (wornToday) await app.markWorn(Object.values(look.items).filter(Boolean) as string[]);
    if (!saved[look.key] || wornToday) {
      const existing = app.outfits.find((o) => o.source === 'mine' && JSON.stringify(o.items) === JSON.stringify(look.items));
      if (existing) await app.saveOutfit({ ...existing, wornDates: wornToday ? [...existing.wornDates, now] : existing.wornDates });
      else await app.saveOutfit({ id: uuid.v4(), source: 'mine', items: look.items, occasion: null, weather: band ?? null, createdAt: now, wornDates: wornToday ? [now] : [] });
    }
    setSaved((s) => ({ ...s, [look.key]: true }));
    if (wornToday) setWorn((s) => ({ ...s, [look.key]: true }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  if (!looks.length) {
    const count = (cat: Category) => closet.filter((g) => g.category === cat).length;
    return (
      <View style={{ gap: space.md }}>
        <Numbered n={1} label={t('today.looksTitle')} />
        <Txt variant="displaySm">{t('today.readyTitle')}</Txt>
        <Txt variant="body" muted>
          {t('today.readyBody')}
        </Txt>
        <View style={{ gap: 2 }}>
          {READINESS.map((cat) => {
            const n = count(cat);
            const needed = cat === 'top' || cat === 'bottom';
            return (
              <View key={cat} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.hairline }}>
                <Txt variant="label">{tk('cats', cat)}</Txt>
                <Txt variant="label" color={n ? c.text : needed ? c.accent : c.textMuted}>
                  {n}
                </Txt>
              </View>
            );
          })}
        </View>
        {result.skippedUncategorized > 0 ? (
          <Txt variant="small" color={c.accent}>
            {t('today.needsDetails', { n: result.skippedUncategorized })}
          </Txt>
        ) : null}
      </View>
    );
  }

  return (
    <View style={{ gap: space.md }}>
      <Numbered n={1} label={t('today.looksTitle')} right={<Txt variant="small" muted>{`${page + 1} / ${looks.length}`}</Txt>} />
      <Txt variant="small" muted>
        {t('today.looksSub')}
      </Txt>
      <ScrollView
        horizontal
        pagingEnabled={false}
        snapToInterval={cardW + space.sm}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (cardW + space.sm)))}
        contentContainerStyle={{ gap: space.sm }}
      >
        {looks.map((look) => {
          const sentence = reasonSentence(look.reasons, closet);
          return (
            <View key={look.key} style={{ width: cardW, gap: space.sm }}>
              <Collage items={look.items} closet={closet} onPressItem={(_, id) => router.push(`/item/${id}`)} />
              {sentence ? <Txt variant="body">{sentence}</Txt> : null}
              <FitLine items={look.items} closet={closet} weather={band} />
              <HairLine items={look.items} closet={closet} weather={band} prefs={app.settings.hair} />
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <Button label={saved[look.key] ? t('style.saved') : t('style.saveLook')} icon={saved[look.key] ? 'bookmarkFilled' : 'bookmark'} onPress={() => save(look, false)} disabled={!!saved[look.key]} style={{ flex: 1 }} />
                <Button label={worn[look.key] ? t('style.wornLogged') : t('style.wornToday')} icon={worn[look.key] ? 'check' : undefined} onPress={() => save(look, true)} disabled={!!worn[look.key]} style={{ flex: 1 }} />
              </View>
              <Button label={t('tryon.see')} icon="sparkle" variant="outline" onPress={() => router.push({ pathname: '/tryon', params: { items: JSON.stringify(look.items), source: 'mine', ...(band ? { weather: band } : {}) } })} />
            </View>
          );
        })}
      </ScrollView>
      <Button label={t('today.moreLooks')} variant="primary" icon="sparkle" onPress={() => router.push('/style')} />
    </View>
  );
}
