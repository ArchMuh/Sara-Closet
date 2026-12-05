import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';

import { COLORS } from '@/core/taxonomy';
import { CATEGORIES, type Category, type Garment } from '@/core/types';
import { t, tk } from '@/i18n';
import { useApp, type WardrobeSource } from '@/state/app';
import { Chip, ChipRow, IconButton, ProductCard, SampleTag, Screen, Txt } from '@/ui/components';
import { Icon } from '@/ui/icons';
import { describeGarment } from '@/ui/outfit';
import { space, type } from '@/ui/theme';

type CatFilter = 'all' | Category | 'needs';

function matchesQuery(g: Garment, q: string): boolean {
  if (!q) return true;
  const hay = [
    g.category ? tk('cat', g.category) : '',
    g.subcategory ? tk('sub', g.subcategory) : '',
    g.primaryColor ? tk('color', g.primaryColor) : '',
    ...g.accentColors.map((c) => tk('color', c)),
    g.pattern ? tk('pattern', g.pattern) : '',
    ...g.styles.map((s) => tk('style', s)),
    ...g.seasons.map((s) => tk('season', s)),
    g.brand ?? '',
    g.material ?? '',
    g.size ?? '',
    g.notes ?? '',
    g.productCode ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

/** Second card line, in the spot a catalogue shows the price: brand, else colour, plus wear count. */
function cardSubline(g: Garment): string {
  const lead = g.brand?.trim() || (g.primaryColor ? tk('color', g.primaryColor) : '');
  const worn = g.timesWorn ? t('closet.worn', { n: g.timesWorn }) : '';
  return [lead, worn].filter(Boolean).join(' · ');
}

export default function Closet() {
  const app = useApp();
  const c = app.colors;
  const params = useLocalSearchParams<{ filter?: string }>();
  const [source, setSource] = useState<WardrobeSource>('mine');
  const [cat, setCat] = useState<CatFilter>(params.filter === 'needs' ? 'needs' : 'all');
  const [color, setColor] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [q, setQ] = useState('');
  const { width } = useWindowDimensions();
  const GUTTER = space.md + 4;
  const colW = (width - space.md * 2 - GUTTER) / 2;

  const all = app.closetFor(source);
  const list = useMemo(
    () =>
      all.filter(
        (g) =>
          (cat === 'all' || (cat === 'needs' ? !g.category : g.category === cat)) &&
          (!color || g.primaryColor === color || g.accentColors.includes(color)) &&
          matchesQuery(g, q.trim()),
      ),
    [all, cat, color, q],
  );
  const usedColors = useMemo(() => COLORS.filter((col) => all.some((g) => g.primaryColor === col.id || g.accentColors.includes(col.id))), [all]);
  const needs = all.filter((g) => !g.category).length;

  const sourceTab = (s: WardrobeSource, label: string) => (
    <Pressable onPress={() => setSource(s)} accessibilityRole="tab" accessibilityState={{ selected: source === s }} style={{ minHeight: 44, justifyContent: 'center', gap: 4 }}>
      <Txt variant={source === s ? 'labelStrong' : 'label'} muted={source !== s}>
        {label}
      </Txt>
      <View style={{ height: 1, backgroundColor: source === s ? c.text : 'transparent' }} />
    </Pressable>
  );

  return (
    <Screen>
      <View style={{ paddingHorizontal: space.md, paddingTop: space.sm, gap: space.sm }}>
        <View style={[styles.search, { borderBottomColor: c.text }]}>
          <Icon name="search" color={c.text} size={20} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t('closet.search').toUpperCase()}
            placeholderTextColor={c.textMuted}
            style={[type.label, { flex: 1, color: c.text, paddingVertical: 10, textTransform: 'none' }]}
            accessibilityLabel={t('closet.search')}
            returnKeyType="search"
            autoCorrect={false}
          />
          {q ? <IconButton name="close" label={t('common.close')} onPress={() => setQ('')} size={18} /> : null}
          <IconButton name="sliders" label={t('style.filters')} onPress={() => setShowFilters((v) => !v)} size={20} />
        </View>
        <View style={{ flexDirection: 'row', gap: space.lg }} accessibilityRole="tablist">
          {sourceTab('mine', t('closet.mine'))}
          {sourceTab('sample', t('closet.sample'))}
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => router.push({ pathname: '/insights', params: { source } })} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Txt variant="label" style={{ textDecorationLine: 'underline' }}>
              {t('insights.title')}
            </Txt>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingVertical: 4 }}>
          {(['all', ...CATEGORIES] as CatFilter[]).concat(needs ? ['needs'] : []).map((k) => (
            <Pressable key={k} onPress={() => setCat(k)} accessibilityRole="button" accessibilityState={{ selected: cat === k }} style={{ minHeight: 36, justifyContent: 'center' }}>
              <Txt variant={cat === k ? 'labelStrong' : 'small'} muted={cat !== k} color={k === 'needs' && cat !== k ? c.accent : undefined} style={{ fontSize: 12 }}>
                {k === 'all' ? t('closet.all') : k === 'needs' ? `${t('closet.needsDetails')} (${needs})` : tk('cats', k)}
              </Txt>
            </Pressable>
          ))}
        </ScrollView>
        {showFilters && usedColors.length ? (
          <ChipRow>
            {usedColors.map((col) => (
              <Chip key={col.id} label={tk('color', col.id)} swatch={col.hex} selected={color === col.id} onPress={() => setColor(color === col.id ? null : col.id)} />
            ))}
          </ChipRow>
        ) : null}
        {source === 'sample' ? (
          <Txt variant="small" muted>
            {t('closet.sampleNote')}
          </Txt>
        ) : null}
      </View>
      <FlatList
        data={list}
        key="grid"
        numColumns={2}
        keyExtractor={(g) => g.id}
        columnWrapperStyle={{ gap: GUTTER, paddingHorizontal: space.md }}
        contentContainerStyle={{ gap: space.xl, paddingTop: space.lg, paddingBottom: space.xxl }}
        ListEmptyComponent={
          <Txt variant="label" muted style={{ textAlign: 'center', padding: space.xl }}>
            {all.length ? t('closet.noResults') : t('closet.empty')}
          </Txt>
        }
        renderItem={({ item }) => (
          <ProductCard
            photo={item.photo}
            width={colW}
            name={item.category ? describeGarment(item) : t('closet.needsDetails')}
            nameColor={!item.category ? c.accent : undefined}
            sub={cardSubline(item)}
            badge={item.isSample ? <SampleTag /> : null}
            accessibilityLabel={describeGarment(item)}
            onPress={() => router.push(`/item/${item.id}`)}
            onPlus={item.category ? () => router.push({ pathname: '/style', params: { anchor: item.id } }) : undefined}
            plusLabel={t('item.styleThis')}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderBottomWidth: 1 },
});
