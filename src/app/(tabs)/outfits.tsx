import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, View, useWindowDimensions } from 'react-native';

import { getLang, t, tk } from '@/i18n';
import { useApp } from '@/state/app';
import { Button, Numbered, Screen, Txt } from '@/ui/components';
import { Collage } from '@/ui/outfit';
import { space } from '@/ui/theme';

export default function Outfits() {
  const app = useApp();
  const c = app.colors;
  const [source, setSource] = useState<'mine' | 'sample'>('mine');
  const { width } = useWindowDimensions();
  const colW = (width - 2) / 2;
  const list = app.outfits.filter((o) => o.source === source);
  const closet = app.closetFor(source);
  const ids = new Set(closet.map((g) => g.id));

  return (
    <Screen>
      <View style={{ padding: space.md, gap: space.md }}>
        <Txt variant="display" accessibilityRole="header">
          {t('outfits.title')}
        </Txt>
        <View style={{ flexDirection: 'row', gap: space.lg }} accessibilityRole="tablist">
          {(['mine', 'sample'] as const).map((s) => (
            <Pressable key={s} onPress={() => setSource(s)} accessibilityRole="tab" accessibilityState={{ selected: source === s }} style={{ minHeight: 44, justifyContent: 'center', gap: 4 }}>
              <Txt variant={source === s ? 'labelStrong' : 'label'} muted={source !== s}>
                {s === 'mine' ? t('outfits.mine') : t('outfits.sample')}
              </Txt>
              <View style={{ height: 1, backgroundColor: source === s ? c.text : 'transparent' }} />
            </Pressable>
          ))}
        </View>
        <Button label={t('outfits.suggest')} variant="primary" icon="sparkle" onPress={() => router.push({ pathname: '/style', params: { source } })} />
      </View>
      <FlatList
        data={list}
        numColumns={2}
        keyExtractor={(o) => o.id}
        columnWrapperStyle={{ gap: 2 }}
        contentContainerStyle={{ gap: space.md, paddingBottom: space.xxl }}
        ListEmptyComponent={
          <View style={{ padding: space.md, gap: space.md }}>
            <Txt variant="body" muted>
              {t('outfits.empty')}
            </Txt>
          </View>
        }
        renderItem={({ item, index }) => {
          const missing = Object.values(item.items).filter((id) => id && !ids.has(id)).length;
          return (
            <Pressable onPress={() => router.push(`/look/${item.id}`)} accessibilityRole="button" style={{ width: colW, gap: 6 }}>
              <Collage items={item.items} closet={closet} />
              <View style={{ paddingHorizontal: space.sm, gap: 2 }}>
                <Numbered n={index + 1} label={item.occasion ? tk('occasion', item.occasion) : t('style.look')} />
                <Txt variant="small" muted style={{ fontSize: 10 }}>
                  {t('outfits.savedOn', { date: new Date(item.createdAt).toLocaleDateString(getLang() === 'ar' ? 'ar' : undefined) })}
                  {item.wornDates.length ? ` · ${t('outfits.wornCount', { n: item.wornDates.length })}` : ''}
                </Txt>
                {missing ? (
                  <Txt variant="small" color={c.accent} style={{ fontSize: 10 }}>
                    {t('outfits.missingPieces', { n: missing })}
                  </Txt>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}
