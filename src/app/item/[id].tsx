import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { COLOR_BY_ID } from '@/core/taxonomy';
import { getLang, t, tk } from '@/i18n';
import { aiReady } from '@/services/ai';
import { photoSource } from '@/services/photos';
import { canAdjustPhoto, cleanupAfterSave, redoStudio, startEditDraft, startReplacePhoto } from '@/state/addflow';
import { useApp } from '@/state/app';
import { pickPhotoFromLibrary } from '@/state/pick';
import { Banner, Button, GarmentImage, Hairline, Header, IconButton, SampleTag, Screen, Txt } from '@/ui/components';
import { describeGarment, fabricLabel } from '@/ui/outfit';
import { space } from '@/ui/theme';

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <View style={{ flexDirection: 'row', paddingVertical: 10, gap: space.md }}>
      <Txt variant="small" muted style={{ width: 120 }}>
        {label}
      </Txt>
      <Txt variant="body" style={{ flex: 1 }}>
        {value}
      </Txt>
    </View>
  );
}

export default function ItemDetail() {
  const app = useApp();
  const c = app.colors;
  const { id, saved } = useLocalSearchParams<{ id: string; saved?: string }>();
  const g = app.findGarment(id);
  const [redoing, setRedoing] = useState(false);
  const [redoError, setRedoError] = useState<string | null>(null);

  if (!g) {
    return (
      <Screen>
        <Header onBack={() => router.back()} />
        <Txt variant="body" style={{ padding: space.md }}>
          {t('item.notFound')}
        </Txt>
      </Screen>
    );
  }

  const mine = !g.isSample;
  const photoMissing = !photoSource(g.photo);
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(getLang() === 'ar' ? 'ar' : undefined);

  const remove = () =>
    Alert.alert(t('item.delete'), t('item.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await app.removeGarment(g.id);
          router.back();
        },
      },
    ]);

  const newStudio = async () => {
    setRedoing(true);
    setRedoError(null);
    try {
      const next = await redoStudio(app.settings, g, describeGarment(g));
      await app.saveGarment(next);
      cleanupAfterSave(next);
    } catch (e) {
      setRedoError((e as Error).message || 'error');
    } finally {
      setRedoing(false);
    }
  };

  const replace = () =>
    Alert.alert(t('item.retakePhoto'), undefined, [
      { text: t('today.takePhoto'), onPress: () => router.push({ pathname: '/add/camera', params: { replace: g.id } }) },
      {
        text: t('today.choosePhoto'),
        onPress: async () => {
          try {
            const uri = await pickPhotoFromLibrary();
            if (!uri) return;
            await startReplacePhoto(g, uri, app.settings);
            router.push('/add/photo');
          } catch {
            Alert.alert(t('photo.importFailed'));
          }
        },
      },
      { text: t('common.cancel'), style: 'cancel' },
    ]);

  return (
    <Screen>
      <Header title={g.category ? tk('cat', g.category) : t('cat.unknown')} onBack={() => router.back()} right={
          mine ? (
            <>
              <IconButton name="pencil" label={t('item.edit')} onPress={() => { startEditDraft(g); router.push('/add/review'); }} />
              <IconButton name="trash" label={t('item.delete')} onPress={remove} />
            </>
          ) : null
        } />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
        <GarmentImage photo={g.photo} inset={0.1} style={{ width: '100%', aspectRatio: 1 / 1.25 }} label={describeGarment(g)} />
        <View style={{ padding: space.md, gap: space.md }}>
          {saved ? <Banner text={t('item.saved')} /> : null}
          {photoMissing && mine ? <Banner tone="warn" text={t('item.photoMissing')} action={{ label: t('item.retakePhoto'), onPress: replace }} /> : null}
          <View style={{ gap: 6 }}>
            {g.isSample ? <SampleTag /> : null}
            <Txt variant="displaySm" style={{ textTransform: 'capitalize' }}>
              {g.category ? describeGarment(g) : t('closet.needsDetails')}
            </Txt>
            {g.name ? <Txt variant="body">{g.name}</Txt> : null}
            {g.brand || g.price ? (
              <Txt variant="label" muted>
                {[g.brand, g.price].filter(Boolean).join(' · ')}
              </Txt>
            ) : null}
          </View>

          {g.category ? (
            <Button label={t('item.styleThis')} variant="primary" icon="sparkle" onPress={() => router.push({ pathname: '/style', params: { anchor: g.id } })} />
          ) : (
            <Banner tone="warn" text={t('item.needsType')} action={mine ? { label: t('item.edit'), onPress: () => { startEditDraft(g); router.push('/add/review'); } } : undefined} />
          )}

          <Hairline />
          <View>
            <Row label={t('review.type')} value={g.subcategory ? tk('sub', g.subcategory) : g.category ? tk('cat', g.category) : null} />
            <Row label={t('review.colour')} value={g.primaryColor ? tk('color', g.primaryColor) : null} />
            <Row label={t('review.accents')} value={g.accentColors.map((x) => tk('color', x)).join(', ')} />
            <Row label={t('review.pattern')} value={g.pattern ? tk('pattern', g.pattern) : null} />
            <Row label={t('review.style')} value={g.styles.map((x) => tk('style', x)).join(', ')} />
            <Row label={t('review.formality')} value={g.formality ? t(`formality.${g.formality}` as 'formality.1') : null} />
            <Row label={t('review.seasons')} value={g.seasons.map((x) => tk('season', x)).join(', ')} />
            <Row label={t('review.sleeves')} value={g.sleeve ? tk('sleeve', g.sleeve) : null} />
            <Row label={t('review.length')} value={g.length ? tk('length', g.length) : null} />
            <Row label={t('review.size')} value={g.size} />
            <Row label={t('review.material')} value={fabricLabel(g.material) || null} />
            <Row label={t('review.productCode')} value={g.productCode} />
            <Row label={t('review.notes')} value={g.notes} />
            <Row label={t('item.timesWorn')} value={String(g.timesWorn)} />
            <Row label={t('item.lastWorn')} value={g.lastWornAt ? fmtDate(g.lastWornAt) : t('item.never')} />
          </View>
          {g.primaryColor && COLOR_BY_ID[g.primaryColor] ? (
            <View style={{ flexDirection: 'row', gap: 2 }}>
              {[g.primaryColor, ...g.accentColors].map((col) => (
                <View key={col} style={{ width: 28, height: 28, backgroundColor: COLOR_BY_ID[col]?.hex, borderWidth: 1, borderColor: c.hairline }} />
              ))}
            </View>
          ) : null}
          {g.productUrl ? (
            <Pressable onPress={() => WebBrowser.openBrowserAsync(g.productUrl!)} accessibilityRole="link">
              <Txt variant="label" style={{ textDecorationLine: 'underline' }}>
                {t('item.source')}
                {g.lookupSource ? ` · ${g.lookupSource}` : ''}
              </Txt>
            </Pressable>
          ) : null}

          {mine ? (
            <View style={{ gap: space.sm, marginTop: space.md }}>
              {aiReady(app.settings) && canAdjustPhoto(g) ? <Button label={redoing ? t('item.studioWorking') : t('item.newStudio')} icon="sparkle" onPress={newStudio} busy={redoing} /> : null}
              {redoError ? <Banner tone="warn" text={t('photo.aiFailed', { reason: redoError })} /> : null}
              <Button label={t('item.edit')} icon="sliders" onPress={() => { startEditDraft(g); router.push('/add/review'); }} />
              {canAdjustPhoto(g) ? <Button label={t('item.adjustPhoto')} icon="crop" onPress={() => { startEditDraft(g); router.push('/add/photo'); }} /> : null}
              <Button label={t('item.retakePhoto')} icon="camera" onPress={replace} />
            </View>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}
