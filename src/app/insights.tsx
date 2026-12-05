import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { formatAmount, UNWORN_DAYS, wardrobeInsights } from '@/core/insights';
import { COLOR_BY_ID } from '@/core/taxonomy';
import type { Garment } from '@/core/types';
import { t, tk } from '@/i18n';
import { useApp, type WardrobeSource } from '@/state/app';
import { Banner, GarmentImage, Hairline, Header, Numbered, Screen, Txt } from '@/ui/components';
import { describeGarment } from '@/ui/outfit';
import { space } from '@/ui/theme';

/** A row of small piece tiles, each with one line under it. Tapping opens the piece. */
function PieceRow({ ids, byId, caption }: { ids: string[]; byId: Map<string, Garment>; caption: (id: string) => string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.md }}>
      {ids.map((id) => {
        const g = byId.get(id);
        return (
          <Pressable key={id} onPress={() => router.push(`/item/${id}`)} accessibilityRole="button" accessibilityLabel={`${describeGarment(g)}, ${caption(id)}`} style={{ width: 100, gap: 4 }}>
            <GarmentImage photo={g?.photo} inset={0.08} style={{ width: 100, height: 132 }} />
            <Txt variant="small" numberOfLines={2} style={{ fontSize: 10 }}>
              {caption(id)}
            </Txt>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Wardrobe insights: cost per wear, pieces not worn lately, colour and category mix, and what to pass on. */
export default function InsightsScreen() {
  const app = useApp();
  const c = app.colors;
  const source: WardrobeSource = useLocalSearchParams<{ source?: string }>().source === 'sample' ? 'sample' : 'mine';
  const closet = app.closetFor(source);
  const ins = useMemo(() => wardrobeInsights(closet), [closet]);
  const byId = useMemo(() => new Map(closet.map((g) => [g.id, g])), [closet]);
  const money = (n: number) => `${formatAmount(n)}${ins.currency ? ` ${ins.currency}` : ''}`;
  const cpw = ins.costPerWear;
  const best = cpw.filter((x) => x.wears > 0).slice(0, 6);
  const worst = [...cpw].reverse().slice(0, 6);

  if (!closet.length) {
    return (
      <Screen>
        <Header title={t('insights.title')} onBack={() => router.back()} />
        <View style={{ padding: space.md }}>
          <Banner text={t('insights.empty')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title={t('insights.title')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingVertical: space.md, gap: space.lg, paddingBottom: space.xxl }}>
        <View style={{ flexDirection: 'row', gap: space.md, paddingHorizontal: space.md }}>
          <Stat value={String(ins.total)} label={t('insights.pieces')} />
          <Stat value={ins.priced ? money(ins.totalValue) : '—'} label={t('insights.value')} />
          <Stat value={String(ins.unworn.length)} label={t('insights.unwornCount', { n: UNWORN_DAYS })} />
        </View>

        <Hairline />
        <View style={{ gap: space.sm }}>
          <View style={{ paddingHorizontal: space.md }}>
            <Numbered n={1} label={t('insights.costPerWear')} />
          </View>
          {ins.priced < 2 ? (
            <View style={{ paddingHorizontal: space.md }}>
              <Banner text={t('insights.addPrices')} />
            </View>
          ) : (
            <>
              {best.length ? (
                <>
                  <Txt variant="small" muted style={{ paddingHorizontal: space.md }}>
                    {t('insights.bestValue')}
                  </Txt>
                  <PieceRow ids={best.map((x) => x.id)} byId={byId} caption={(id) => t('insights.perWear', { amount: money(cpw.find((x) => x.id === id)!.perWear) })} />
                </>
              ) : null}
              <Txt variant="small" muted style={{ paddingHorizontal: space.md }}>
                {t('insights.worstValue')}
              </Txt>
              <PieceRow
                ids={worst.map((x) => x.id)}
                byId={byId}
                caption={(id) => {
                  const x = cpw.find((y) => y.id === id)!;
                  return x.wears ? t('insights.perWearN', { amount: money(x.perWear), n: x.wears }) : t('insights.neverWorn', { amount: money(x.price.amount) });
                }}
              />
            </>
          )}
        </View>

        <Hairline />
        <View style={{ gap: space.sm }}>
          <View style={{ paddingHorizontal: space.md }}>
            <Numbered n={2} label={t('insights.unworn', { n: UNWORN_DAYS })} />
          </View>
          {ins.unworn.length ? (
            <PieceRow ids={ins.unworn.map((u) => u.id)} byId={byId} caption={(id) => t('insights.days', { n: ins.unworn.find((u) => u.id === id)!.days })} />
          ) : (
            <Txt variant="body" muted style={{ paddingHorizontal: space.md }}>
              {t('insights.allWorn')}
            </Txt>
          )}
        </View>

        <Hairline />
        <View style={{ gap: space.sm, paddingHorizontal: space.md }}>
          <Numbered n={3} label={t('insights.colors')} />
          <View style={{ flexDirection: 'row', height: 22, borderWidth: 1, borderColor: c.hairline }} accessible accessibilityLabel={ins.colors.map((x) => `${tk('color', x.key)} ${Math.round(x.share * 100)}%`).join(', ')}>
            {ins.colors.map((x) => (
              <View key={x.key} style={{ flex: x.count, backgroundColor: COLOR_BY_ID[x.key]?.hex ?? c.photoBg }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: 4 }}>
            {ins.colors.slice(0, 8).map((x) => (
              <View key={x.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COLOR_BY_ID[x.key]?.hex ?? c.photoBg, borderWidth: 1, borderColor: c.hairline }} />
                <Txt variant="small">{`${x.key === 'unknown' ? t('insights.noColor') : tk('color', x.key)} ${Math.round(x.share * 100)}%`}</Txt>
              </View>
            ))}
          </View>
        </View>

        <View style={{ gap: space.sm, paddingHorizontal: space.md }}>
          <Numbered n={4} label={t('insights.categories')} />
          {ins.categories.map((x) => (
            <View key={x.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Txt variant="small" style={{ width: 96 }}>
                {tk('cats', x.key)}
              </Txt>
              <View style={{ flex: 1, height: 8, backgroundColor: c.photoBg }}>
                <View style={{ width: `${Math.round(x.share * 100)}%`, height: 8, backgroundColor: c.text }} />
              </View>
              <Txt variant="small" muted style={{ width: 28, textAlign: 'right' }}>
                {x.count}
              </Txt>
            </View>
          ))}
        </View>

        <Hairline />
        <View style={{ gap: space.sm }}>
          <View style={{ paddingHorizontal: space.md }}>
            <Numbered n={5} label={t('insights.declutter')} />
          </View>
          {ins.declutter.length ? (
            <>
              <Txt variant="body" muted style={{ paddingHorizontal: space.md }}>
                {t('insights.declutterSub', { n: UNWORN_DAYS })}
              </Txt>
              <PieceRow
                ids={ins.declutter.map((d) => d.id)}
                byId={byId}
                caption={(id) => {
                  const d = ins.declutter.find((x) => x.id === id)!;
                  return d.reason === 'duplicate' ? t('insights.reasonDuplicate', { other: describeGarment(byId.get(d.otherId!)) }) : t('insights.reasonHard');
                }}
              />
            </>
          ) : (
            <Txt variant="body" muted style={{ paddingHorizontal: space.md }}>
              {t('insights.declutterNone')}
            </Txt>
          )}
        </View>
        <Txt variant="small" muted style={{ paddingHorizontal: space.md, textAlign: 'center' }}>
          {t('insights.private')}
        </Txt>
      </ScrollView>
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Txt variant="displaySm" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Txt>
      <Txt variant="small" muted>
        {label}
      </Txt>
    </View>
  );
}
