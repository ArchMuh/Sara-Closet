import { uuid } from 'expo';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { SLOT_ORDER } from '@/core/engine';
import type { Slot } from '@/core/types';
import { t, tk } from '@/i18n';
import { aiReady, aiTryOn, type ModelPerson } from '@/services/ai';
import { deleteFile, fileExists, fileUri, importLookPhoto } from '@/services/photos';
import { useApp, type WardrobeSource } from '@/state/app';
import { Banner, Button, Chip, ChipRow, GarmentImage, Header, IconButton, Loading, Screen, Txt } from '@/ui/components';
import { describeGarment } from '@/ui/outfit';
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

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const uri = await aiTryOn(app.settings, pieces.map((p) => ({ slot: p.slot, label: describeGarment(p.g), photo: p.g.photo })), person);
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
                {(['woman', 'man'] as ModelPerson[]).map((p) => (
                  <Chip key={p} label={t(`tryon.person.${p}` as 'tryon.person.woman')} selected={person === p} onPress={() => setPerson(p)} />
                ))}
              </ChipRow>
              {error ? <Banner tone="error" text={t('tryon.failed', { reason: error })} /> : null}
              <Button label={shown ? t('tryon.again') : t('tryon.make')} variant={result && !keptId ? 'outline' : 'primary'} icon="sparkle" onPress={generate} busy={busy} disabled={!pieces.length} />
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
