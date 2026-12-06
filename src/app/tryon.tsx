import { uuid } from 'expo';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { OCCASION_LIST, WEATHER_BANDS } from '@/core/fit';
import { hairPrompt, pickHair } from '@/core/hair';
import { bodyShort, describeBody, hasBody } from '@/core/body';
import type { Garment, Slot } from '@/core/types';
import { MAX_ACCESSORIES, MAX_TOPS, addLayer, canRemove, changesSince, dressingSteps, fromItems, hasChanges, layerNeighbours, layerRank, takeOff, toItems, wear, type WornPiece } from '@/core/wear';
import { t, tk } from '@/i18n';
import { AiError, aiBaseModel, aiFashnStep, aiReady, aiTryOn, aiTryOnEdit, type ModelPerson } from '@/services/ai';
import { deleteFile, fileExists, fileUri, importLookPhoto, importMePhoto } from '@/services/photos';
import { useApp, type WardrobeSource } from '@/state/app';
import { pickPhotoFromLibrary, takePhotoWithCamera } from '@/state/pick';
import { Banner, Button, Chip, ChipRow, GarmentImage, Hairline, Header, IconButton, Loading, Screen, Spinner, Txt } from '@/ui/components';
import { aiLabel, describeGarment } from '@/ui/outfit';
import { space } from '@/ui/theme';

/**
 * "See it on a model": one AI photo of a model wearing every piece of a look, including shoes, bags and
 * accessories. Params: items (JSON slot → garment id), source, and outfit (a saved look's id), if any.
 */
