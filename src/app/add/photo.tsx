import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Image as RNImage, PanResponder, View, type LayoutChangeEvent } from 'react-native';

import type { CropRect } from '@/core/types';
import { t } from '@/i18n';
import { aiReady } from '@/services/ai';
import { fileUri } from '@/services/photos';
import { recognitionCapabilities } from '@/services/recognition';
import { abandonDraft, analyzeDraft, commitPhoto, makeAiStudio, makeCutout } from '@/state/addflow';
import { updateDraft, useDraft } from '@/state/draft';
import { useApp } from '@/state/app';
import { Banner, Button, Chip, ChipRow, Header, Loading, Screen, Txt } from '@/ui/components';
import { space } from '@/ui/theme';

const FULL: CropRect = { x: 0, y: 0, width: 1, height: 1 };
const MIN = 0.12;
const HANDLE = 44;

type Corner = 'tl' | 'tr' | 'bl' | 'br';

export default function AdjustPhoto() {
  const app = useApp();
  const c = app.colors;
  const draft = useDraft();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [fetchedSize, setFetchedSize] = useState<{ path: string; width: number; height: number } | null>(null);
  const [crop, setCrop] = useState<CropRect>(draft?.crop ?? FULL);
  const [cutting, setCutting] = useState(false);
  const [cutError, setCutError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const caps = recognitionCapabilities();
  const cropRef = useRef(crop);

  const showAi = !!draft?.useAi && !!draft.aiPath;
  const showCut = !showAi && !!draft?.useCutout && !!draft.cutoutPath;
  const sourcePath = draft ? (showAi ? draft.aiPath! : showCut ? draft.cutoutPath! : draft.originalPath) : null;

  // Size of the image being shown: the original, or the cut-out (trimmed to the garment, so it differs).
  const knownSize = draft ? (showAi ? draft.aiSize : showCut ? draft.cutoutSize : draft.originalSize) : undefined;
  const hasKnown = !!knownSize && knownSize.width > 0;
  const size = hasKnown ? knownSize : fetchedSize && fetchedSize.path === sourcePath ? fetchedSize : null;
  useEffect(() => {
    // Editing an existing piece: stored image dimensions aren't in the record, so read them.
    if (!sourcePath || hasKnown) return;
    RNImage.getSize(
      fileUri(sourcePath),
      (width, height) => setFetchedSize({ path: sourcePath, width, height }),
      () => setFetchedSize({ path: sourcePath, width: 3, height: 4 }),
    );
  }, [sourcePath, hasKnown]);
  const working = cutting || draft?.studio === 'working';

  // Displayed image rect inside the box (contain).
  const rect = useMemo(() => {
    if (!size || !box.w || !box.h) return null;
    const scale = Math.min(box.w / size.width, box.h / size.height);
    const w = size.width * scale;
    const h = size.height * scale;
    return { left: (box.w - w) / 2, top: (box.h - h) / 2, w, h };
  }, [size, box]);
  const rectRef = useRef(rect);
  useLayoutEffect(() => {
    cropRef.current = crop;
    rectRef.current = rect;
  });

  const makeResponder = (corner: Corner) => {
    let start: CropRect = FULL;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        start = cropRef.current;
      },
      onPanResponderMove: (_, g) => {
        const r = rectRef.current;
        if (!r) return;
        const dx = g.dx / r.w;
        const dy = g.dy / r.h;
        let { x, y, width, height } = start;
        let right = x + width;
        let bottom = y + height;
        if (corner === 'tl' || corner === 'bl') x = Math.min(Math.max(0, start.x + dx), right - MIN);
        if (corner === 'tr' || corner === 'br') right = Math.max(Math.min(1, start.x + start.width + dx), x + MIN);
        if (corner === 'tl' || corner === 'tr') y = Math.min(Math.max(0, start.y + dy), bottom - MIN);
        if (corner === 'bl' || corner === 'br') bottom = Math.max(Math.min(1, start.y + start.height + dy), y + MIN);
        width = right - x;
        height = bottom - y;
        setCrop({ x, y, width, height });
      },
    });
  };
  // PanResponder callbacks read the latest crop/rect from refs; they only run during gestures, never in render.
  // eslint-disable-next-line react-hooks/refs
  const [responders] = useState(() => ({ tl: makeResponder('tl'), tr: makeResponder('tr'), bl: makeResponder('bl'), br: makeResponder('br') }));

  if (!draft) {
    return (
      <Screen>
        <Header onBack={() => router.back()} />
        <Loading />
      </Screen>
    );
  }

  const leave = () => {
    if (draft.mode === 'new') abandonDraft();
    router.back();
  };

  const toggleCutout = async (on: boolean) => {
    setCutError(null);
    setCrop(FULL); // crop fractions belong to one image; the cut-out has a different frame
    if (!on) {
      updateDraft({ useCutout: false, useAi: false });
      return;
    }
    setCutting(true);
    try {
      await makeCutout();
    } catch (e) {
      setCutError(t('photo.cutoutFailed', { reason: (e as Error).message || '—' }));
    } finally {
      setCutting(false);
    }
  };

  const chooseAi = async () => {
    setCutError(null);
    setCrop(FULL);
    setCutting(true);
    try {
      await makeAiStudio(app.settings);
    } catch (e) {
      setCutError(t('photo.aiFailed', { reason: (e as Error).message || '—' }));
    } finally {
      setCutting(false);
    }
  };

  const next = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const isFull = crop.x < 0.005 && crop.y < 0.005 && crop.width > 0.99 && crop.height > 0.99;
      updateDraft({ crop: isFull ? null : crop });
      await commitPhoto();
      const baseOrig = draft.base?.originalPhoto?.kind === 'file' ? draft.base.originalPhoto.path : null;
      if (draft.mode === 'new' || baseOrig !== draft.originalPath) analyzeDraft(); // runs while the review screen shows
      router.replace('/add/review');
    } catch (e) {
      setSaveError((e as Error).message || 'error');
    } finally {
      setSaving(false);
    }
  };

  const onLayout = (e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const cr = rect ? { left: rect.left + crop.x * rect.w, top: rect.top + crop.y * rect.h, width: crop.width * rect.w, height: crop.height * rect.h } : null;
  const corner = (k: Corner, pos: object) => (
    <View
      {...responders[k].panHandlers}
      accessible
      accessibilityLabel={t('photo.crop')}
      style={[{ position: 'absolute', width: HANDLE, height: HANDLE, alignItems: 'center', justifyContent: 'center' }, pos]}
    >
      <View style={{ width: 18, height: 18, borderColor: '#FFF', borderTopWidth: k[0] === 't' ? 3 : 0, borderBottomWidth: k[0] === 'b' ? 3 : 0, borderLeftWidth: k[1] === 'l' ? 3 : 0, borderRightWidth: k[1] === 'r' ? 3 : 0 }} />
    </View>
  );

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={t('photo.title')} onBack={leave} backIcon={draft.mode === 'new' ? 'close' : 'back'} />
      <View style={{ flex: 1, backgroundColor: c.photoBg }} onLayout={onLayout}>
        {sourcePath && rect ? (
          <Image source={{ uri: fileUri(sourcePath) }} style={{ position: 'absolute', left: rect.left, top: rect.top, width: rect.w, height: rect.h }} contentFit="fill" />
        ) : null}
        {cr && rect && !working ? (
          <>
            {/* dim outside the crop */}
            <View pointerEvents="none" style={{ position: 'absolute', left: rect.left, top: rect.top, width: rect.w, height: cr.top - rect.top, backgroundColor: 'rgba(0,0,0,0.45)' }} />
            <View pointerEvents="none" style={{ position: 'absolute', left: rect.left, top: cr.top + cr.height, width: rect.w, height: rect.top + rect.h - cr.top - cr.height, backgroundColor: 'rgba(0,0,0,0.45)' }} />
            <View pointerEvents="none" style={{ position: 'absolute', left: rect.left, top: cr.top, width: cr.left - rect.left, height: cr.height, backgroundColor: 'rgba(0,0,0,0.45)' }} />
            <View pointerEvents="none" style={{ position: 'absolute', left: cr.left + cr.width, top: cr.top, width: rect.left + rect.w - cr.left - cr.width, height: cr.height, backgroundColor: 'rgba(0,0,0,0.45)' }} />
            <View pointerEvents="none" style={{ position: 'absolute', ...cr, borderWidth: 1, borderColor: '#FFF' }} />
            {corner('tl', { left: cr.left - HANDLE / 2, top: cr.top - HANDLE / 2 })}
            {corner('tr', { left: cr.left + cr.width - HANDLE / 2, top: cr.top - HANDLE / 2 })}
            {corner('bl', { left: cr.left - HANDLE / 2, top: cr.top + cr.height - HANDLE / 2 })}
            {corner('br', { left: cr.left + cr.width - HANDLE / 2, top: cr.top + cr.height - HANDLE / 2 })}
          </>
        ) : null}
        {working ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.bg }}>
            <Loading label={t('photo.working')} />
          </View>
        ) : null}
      </View>
      <View style={{ padding: space.md, gap: space.sm }}>
        <Txt variant="small" muted>
          {t('photo.dragHint')}
        </Txt>
        <ChipRow>
          <Chip label={t('photo.original')} selected={!showAi && !showCut} onPress={() => toggleCutout(false)} />
          {caps.backgroundRemoval ? <Chip label={t('photo.cutout')} selected={showCut} onPress={() => toggleCutout(true)} /> : null}
          {aiReady(app.settings) ? <Chip label={t('photo.aiStudio')} selected={showAi} onPress={chooseAi} /> : null}
          <Chip label={t('photo.resetCrop')} selected={false} onPress={() => setCrop(FULL)} />
        </ChipRow>
        {!caps.backgroundRemoval ? (
          <Txt variant="small" muted>
            {t('photo.cutoutUnavailable')}
          </Txt>
        ) : null}
        {cutError ? <Banner tone="warn" text={cutError} /> : null}
        {draft.aiError && !showAi && !cutError ? <Banner tone="warn" text={t('photo.aiFailed', { reason: draft.aiError })} /> : null}
        {draft.studio === 'failed' && !showCut && !showAi && !cutError ? <Banner text={t('photo.studioFailed')} /> : null}
        {saveError ? <Banner tone="error" text={t('review.saveFailed', { reason: saveError })} /> : null}
        <Button label={t('common.continue')} variant="primary" onPress={next} busy={saving} disabled={working} />
      </View>
    </Screen>
  );
}
