import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { considerPiece, type Verdict } from '@/core/consider';
import { MAX_OUTFITS } from '@/core/engine';
import { t } from '@/i18n';
import { abandonDraft, cleanupAfterSave, finalizeDraft } from '@/state/addflow';
import { useApp } from '@/state/app';
import { setDraft, useDraft } from '@/state/draft';
import { Banner, Button, GarmentImage, Hairline, Header, Loading, Numbered, Screen, Txt } from '@/ui/components';
import { Collage, describeGarment, reasonSentence } from '@/ui/outfit';
import { space } from '@/ui/theme';

const HEADLINE: Record<Verdict, 'consider.v.strong' | 'consider.v.good' | 'consider.v.duplicate' | 'consider.v.few' | 'consider.v.needsType'> = {
  strong: 'consider.v.strong',
  good: 'consider.v.good',
  duplicate: 'consider.v.duplicate',
  few: 'consider.v.few',
  needsType: 'consider.v.needsType',
};

/**
 * "Should I buy this?" result: what the piece in the shop adds to the user's own closet. Runs on the phone
 * from the closet's tags; the piece is only saved if the user says they bought it.
 */
export default function Consider() {
  const app = useApp();
  const draft = useDraft();
  const closet = app.closetFor('mine');
  const g = draft?.garment;
  const result = useMemo(() => (g ? considerPiece(closet, g) : null), [closet, g]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!draft || !g || !result) {
    return (
      <Screen>
        <Header onBack={() => router.back()} />
        <Loading />
      </Screen>
    );
  }
  const withCandidate = [...closet.filter((x) => x.id !== g.id), g];
  const byId = new Map(withCandidate.map((x) => [x.id, x]));
  const count = result.outfitCount >= MAX_OUTFITS ? `${MAX_OUTFITS}+` : String(result.outfitCount);

  const bought = async () => {
    setSaving(true);
    setError(null);
    try {
      const final = finalizeDraft();
      if (!final) return;
      await app.saveGarment(final);
      cleanupAfterSave(final);
      setDraft(null);
      router.dismissAll();
      router.push({ pathname: '/item/[id]', params: { id: final.id, saved: '1' } });
    } catch (e) {
      setError(t('review.saveFailed', { reason: (e as Error).message || '—' }));
    } finally {
      setSaving(false);
    }
  };
  const pass = () => {
    abandonDraft();
    router.dismissAll();
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={t('consider.title')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: space.md, gap: space.lg, paddingBottom: space.xxl }}>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <GarmentImage photo={g.photo} inset={0.1} style={{ width: 110, height: 165 }} label={describeGarment(g)} />
          <View style={{ flex: 1, gap: space.sm, justifyContent: 'center' }}>
            <Txt variant="displaySm" accessibilityRole="header">
              {t(HEADLINE[result.verdict])}
            </Txt>
            {g.price ? (
              <Txt variant="small" muted>
                {g.price}
              </Txt>
            ) : null}
          </View>
        </View>

        {result.verdict === 'needsType' ? (
          <Banner tone="warn" text={t('consider.needsTypeHint')} action={{ label: t('consider.setType'), onPress: () => router.back() }} />
        ) : (
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <Stat value={count} label={t('consider.outfits')} />
            <Stat value={String(result.pairsWith.length)} label={t('consider.pairsWith')} />
            <Stat value={String(result.nearDuplicates.length)} label={t('consider.similar')} />
          </View>
        )}
        {closet.length === 0 ? <Banner tone="info" text={t('consider.emptyCloset')} /> : null}

        {result.nearDuplicates.length ? (
          <View style={{ gap: space.sm }}>
            <Numbered label={t('consider.alreadyOwn')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {result.nearDuplicates.map((d) => {
                const owned = byId.get(d.id);
                return (
                  <Pressable key={d.id} onPress={() => router.push(`/item/${d.id}`)} accessibilityRole="button" accessibilityLabel={describeGarment(owned)} style={{ width: 96, gap: 4 }}>
                    <GarmentImage photo={owned?.photo} inset={0.08} style={{ width: 96, height: 128 }} />
                    <Txt variant="small" muted numberOfLines={1}>
                      {t('consider.match', { n: Math.round(d.similarity * 100) })}
                    </Txt>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {result.topOutfits.length ? (
          <View style={{ gap: space.sm }}>
            <Numbered label={t('consider.wearItWith')} />
            {result.topOutfits.map((o) => (
              <View key={o.key} style={{ gap: 6 }}>
                <Collage items={o.items} closet={withCandidate} />
                <Txt variant="body" muted>
                  {reasonSentence(o.reasons, withCandidate)}
                </Txt>
              </View>
            ))}
          </View>
        ) : null}

        <Hairline />
        {error ? <Banner tone="error" text={error} /> : null}
        <Button label={t('consider.bought')} variant="primary" icon="check" onPress={bought} busy={saving} />
        <Button label={t('consider.pass')} variant="outline" onPress={pass} disabled={saving} />
        <Txt variant="small" muted style={{ textAlign: 'center' }}>
          {t('consider.private')}
        </Txt>
      </ScrollView>
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Txt variant="displaySm">{value}</Txt>
      <Txt variant="small" muted>
        {label}
      </Txt>
    </View>
  );
}
