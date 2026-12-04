import { uuid } from 'expo';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { SLOT_ORDER } from '@/core/engine';
import type { Slot } from '@/core/types';
import { t, tk } from '@/i18n';
import { aiReady, aiTryOn, type ModelPerson } from '@/services/ai';
import { deleteFile, fileExists, fileUri, importLookPhoto, importMePhoto } from '@/services/photos';
import { useApp, type WardrobeSource } from '@/state/app';
import { pickPhotoFromLibrary, takePhotoWithCamera } from '@/state/pick';
import { Banner, Button, Chip, ChipRow, GarmentImage, Header, IconButton, Loading, Screen, Txt } from '@/ui/components';
import { aiLabel, describeGarment } from '@/ui/outfit';
import { space } from '@/ui/theme';

/**
 * "See it on a model": one AI photo of a model wearing every piece of a look, including shoes, bags and
 * accessories. Params: items (JSON slot → garment id), source, and outfit (a saved look's id), if any.
 */
export default function TryOn() {
  const app = useApp();
  const c = app.colors;
  const params = useLocalSearchParams<{ items?: string; source?: string; outfit?: string }>();
  const source: WardrobeSource = params.source === 'sample' ? 'sample' : 'mine';
  const closet = app.closetFor(source);
  const saved = params.outfit ? app.outfits.find((o) => o.id === params.outfit) : undefined;
  const items: Partial<Record<Slot, string>> = (() => {
    if (saved) return saved.items;
    try {
      return JSON.parse(params.items ?? '{}');
    } catch {
      return {};
    }
  })();
  const pieces = SLOT_ORDER.filter((s) => items[s])
    .map((slot) => ({ slot, g: closet.find((x) => x.id === items[slot]) }))
    .filter((p): p is { slot: Slot; g: NonNullable<typeof p.g> } => !!p.g);

  const [person, setPerson] = useState<ModelPerson>(app.settings.modelPerson);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keptId, setKeptId] = useState<string | null>(null);
  const existing = saved?.modelPhoto && fileExists(saved.modelPhoto) ? fileUri(saved.modelPhoto) : null;
  const shown = result ?? existing;
  const ready = aiReady(app.settings);
  const mePhotos = app.settings.mePhotos.filter((p) => fileExists(p)).slice(-2);
  const meFace = app.settings.meFace && fileExists(app.settings.meFace) ? app.settings.meFace : null;
  const needsMe = person === 'me' && !meFace;

  const addMePhoto = (kind: 'face' | 'body') => {
    const add = async (get: () => Promise<string | null>) => {
      try {
        const uri = await get();
        if (!uri) return;
        const rel = await importMePhoto(uri);
        if (kind === 'face') {
          deleteFile(meFace);
          await app.updateSetting('meFace', rel);
        } else await app.updateSetting('mePhotos', [...mePhotos, rel].slice(-2));
      } catch {
        Alert.alert(t('photo.importFailed'));
      }
    };
    Alert.alert(kind === 'face' ? t('tryon.me.faceTitle') : t('tryon.me.addTitle'), `${kind === 'face' ? t('tryon.me.faceTips') : t('tryon.me.bodyTips')}\n\n${t('tryon.me.consent')}`, [
      { text: t('today.takePhoto'), onPress: () => add(takePhotoWithCamera) },
      { text: t('today.choosePhoto'), onPress: () => add(pickPhotoFromLibrary) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  const removeMePhoto = (rel: string) =>
    Alert.alert(t('tryon.me.removeTitle'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          deleteFile(rel);
          if (rel === meFace) await app.updateSetting('meFace', null);
          else await app.updateSetting('mePhotos', mePhotos.filter((p) => p !== rel));
        },
      },
    ]);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const uri = await aiTryOn(app.settings, pieces.map((p) => ({ slot: p.slot, label: aiLabel(p.g), photo: p.g.photo })), person, { face: meFace, body: mePhotos });
      setResult(uri);
      setKeptId(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } catch (e) {
      setError((e as Error).message || 'error');
    } finally {
      setBusy(false);
    }
  };

  const keep = async () => {
    if (!result) return;
    const now = new Date().toISOString();
    const outfit = saved ?? app.outfits.find((o) => o.source === source && JSON.stringify(o.items) === JSON.stringify(items));
    const id = outfit?.id ?? uuid.v4();
    const rel = importLookPhoto(id, result);
    if (outfit) {
      deleteFile(outfit.modelPhoto);
      await app.saveOutfit({ ...outfit, modelPhoto: rel });
    } else {
      await app.saveOutfit({ id, source, items, occasion: null, weather: null, createdAt: now, wornDates: [], modelPhoto: rel });
    }
    if (person !== app.settings.modelPerson) await app.updateSetting('modelPerson', person);
    setKeptId(id);
  };

  return (
    <Screen>
      <Header title={t('tryon.title')} onBack={() => router.back()} right={<IconButton name="info" label={t('tryon.infoTitle')} onPress={() => Alert.alert(t('tryon.infoTitle'), `${t('tryon.info')}\n\n${t('tryon.privacy')}`)} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl, gap: space.md }}>
        <View style={{ width: '100%', aspectRatio: 2 / 3, backgroundColor: c.photoBg }}>
          {shown ? <Image source={{ uri: shown }} style={{ flex: 1 }} contentFit="contain" transition={200} accessibilityLabel={t('tryon.title')} /> : null}
          {busy ? (
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 0, justifyContent: 'center', backgroundColor: shown ? 'rgba(255,255,255,0.7)' : undefined }}>
              <Loading label={t('tryon.working')} />
            </View>
          ) : null}
          {!shown && !busy ? (
            <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', gap: 2, padding: space.md }}>
              {pieces.map((p) => (
                <GarmentImage key={p.slot} photo={p.g.photo} inset={0.08} style={{ width: '31%', aspectRatio: 2 / 3 }} />
              ))}
            </View>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: space.md, gap: space.md }}>
          <Txt variant="small" muted>
            {pieces.map((p) => `${tk('cat', p.slot)}: ${describeGarment(p.g)}`).join(' · ')}
          </Txt>
          {!ready ? (
            <>
              <Banner text={t('tryon.setup')} />
              <Button label={t('tryon.openSettings')} variant="primary" onPress={() => router.push('/settings')} />
            </>
          ) : (
            <>
              <ChipRow>
                {(['me', 'woman', 'man'] as ModelPerson[]).map((p) => (
                  <Chip key={p} label={t(`tryon.person.${p}` as 'tryon.person.woman')} selected={person === p} onPress={() => setPerson(p)} />
                ))}
              </ChipRow>
              {person === 'me' ? (
                <View style={{ gap: space.sm }}>
                  <Txt variant="small" muted>
                    {t('tryon.me.hint')}
                  </Txt>
                  <View style={{ flexDirection: 'row', gap: space.sm }}>
                    <View style={{ gap: 4 }}>
                      {meFace ? (
                        <Pressable onPress={() => removeMePhoto(meFace)} accessibilityRole="button" accessibilityLabel={t('tryon.me.removeTitle')} style={{ width: 72, aspectRatio: 3 / 4, backgroundColor: c.photoBg }}>
                          <Image source={{ uri: fileUri(meFace) }} style={{ flex: 1 }} contentFit="cover" />
                        </Pressable>
                      ) : (
                        <Pressable onPress={() => addMePhoto('face')} accessibilityRole="button" accessibilityLabel={t('tryon.me.faceTitle')} style={{ width: 72, aspectRatio: 3 / 4, borderWidth: 1, borderColor: c.text, alignItems: 'center', justifyContent: 'center' }}>
                          <Txt variant="labelStrong">+</Txt>
                        </Pressable>
                      )}
                      <Txt variant="small" muted>
                        {t('tryon.me.face')}
                      </Txt>
                    </View>
                    {mePhotos.map((rel) => (
                      <Pressable key={rel} onPress={() => removeMePhoto(rel)} accessibilityRole="button" accessibilityLabel={t('tryon.me.removeTitle')} style={{ width: 72, aspectRatio: 3 / 4, backgroundColor: c.photoBg }}>
                        <Image source={{ uri: fileUri(rel) }} style={{ flex: 1 }} contentFit="cover" />
                      </Pressable>
                    ))}
                    {mePhotos.length < 2 ? (
                      <Pressable onPress={() => addMePhoto('body')} accessibilityRole="button" accessibilityLabel={t('tryon.me.add')} style={{ width: 72, aspectRatio: 3 / 4, borderWidth: 1, borderColor: c.hairline, alignItems: 'center', justifyContent: 'center' }}>
                        <Txt variant="labelStrong">+</Txt>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : null}
              {error ? <Banner tone="error" text={t('tryon.failed', { reason: error })} /> : null}
              <Button label={shown ? t('tryon.again') : t('tryon.make')} variant={result && !keptId ? 'outline' : 'primary'} icon="sparkle" onPress={generate} busy={busy} disabled={!pieces.length || needsMe} />
              {result ? (
                <View style={{ flexDirection: 'row', gap: space.sm }}>
                  <Button label={keptId ? t('style.saved') : t('tryon.keep')} variant={keptId ? 'outline' : 'primary'} icon={keptId ? 'bookmarkFilled' : 'bookmark'} onPress={keep} disabled={!!keptId} style={{ flex: 1 }} />
                  <Button label={t('tryon.share')} icon="share" onPress={() => Sharing.shareAsync(result, { mimeType: 'image/jpeg' }).catch(() => undefined)} style={{ flex: 1 }} />
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
