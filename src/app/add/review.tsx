import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';

import { materialOf } from '@/core/material';
import { SHOW } from '@/core/suggestions';
import { COLORS, PATTERNS, SEASONS, STYLES, SUBCATEGORY_BY_ID, subcategoriesFor } from '@/core/taxonomy';
import { CATEGORIES, type Category, type Garment, type Length, type Sleeve } from '@/core/types';
import { t, tk } from '@/i18n';
import { abandonDraft, cleanupAfterSave, finalizeDraft } from '@/state/addflow';
import { useApp } from '@/state/app';
import { setDraft, updateDraftGarment, useDraft } from '@/state/draft';
import { Banner, Button, Chip, ChipRow, Field, GarmentImage, Hairline, Header, Loading, Numbered, Screen, Txt } from '@/ui/components';
import { Icon } from '@/ui/icons';
import { fabricLabel } from '@/ui/outfit';
import { space } from '@/ui/theme';

const SLEEVES: Sleeve[] = ['sleeveless', 'short', 'long'];
const LENGTHS: Length[] = ['mini', 'knee', 'midi', 'maxi'];
const QUICK_FABRICS = ['cotton', 'linen', 'silk', 'satin', 'viscose', 'polyester', 'denim', 'wool', 'knit', 'cashmere', 'leather', 'suede', 'velvet', 'chiffon', 'lace', 'jersey'];

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export default function Review() {
  const app = useApp();
  const c = app.colors;
  const draft = useDraft();
  const [more, setMore] = useState(false);
  const [allColors, setAllColors] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!draft) {
    return (
      <Screen>
        <Header onBack={() => router.back()} />
        <Loading />
      </Screen>
    );
  }
  const g = draft.garment;
  const s = draft.suggestions;
  const set = (patch: Partial<Garment>) => updateDraftGarment(patch);

  const suggested = {
    cats: new Set<string>([s?.category?.value, ...(s?.alternatives ?? []).map((a) => SUBCATEGORY_BY_ID[a]?.category)].filter(Boolean) as string[]),
    subs: new Set<string>([s?.subcategory?.value, ...(s?.alternatives ?? [])].filter(Boolean) as string[]),
    colors: new Set<string>([s?.primaryColor?.value, ...(s?.accentColors ?? []).filter((a) => a.confidence >= SHOW).map((a) => a.value)].filter(Boolean) as string[]),
    pattern: s?.pattern?.value,
    styles: new Set<string>((s?.styles ?? []).map((x) => x.value)),
  };

  const statusText = !s
    ? null
    : s.status === 'ok'
      ? t('review.statusOk')
      : s.status === 'lowConfidence'
        ? t('review.statusLow')
        : s.status === 'unavailable'
          ? t('review.statusUnavailable')
          : t('review.statusFailed');

  const setCategory = (cat: Category) => {
    if (g.category === cat) return;
    set({ category: cat, subcategory: null });
  };
  const setSub = (id: string) => {
    const info = SUBCATEGORY_BY_ID[id];
    if (!info) return;
    if (g.subcategory === id) {
      set({ subcategory: null });
      return;
    }
    set({ subcategory: id, category: info.category, sleeve: g.sleeve ?? info.sleeve ?? null, length: g.length ?? info.length ?? null });
  };

  const leave = () => {
    if (draft.mode === 'edit') {
      abandonDraft();
      router.back();
      return;
    }
    Alert.alert(t('common.cancel'), undefined, [
      { text: t('common.back'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          abandonDraft();
          router.back();
        },
      },
    ]);
  };

  const retake = () => {
    if (draft.mode === 'new') {
      abandonDraft();
      router.replace('/add/camera');
    } else router.replace('/add/photo');
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const final = finalizeDraft();
      if (!final) return;
      await app.saveGarment(final);
      cleanupAfterSave(final);
      const mode = draft.mode;
      setDraft(null);
      if (mode === 'new') router.replace({ pathname: '/item/[id]', params: { id: final.id, saved: '1' } });
      else router.back();
    } catch (e) {
      setError(t('review.saveFailed', { reason: (e as Error).message || '—' }));
    } finally {
      setSaving(false);
    }
  };

  const colorChoices = allColors ? COLORS : COLORS.filter((x) => suggested.colors.has(x.id) || x.id === g.primaryColor || g.accentColors.includes(x.id) || ['black', 'white', 'grey', 'navy', 'beige', 'denim'].includes(x.id));
  const subs = g.category ? subcategoriesFor(g.category) : [];

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={t('review.title')} onBack={leave} backIcon={draft.mode === 'new' ? 'close' : 'back'} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: space.md, gap: space.lg, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <GarmentImage photo={g.photo} inset={0.1} style={{ width: 120, height: 180 }} />
            <View style={{ flex: 1, gap: space.sm, justifyContent: 'space-between' }}>
              {draft.analyzing ? (
                <Loading label={t('review.analyzing')} style={{ justifyContent: 'flex-start', padding: 0 }} />
              ) : statusText ? (
                <Txt variant="body" color={s?.status === 'ok' ? undefined : c.accent}>
                  {statusText}
                </Txt>
              ) : null}
              {s?.warnings.map((w) => (
                <Txt key={w} variant="small" color={c.accent}>
                  {t(`review.warn.${w}`)}
                </Txt>
              ))}
              <Button label={t('review.retake')} variant="text" icon="camera" onPress={retake} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
            </View>
          </View>

          {g.lookupSource ? <Banner text={t('review.imported', { source: g.lookupSource })} /> : null}

          <View style={{ gap: space.sm }}>
            <Numbered n={1} label={t('review.type')} />
            <ChipRow>
              {CATEGORIES.map((cat) => (
                <Chip key={cat} label={tk('cat', cat)} selected={g.category === cat} suggested={suggested.cats.has(cat)} onPress={() => setCategory(cat)} />
              ))}
            </ChipRow>
            {subs.length ? (
              <ChipRow>
                {subs.map((sub) => (
                  <Chip key={sub.id} label={tk('sub', sub.id)} selected={g.subcategory === sub.id} suggested={suggested.subs.has(sub.id)} onPress={() => setSub(sub.id)} />
                ))}
              </ChipRow>
            ) : null}
          </View>
          <Hairline />

          <View style={{ gap: space.sm }}>
            <Numbered n={2} label={t('review.colour')} right={<Button label={allColors ? '−' : '+'} variant="text" onPress={() => setAllColors(!allColors)} />} />
            <ChipRow>
              {colorChoices.map((col) => (
                <Chip key={col.id} label={tk('color', col.id)} swatch={col.hex} selected={g.primaryColor === col.id} suggested={suggested.colors.has(col.id)} onPress={() => set({ primaryColor: g.primaryColor === col.id ? null : col.id, accentColors: g.accentColors.filter((a) => a !== col.id) })} />
              ))}
            </ChipRow>
            <Txt variant="small" muted>
              {t('review.accents')}
            </Txt>
            <ChipRow>
              {colorChoices
                .filter((col) => col.id !== g.primaryColor)
                .map((col) => (
                  <Chip key={col.id} label={tk('color', col.id)} swatch={col.hex} selected={g.accentColors.includes(col.id)} onPress={() => set({ accentColors: toggle(g.accentColors, col.id).slice(-3) })} />
                ))}
            </ChipRow>
          </View>
          <Hairline />

          <View style={{ gap: space.sm }}>
            <Numbered n={3} label={t('review.pattern')} />
            <ChipRow>
              {PATTERNS.map((p) => (
                <Chip key={p} label={tk('pattern', p)} selected={g.pattern === p} suggested={suggested.pattern === p} onPress={() => set({ pattern: g.pattern === p ? null : p })} />
              ))}
            </ChipRow>
          </View>
          <Hairline />

          <View style={{ gap: space.sm }}>
            <Numbered n={4} label={t('review.style')} />
            <ChipRow>
              {STYLES.map((st) => (
                <Chip key={st} label={tk('style', st)} selected={g.styles.includes(st)} suggested={suggested.styles.has(st)} onPress={() => set({ styles: toggle(g.styles, st) })} />
              ))}
            </ChipRow>
          </View>
          <Hairline />

          <Pressable onPress={() => setMore(!more)} accessibilityRole="button" accessibilityState={{ expanded: more }}>
            <Numbered n={5} label={t('review.more')} right={<Icon name="chevron" color={c.text} size={18} />} />
          </Pressable>
          {more ? (
            <View style={{ gap: space.md }}>
              <Txt variant="small" muted>
                {t('review.moreNote')}
              </Txt>
              <Txt variant="small" muted>
                {t('review.formality')}
              </Txt>
              <ChipRow>
                {[1, 2, 3, 4, 5].map((f) => (
                  <Chip key={f} label={t(`formality.${f}` as 'formality.1')} selected={g.formality === f} suggested={s?.formality?.value === f} onPress={() => set({ formality: g.formality === f ? null : f })} />
                ))}
              </ChipRow>
              <Txt variant="small" muted>
                {t('review.seasons')}
              </Txt>
              <ChipRow>
                {SEASONS.map((se) => (
                  <Chip key={se} label={tk('season', se)} selected={g.seasons.includes(se)} suggested={!!s?.seasons?.value.includes(se)} onPress={() => set({ seasons: toggle(g.seasons, se) })} />
                ))}
              </ChipRow>
              {g.category === 'top' || g.category === 'dress' || g.category === 'outerwear' ? (
                <>
                  <Txt variant="small" muted>
                    {t('review.sleeves')}
                  </Txt>
                  <ChipRow>
                    {SLEEVES.map((sl) => (
                      <Chip key={sl} label={tk('sleeve', sl)} selected={g.sleeve === sl} onPress={() => set({ sleeve: g.sleeve === sl ? null : sl })} />
                    ))}
                  </ChipRow>
                </>
              ) : null}
              {g.category === 'bottom' || g.category === 'dress' ? (
                <>
                  <Txt variant="small" muted>
                    {t('review.length')}
                  </Txt>
                  <ChipRow>
                    {LENGTHS.map((l) => (
                      <Chip key={l} label={tk('length', l)} selected={g.length === l} onPress={() => set({ length: g.length === l ? null : l })} />
                    ))}
                  </ChipRow>
                </>
              ) : null}
              <Field label={t('review.name')} value={g.name ?? ''} onChangeText={(v) => set({ name: v || null })} autoCapitalize="sentences" />
              <Field label={t('review.price')} value={g.price ?? ''} onChangeText={(v) => set({ price: v || null })} autoCapitalize="none" />
              <Field label={t('review.brand')} value={g.brand ?? ''} onChangeText={(v) => set({ brand: v || null })} autoCapitalize="words" />
              <Field label={t('review.size')} value={g.size ?? ''} onChangeText={(v) => set({ size: v || null })} autoCapitalize="characters" />
              <Field label={t('review.material')} value={fabricLabel(g.material)} onChangeText={(v) => set({ material: v || null })} />
              <ChipRow>
                {QUICK_FABRICS.map((f) => (
                  <Chip key={f} label={tk('fabric', f)} selected={materialOf(g.material)?.id === f} onPress={() => set({ material: materialOf(g.material)?.id === f ? null : f })} />
                ))}
              </ChipRow>
              <Field label={t('review.productCode')} value={g.productCode ?? ''} onChangeText={(v) => set({ productCode: v || null })} autoCapitalize="characters" />
              <Field label={t('review.notes')} value={g.notes ?? ''} onChangeText={(v) => set({ notes: v || null })} multiline />
            </View>
          ) : null}
          <Hairline />

          <Pressable onPress={() => router.push('/add/scan')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 }}>
            <Icon name="barcode" color={c.text} size={20} />
            <Txt variant="label" style={{ flex: 1 }}>
              {t('review.scan')}
            </Txt>
            <Txt variant="small" muted>
              {t('review.scanSub')}
            </Txt>
          </Pressable>

          {s && s.labels.length ? (
            <Pressable onPress={() => setShowLabels(!showLabels)} accessibilityRole="button" accessibilityState={{ expanded: showLabels }}>
              <Txt variant="small" muted style={{ textDecorationLine: 'underline' }}>
                {t('review.whatModelSaw')}
              </Txt>
              {showLabels ? (
                <Txt variant="small" muted style={{ marginTop: 6, textTransform: 'none' }}>
                  {s.labels
                    .slice(0, 10)
                    .map((l) => `${l.text} ${Math.round(l.confidence * 100)}%`)
                    .join(' · ')}
                </Txt>
              ) : null}
            </Pressable>
          ) : null}

          {error ? <Banner tone="error" text={error} /> : null}
          {draft.consider ? (
            <>
              <Button label={t('consider.check')} variant="primary" icon="sparkle" onPress={() => router.push('/consider')} />
              <Button label={t('consider.saveAnyway')} variant="text" onPress={save} busy={saving} />
            </>
          ) : (
            <Button label={g.category ? t('review.save') : t('review.saveNoType')} variant="primary" onPress={save} busy={saving} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