export default function TryOn() {
  const app = useApp();
  const c = app.colors;
  const params = useLocalSearchParams<{ items?: string; source?: string; outfit?: string; occasion?: string; weather?: string }>();
  const source: WardrobeSource = params.source === 'sample' ? 'sample' : 'mine';
  const closet = app.closetFor(source);
  const saved = params.outfit ? app.outfits.find((o) => o.id === params.outfit) : undefined;
  const initial: WornPiece[] = (() => {
    if (saved) return fromItems(saved.items, saved.extras ?? [], saved.layers ?? []);
    try {
      return fromItems(JSON.parse(params.items ?? '{}'));
    } catch {
      return [];
    }
  })();
  // The pieces chosen now, and the pieces in the photo on screen (so an update only changes the difference).
  const [worn, setWorn] = useState<WornPiece[]>(initial);
  const [rendered, setRendered] = useState<{ pieces: WornPiece[]; person: ModelPerson } | null>(null);
  const [picker, setPicker] = useState<{ slot: Slot; replacing?: string; layer?: boolean } | null>(null);
  const byId = (id: string) => closet.find((x) => x.id === id);
  const rankOf = (id: string) => layerRank(byId(id)?.subcategory);
  const topCount = worn.filter((p) => p.slot === 'top').length;
  const pieces = worn.map((p) => ({ slot: p.slot, g: byId(p.id) })).filter((p): p is { slot: Slot; g: Garment } => !!p.g);
  // The look's hairstyle (or hijab), chosen for its neckline, occasion and weather (core/hair).
  const lookOccasion = OCCASION_LIST.find((o) => o === (saved?.occasion ?? params.occasion)) ?? null;
  const lookWeather = WEATHER_BANDS.find((w) => w === (saved?.weather ?? params.weather)) ?? null;
  const hairText = hairPrompt(pickHair(closet, Object.fromEntries(pieces.map((p) => [p.slot, p.g.id])), { occasion: lookOccasion, weather: lookWeather, prefs: app.settings.hair })) ?? '';

  const [person, setPerson] = useState<ModelPerson>(app.settings.modelPerson);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // FASHN progress ("Putting on the shirt (2 of 5)") and which AI made the photo on screen.
  const [progress, setProgress] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [keptId, setKeptId] = useState<string | null>(null);
  const existing = saved?.modelPhoto && fileExists(saved.modelPhoto) ? fileUri(saved.modelPhoto) : null;
  const shown = result ?? existing;
  // A kept photo shows the saved look's pieces; a new one shows what was sent.
  const inPhoto = rendered ?? (existing ? { pieces: initial, person: app.settings.modelPerson } : null);
  const changes = inPhoto ? changesSince(inPhoto.pieces, worn) : null;
  const canUpdate = !!shown && !!changes && hasChanges(changes) && inPhoto!.person === person;
  const ready = aiReady(app.settings);
  const mePhotos = app.settings.mePhotos.filter((p) => fileExists(p)).slice(-2);
  const meFace = app.settings.meFace && fileExists(app.settings.meFace) ? app.settings.meFace : null;
  const [pendingMe, setPendingMe] = useState<{ kind: 'face' | 'body'; uri: string }[]>([]);
  const pendingFace = pendingMe.find((p) => p.kind === 'face');
  const pendingBody = pendingMe.filter((p) => p.kind === 'body');
  const needsMe = person === 'me' && !meFace;
  // Measurements: always for "On me"; for the Woman / Man model only if the user chose so.
  const body = app.settings.body;
  const bodyText = person === 'me' || body.useForModel ? describeBody(body) : '';

  const addMePhoto = (kind: 'face' | 'body') => {
    const add = async (get: () => Promise<string | null>) => {
      const uri = await get().catch(() => null);
      if (!uri) return;
      // Show the photo right away; storing it (resize, save) finishes in the background.
      setPendingMe((p) => [...p, { kind, uri }]);
      try {
        const rel = await importMePhoto(uri);
        if (kind === 'face') {
          deleteFile(meFace);
          await app.updateSetting('meFace', rel);
        } else await app.updateSetting('mePhotos', [...app.settings.mePhotos.filter((x) => fileExists(x)), rel].slice(-2));
      } catch {
        Alert.alert(t('photo.importFailed'));
      } finally {
        setPendingMe((p) => p.filter((x) => x.uri !== uri));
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

  const done = (uri: string) => {
    setResult(uri);
    setRendered({ pieces: worn, person });
    setKeptId(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  const fashnOn = app.settings.tryOnEngine === 'fashn';
  const labelOf = (id: string | null) => {
    const g = id ? byId(id) : undefined;
    return g ? aiLabel(g) : null;
  };

  /** FASHN: start from a photo of the person and put the pieces on one at a time. */
  const dressWithFashn = async (from: string | null, list: { slot: Slot; id: string; over: string | null; under: string | null }[]): Promise<string> => {
    let cur = from;
    if (!cur && person === 'me') {
      const full = mePhotos[mePhotos.length - 1];
      if (!full) throw new AiError(t('tryon.fashnNeedsBody'), 'failed');
      cur = fileUri(full);
    } else if (!cur) {
      const p = person === 'me' ? 'woman' : person;
      const key = `${p}|${bodyText}`;
      const cached = app.settings.fashnBase;
      if (cached && cached.key === key && fileExists(cached.path)) cur = fileUri(cached.path);
      else {
        setProgress(t('tryon.fashnBase'));
        const rel = await importMePhoto(await aiBaseModel(app.settings, p, bodyText));
        if (cached) deleteFile(cached.path);
        await app.updateSetting('fashnBase', { key, path: rel });
        cur = fileUri(rel);
      }
    }
    const steps = list.filter((st) => byId(st.id));
    for (const [i, st] of steps.entries()) {
      const g = byId(st.id)!;
      setProgress(t('tryon.fashnStep', { item: describeGarment(g), n: i + 1, total: steps.length }));
      cur = await aiFashnStep(app.settings, cur, { slot: st.slot, label: aiLabel(g), photo: g.photo, over: labelOf(st.over), under: labelOf(st.under) });
    }
    return cur;
  };

  /** FASHN first when chosen; if it fails for a reason Gemini can get past, Gemini makes the photo and says so. */
  const withFallback = async (viaFashn: () => Promise<string>, viaGemini: () => Promise<string>) => {
    setNotice(null);
    if (fashnOn) {
      try {
        const uri = await viaFashn();
        setNotice(t('tryon.madeWith', { engine: 'FASHN' }));
        return uri;
      } catch (e) {
        const kind = (e as AiError).kind;
        if (kind === 'credits' || kind === 'locked' || (e as Error).message === t('tryon.fashnNeedsBody')) throw e;
        setProgress(null);
        const uri = await viaGemini();
        setNotice(t('tryon.fashnFallback', { reason: ((e as Error).message || 'error').replace(/^FASHN:\s*/, '').slice(0, 120) }));
        return uri;
      }
    }
    return viaGemini();
  };

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      done(
        await withFallback(
          () => dressWithFashn(null, dressingSteps(worn)),
          () => aiTryOn(app.settings, pieces.map((p) => ({ slot: p.slot, label: aiLabel(p.g), photo: p.g.photo })), person, { face: meFace, body: mePhotos }, bodyText, hairText),
        ),
      );
    } catch (e) {
      setError((e as Error).message || 'error');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  /** Changes only what differs from the photo on screen: same person, pose and background. */
  const update = async () => {
    if (!shown || !changes) return;
    setBusy(true);
    setError(null);
    try {
      const label = (id: string) => {
        const g = byId(id);
        return g ? aiLabel(g) : 'item';
      };
      const list = [
        ...changes.replace.map((r) => ({ slot: r.slot, label: label(r.to), from: label(r.from), photo: byId(r.to)?.photo })),
        ...changes.add.map((a) => {
          // A new layer of tops: say what it goes under or over.
          const n = a.slot === 'top' ? layerNeighbours(worn, a.id) : { under: null, over: null };
          return { slot: a.slot, label: label(a.id), from: null, photo: byId(a.id)?.photo, under: n.over ? label(n.over) : null, over: n.under ? label(n.under) : null };
        }),
      ];
      const removes = changes.remove.map((r) => ({ slot: r.slot, label: label(r.id) }));
      const gemini = () => aiTryOnEdit(app.settings, shown, list, removes, person === 'me' ? meFace : null);
      // FASHN can put pieces on but not take them off, so removals always go to Gemini.
      if (fashnOn && !removes.length) {
        const ids = new Set([...changes.replace.map((r) => r.to), ...changes.add.map((a) => a.id)]);
        done(await withFallback(() => dressWithFashn(shown, dressingSteps(worn).filter((st) => ids.has(st.id))), gemini));
      } else {
        setNotice(null);
        done(await gemini());
      }
    } catch (e) {
      setError((e as Error).message || 'error');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const choose = (g: Garment) => {
    if (!picker || !g.category) return;
    const slot = g.category;
    const next = picker.layer && slot === 'top' ? addLayer(worn, g.id, rankOf) : wear(worn, slot, g.id, picker.replacing);
    if (next === worn) Alert.alert(picker.layer ? t('tryon.maxLayers', { n: MAX_TOPS }) : t('tryon.maxAccessories', { n: MAX_ACCESSORIES }));
    setWorn(next);
    setPicker(null);
  };

  const keep = async () => {
    if (!result) return;
    const now = new Date().toISOString();
    // The look saved is the one in the photo.
    const { items: photoItems, extras, layers } = toItems(rendered?.pieces ?? worn);
    const same = (o: { items: Partial<Record<Slot, string>> }) => JSON.stringify(o.items) === JSON.stringify(photoItems);
    const outfit = saved && same(saved) ? saved : app.outfits.find((o) => o.source === source && same(o));
    const id = outfit?.id ?? uuid.v4();
    const rel = importLookPhoto(id, result);
    if (outfit) {
      deleteFile(outfit.modelPhoto);
      await app.saveOutfit({ ...outfit, modelPhoto: rel, extras, layers });
    } else {
      await app.saveOutfit({ id, source, items: photoItems, extras, layers, occasion: null, weather: null, createdAt: now, wornDates: [], modelPhoto: rel });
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
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 0, justifyContent: 'center', alignItems: 'center', padding: space.md, backgroundColor: shown ? 'rgba(0,0,0,0.45)' : undefined }}>
              {/* A solid card so the text reads on any photo, light or dark. */}
              <Loading label={progress ?? t('tryon.working')} style={{ backgroundColor: c.bg, borderWidth: 1, borderColor: c.text }} />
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
          <View style={{ gap: space.xs }}>
            <Txt variant="label" muted>
              {t('tryon.outfit')}
            </Txt>
            {pieces.map((p) => {
              const n = p.slot === 'top' && topCount > 1 ? layerNeighbours(worn, p.g.id) : null;
              const where = n ? (!n.under ? t('tryon.layerInner') : !n.over ? t('tryon.layerOuter') : t('tryon.layerMiddle')) : '';
              // "+" adds another top as a layer; shown on the outermost top (or the dress).
              const canLayer = topCount < MAX_TOPS && ((p.slot === 'top' && !n?.over) || (p.slot === 'dress' && topCount === 0));
              return (
                <View key={p.g.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <GarmentImage photo={p.g.photo} inset={0.06} style={{ width: 44, aspectRatio: 3 / 4 }} />
                  <Txt variant="small" style={{ flex: 1 }} numberOfLines={2}>
                    {tk('cat', p.slot)}
                    {where ? ` (${where})` : ''}: {describeGarment(p.g)}
                  </Txt>
                  <Button label={t('tryon.change')} variant="text" onPress={() => setPicker({ slot: p.slot, replacing: p.g.id })} />
                  {canLayer ? <IconButton name="plus" label={t('tryon.addLayer')} onPress={() => setPicker(picker?.layer ? null : { slot: 'top', layer: true })} /> : null}
                  {canRemove({ slot: p.slot, id: p.g.id }, worn) ? <IconButton name="close" label={t('tryon.remove')} onPress={() => setWorn(takeOff(worn, p.g.id))} /> : null}
                </View>
              );
            })}
            <Button label={t('tryon.addPiece')} icon="plus" variant="outline" onPress={() => setPicker(picker ? null : { slot: 'accessory' })} />
            {picker ? <Picker closet={closet} slot={picker.slot} worn={worn} layer={!!picker.layer} onSlot={(slot) => setPicker({ ...picker, slot, replacing: picker.replacing && slot === picker.slot ? picker.replacing : undefined })} onPick={choose} /> : null}
            {canUpdate ? (
              <Txt variant="small" muted>
                {t('tryon.changedNote')}
              </Txt>
            ) : null}
          </View>
          <Hairline />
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
                      {pendingFace ? (
                        <PendingThumb uri={pendingFace.uri} />
                      ) : meFace ? (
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
                    {pendingBody.map((p) => (
                      <PendingThumb key={p.uri} uri={p.uri} />
                    ))}
                    {mePhotos.length + pendingBody.length < 2 ? (
                      <Pressable onPress={() => addMePhoto('body')} accessibilityRole="button" accessibilityLabel={t('tryon.me.add')} style={{ width: 72, aspectRatio: 3 / 4, borderWidth: 1, borderColor: c.hairline, alignItems: 'center', justifyContent: 'center' }}>
                        <Txt variant="labelStrong">+</Txt>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : null}
              <Pressable onPress={() => router.push('/measurements')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Txt variant="small" muted={!!bodyText} style={{ flex: 1 }} numberOfLines={2}>
                  {hasBody(body) ? t('body.summary', { s: bodyShort(body) }) : t('body.add')}
                </Txt>
                <Txt variant="labelStrong">{t('tryon.change')}</Txt>
              </Pressable>
              {notice && shown && !busy ? (
                <Txt variant="small" muted>
                  {notice}
                </Txt>
              ) : null}
              {error ? <Banner tone="error" text={t('tryon.failed', { reason: error })} /> : null}
              {canUpdate ? <Button label={t('tryon.update')} variant="primary" icon="sparkle" onPress={update} busy={busy} disabled={needsMe} /> : null}
              <Button
                label={canUpdate ? t('tryon.newPhoto') : shown ? t('tryon.again') : t('tryon.make')}
                variant={canUpdate || (result && !keptId) ? 'outline' : 'primary'}
                icon="sparkle"
                onPress={generate}
                busy={busy && !canUpdate}
                disabled={!pieces.length || needsMe || busy || pendingMe.length > 0}
              />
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

/** Pieces from the wardrobe for one category; tap to wear. */
function Picker({ closet, slot, worn, layer, onSlot, onPick }: { closet: Garment[]; slot: Slot; worn: WornPiece[]; layer: boolean; onSlot: (s: Slot) => void; onPick: (g: Garment) => void }) {
  const slots: Slot[] = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'];
  const list = closet.filter((g) => g.category === slot && g.photo && !worn.some((p) => p.id === g.id));
  return (
    <View style={{ gap: space.sm, paddingVertical: space.sm }}>
      <Txt variant="small" muted>
        {layer ? t('tryon.pickLayer') : t('tryon.pick')}
      </Txt>
      {layer ? null : (
        <ChipRow>
          {slots.map((s) => (
            <Chip key={s} label={tk('cat', s)} selected={s === slot} onPress={() => onSlot(s)} />
          ))}
        </ChipRow>
      )}
      {list.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {list.map((g) => (
            <Pressable key={g.id} onPress={() => onPick(g)} accessibilityRole="button" accessibilityLabel={describeGarment(g)} style={{ width: 84, gap: 4 }}>
              <GarmentImage photo={g.photo} inset={0.06} style={{ width: 84, aspectRatio: 3 / 4 }} />
              <Txt variant="small" numberOfLines={2}>
                {describeGarment(g)}
              </Txt>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Txt variant="small" muted>
          {t('tryon.noneInCategory')}
        </Txt>
      )}
    </View>
  );
}

/** A photo that was just chosen, shown at once while it is being stored. */
function PendingThumb({ uri }: { uri: string }) {
  return (
    <View style={{ width: 72, aspectRatio: 3 / 4 }} accessibilityLabel={t('common.loading')}>
      <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" />
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)' }}>
        <Spinner color="#FFFFFF" />
      </View>
    </View>
  );
}
